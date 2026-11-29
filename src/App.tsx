import { onAuthStateChanged, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OrderHistory } from './components/OrderHistory';
import { OrderTrackingDrawer } from './components/OrderTrackingDrawer';
import { Storefront } from './components/Storefront';
import {
  DEFAULT_MENU_CATEGORIES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_STORE_CONFIG,
} from './data/seedMenu';
import { auth } from './firebase';
import {
  subscribeOrderTracking,
  subscribePublicCategories,
  subscribePublicMenu,
  subscribeStoreConfig,
} from './services/firestoreService';
import type {
  CartItem,
  MenuCategory,
  MenuItem,
  MenuItemOption,
  Order,
  OrderHistoryEntry,
  OrderLineItem,
  StoreConfig,
  TrackedOrder,
} from './types';
import {
  createHistoryEntryFromOrder,
  loadOrderHistory,
  saveOrderHistory,
} from './utils/orderHistory';
import {
  getBrowserNotificationPermission,
  loadTrackedOrders,
  requestBrowserNotificationPermission,
  saveTrackedOrders,
  triggerOrderBrowserNotification,
  type BrowserNotificationPermission,
} from './utils/orderNotifications';
import { loadStoreTheme, saveStoreTheme, type StoreTheme } from './utils/theme';

const CART_STORAGE_KEY = 'brasa_pao_cart_v1';

function loadInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((entry) => ({
      ...entry,
      notes: typeof entry.notes === 'string' ? entry.notes : '',
      selectedOptions: Array.isArray(entry.selectedOptions) ? entry.selectedOptions : [],
    }));
  } catch {
    return [];
  }
}

function optionsSignature(options: MenuItemOption[]): string {
  return options
    .map((o) => o.id)
    .sort()
    .join('|');
}

export default function App() {
  const [viewMode, setViewMode] = useState<'store' | 'admin'>('store');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [storeConfig, setStoreConfig] = useState<StoreConfig>(DEFAULT_STORE_CONFIG);
  const [categories, setCategories] = useState<MenuCategory[]>(DEFAULT_MENU_CATEGORIES);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(DEFAULT_MENU_ITEMS);
  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isOrderHistoryOpen, setIsOrderHistoryOpen] = useState(false);
  const [isTrackingDrawerOpen, setIsTrackingDrawerOpen] = useState(false);
  const [trackingFocusOrderId, setTrackingFocusOrderId] = useState<string | null>(null);
  const [orderHistory, setOrderHistory] = useState<OrderHistoryEntry[]>(loadOrderHistory);
  const [trackedOrders, setTrackedOrders] = useState<TrackedOrder[]>(loadTrackedOrders);
  const [notificationPermission, setNotificationPermission] =
    useState<BrowserNotificationPermission>(getBrowserNotificationPermission);
  const [activeStatusAlert, setActiveStatusAlert] = useState<{
    orderId: string;
    orderNumber: string;
    title: string;
    body: string;
  } | null>(null);
  const [theme, setTheme] = useState<StoreTheme>(loadStoreTheme);

  useEffect(() => {
    saveStoreTheme(theme);
  }, [theme]);

  useEffect(() => {
    const shouldApplyDark = viewMode === 'store' && theme === 'dark';
    document.documentElement.classList.toggle('dark', shouldApplyDark);
  }, [theme, viewMode]);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });

    const unsubConfig = subscribeStoreConfig((cfg) => {
      if (cfg) setStoreConfig(cfg);
    });

    const unsubCategories = subscribePublicCategories((cats) => {
      if (cats && cats.length > 0) {
        setCategories(cats);
      }
    });

    const unsubMenu = subscribePublicMenu((items) => {
      if (items && items.length > 0) {
        setMenuItems(items);
      }
    });

    return () => {
      unsubAuth();
      unsubConfig();
      unsubCategories();
      unsubMenu();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    saveTrackedOrders(trackedOrders);
  }, [trackedOrders]);

  useEffect(() => {
    saveOrderHistory(orderHistory);
  }, [orderHistory]);

  const activeTrackedIdsKey = trackedOrders
    .filter((o) => o.status !== 'concluido' && o.status !== 'cancelado')
    .map((o) => o.id)
    .join(',');

  useEffect(() => {
    if (!activeTrackedIdsKey) return;
    const ids = activeTrackedIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map((orderId) =>
      subscribeOrderTracking(orderId, (tracking) => {
        if (!tracking) return;
        setTrackedOrders((prev) => {
          const target = prev.find((o) => o.id === orderId);
          if (!target) return prev;
          if (target.status === tracking.status) return prev;

          const updated: TrackedOrder = {
            ...target,
            status: tracking.status,
            updatedAt: tracking.updatedAt,
          };

          if (tracking.status === 'pronto' || tracking.status === 'saiu') {
            const alert = triggerOrderBrowserNotification(updated, storeConfig.storeName);
            if (alert) {
              setActiveStatusAlert({
                orderId: updated.id,
                orderNumber: updated.orderNumber,
                title: alert.title,
                body: alert.body,
              });
            }
          }

          return prev.map((o) => (o.id === orderId ? updated : o));
        });
      })
    );

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [activeTrackedIdsKey, storeConfig.storeName]);

  const handleRequestNotifications = async () => {
    const perm = await requestBrowserNotificationPermission();
    setNotificationPermission(perm);
  };

  const handleOrderCreated = (order: Order) => {
    const entry: TrackedOrder = {
      id: order.id,
      orderNumber: order.orderNumber,
      deliveryType: order.deliveryType,
      status: order.status,
      createdAtMs: Date.now(),
    };
    setTrackedOrders((prev) => [entry, ...prev.filter((o) => o.id !== order.id)].slice(0, 5));

    const historyEntry = createHistoryEntryFromOrder(order, storeConfig.storeName);
    setOrderHistory((prev) => [historyEntry, ...prev.filter((h) => h.id !== order.id)].slice(0, 25));
  };

  const handleDismissTrackedOrder = (orderId: string) => {
    setTrackedOrders((prev) => prev.filter((o) => o.id !== orderId));
    setActiveStatusAlert((prev) => (prev?.orderId === orderId ? null : prev));
  };

  const handleOpenOrderTracking = (orderId?: string) => {
    setTrackingFocusOrderId(orderId ?? null);
    setIsTrackingDrawerOpen(true);
  };

  const resolveLineItemForReorder = (line: OrderLineItem): boolean => {
    const matchedItem = menuItems.find(
      (item) =>
        item.available &&
        (item.id === line.itemId ||
          item.name.toLowerCase() === line.name.trim().toLowerCase())
    );
    if (!matchedItem) return false;

    const currentOptions = matchedItem.options || [];
    const resolvedOptions: MenuItemOption[] = (line.selectedOptions || [])
      .map((prevOpt) =>
        currentOptions.find(
          (cur) =>
            cur.id === prevOpt.id ||
            cur.label.toLowerCase() === prevOpt.label.trim().toLowerCase()
        )
      )
      .filter((opt): opt is MenuItemOption => Boolean(opt));

    handleAddToCart(matchedItem, line.quantity, line.notes || '', resolvedOptions);
    return true;
  };

  const handleReorderOrder = (entry: OrderHistoryEntry) => {
    let addedCount = 0;
    const unavailableNames: string[] = [];

    for (const line of entry.items) {
      if (resolveLineItemForReorder(line)) {
        addedCount += 1;
      } else {
        unavailableNames.push(line.name);
      }
    }

    if (addedCount > 0 && unavailableNames.length === 0) {
      setIsOrderHistoryOpen(false);
      setIsCartOpen(true);
    }

    return { addedCount, unavailableNames };
  };

  const handleAddToCart = (
    item: MenuItem,
    quantity = 1,
    notes = '',
    selectedOptions: MenuItemOption[] = []
  ) => {
    setCart((prev) => {
      const normalizedNotes = notes.trim();
      const targetSig = optionsSignature(selectedOptions);
      const idx = prev.findIndex(
        (entry) =>
          entry.item.id === item.id &&
          entry.notes.trim() === normalizedNotes &&
          optionsSignature(entry.selectedOptions) === targetSig
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: Math.min(50, next[idx].quantity + quantity),
        };
        return next;
      }
      return [...prev, { item, quantity, notes: normalizedNotes, selectedOptions }];
    });
  };

  const handleUpdateCartQty = (index: number, delta: number) => {
    setCart((prev) => {
      const next = [...prev];
      const target = next[index];
      if (!target) return prev;
      const newQty = target.quantity + delta;
      if (newQty <= 0) {
        next.splice(index, 1);
      } else {
        next[index] = { ...target, quantity: Math.min(50, newQty) };
      }
      return next;
    });
  };

  const handleUpdateCartQtyByItemId = (itemId: string, delta: number) => {
    setCart((prev) => {
      // Adjust the most recently added line matching this itemId
      let idx = -1;
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].item.id === itemId) {
          idx = i;
          break;
        }
      }
      if (idx < 0) return prev;
      const next = [...prev];
      const newQty = next[idx].quantity + delta;
      if (newQty <= 0) {
        next.splice(idx, 1);
      } else {
        next[idx] = { ...next[idx], quantity: Math.min(50, newQty) };
      }
      return next;
    });
  };

  const handleRemoveCartItem = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  return (
    <ErrorBoundary>
      {viewMode === 'admin' ? (
        <AdminPanel
          user={user}
          authReady={authReady}
          store={storeConfig}
          onBackToStore={() => setViewMode('store')}
        />
      ) : (
        <>
          <Storefront
            store={storeConfig}
            categories={categories}
            menuItems={menuItems}
            cart={cart}
            theme={theme}
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            orderHistoryCount={orderHistory.length}
            trackedOrders={trackedOrders}
            notificationPermission={notificationPermission}
            activeStatusAlert={activeStatusAlert}
            onRequestNotifications={handleRequestNotifications}
            onDismissStatusAlert={() => setActiveStatusAlert(null)}
            onDismissTrackedOrder={handleDismissTrackedOrder}
            onAddToCart={handleAddToCart}
            onUpdateCartQtyByItemId={handleUpdateCartQtyByItemId}
            onOpenCart={() => setIsCartOpen(true)}
            onOpenOrderHistory={() => setIsOrderHistoryOpen(true)}
            onOpenOrderTracking={handleOpenOrderTracking}
            onOpenAdmin={() => setViewMode('admin')}
          />

          <CartDrawer
            isOpen={isCartOpen}
            onClose={() => setIsCartOpen(false)}
            cart={cart}
            store={storeConfig}
            trackedOrders={trackedOrders}
            notificationPermission={notificationPermission}
            onRequestNotifications={handleRequestNotifications}
            onOrderCreated={handleOrderCreated}
            onUpdateQty={handleUpdateCartQty}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={handleClearCart}
            onOpenOrderTracking={handleOpenOrderTracking}
          />

          <OrderHistory
            isOpen={isOrderHistoryOpen}
            onClose={() => setIsOrderHistoryOpen(false)}
            orders={orderHistory}
            menuItems={menuItems}
            trackedOrders={trackedOrders}
            onOpenOrderTracking={handleOpenOrderTracking}
            onReorderOrder={handleReorderOrder}
            onReorderLineItem={resolveLineItemForReorder}
            onRemoveOrder={(orderId) =>
              setOrderHistory((prev) => prev.filter((o) => o.id !== orderId))
            }
            onClearHistory={() => setOrderHistory([])}
          />

          <OrderTrackingDrawer
            isOpen={isTrackingDrawerOpen}
            onClose={() => setIsTrackingDrawerOpen(false)}
            trackedOrders={trackedOrders}
            orderHistory={orderHistory}
            store={storeConfig}
            initialOrderId={trackingFocusOrderId}
            notificationPermission={notificationPermission}
            onRequestNotifications={handleRequestNotifications}
            onDismissTrackedOrder={handleDismissTrackedOrder}
          />
        </>
      )}
    </ErrorBoundary>
  );
}
