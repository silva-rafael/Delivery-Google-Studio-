import { onAuthStateChanged, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Storefront } from './components/Storefront';
import {
  DEFAULT_MENU_CATEGORIES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_STORE_CONFIG,
} from './data/seedMenu';
import { auth } from './firebase';
import {
  subscribePublicCategories,
  subscribePublicMenu,
  subscribeStoreConfig,
} from './services/firestoreService';
import type { CartItem, MenuCategory, MenuItem, MenuItemOption, StoreConfig } from './types';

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
            onAddToCart={handleAddToCart}
            onUpdateCartQtyByItemId={handleUpdateCartQtyByItemId}
            onOpenCart={() => setIsCartOpen(true)}
            onOpenAdmin={() => setViewMode('admin')}
          />

          <CartDrawer
            isOpen={isCartOpen}
            onClose={() => setIsCartOpen(false)}
            cart={cart}
            store={storeConfig}
            onUpdateQty={handleUpdateCartQty}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={handleClearCart}
          />
        </>
      )}
    </ErrorBoundary>
  );
}
