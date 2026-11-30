import {
  Bell,
  Clock,
  Flame,
  Heart,
  MapPin,
  MessageCircle,
  Minus,
  Moon,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { getCategoryName, HERO_IMAGE_PATH } from '../data/seedMenu';
import type {
  CartItem,
  MenuCategory,
  MenuItem,
  MenuItemOption,
  OrderStatus,
  StoreConfig,
  TrackedOrder,
} from '../types';
import type { BrowserNotificationPermission } from '../utils/orderNotifications';
import {
  applyItemRating,
  loadItemRatings,
  saveItemRatings,
  type ItemRatingsMap,
} from '../utils/itemRatings';
import { useStoreStatus } from '../utils/storeHours';
import type { StoreTheme } from '../utils/theme';
import { formatBRL, formatPhoneDisplay, sanitizePhoneDigits } from '../utils/whatsapp';
import { ItemDetailModal } from './ItemDetailModal';
import { ProductVisual } from './ProductVisual';
import { StarRating } from './StarRating';

interface StorefrontProps {
  store: StoreConfig;
  categories: MenuCategory[];
  menuItems: MenuItem[];
  cart: CartItem[];
  theme: StoreTheme;
  onToggleTheme: () => void;
  orderHistoryCount: number;
  trackedOrders: TrackedOrder[];
  notificationPermission: BrowserNotificationPermission;
  activeStatusAlert: {
    orderId: string;
    orderNumber: string;
    title: string;
    body: string;
  } | null;
  onRequestNotifications: () => Promise<void>;
  onDismissStatusAlert: () => void;
  onDismissTrackedOrder: (orderId: string) => void;
  onAddToCart: (
    item: MenuItem,
    quantity?: number,
    notes?: string,
    selectedOptions?: MenuItemOption[]
  ) => void;
  onUpdateCartQtyByItemId: (itemId: string, delta: number) => void;
  onOpenCart: () => void;
  onOpenOrderHistory: () => void;
  onOpenOrderTracking: (orderId?: string) => void;
  onOpenAdmin: () => void;
}

const ORDER_TRACK_LABELS: Record<OrderStatus, string> = {
  novo: 'Novo Pedido',
  preparando: 'Em Preparo',
  pronto: 'Pronto',
  saiu: 'Saiu para Entrega',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};

interface GroupedCategorySection {
  category: MenuCategory;
  items: MenuItem[];
}

const FAVORITES_STORAGE_KEY = 'brasa_pao_favorites_v1';

function loadInitialFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function Storefront({
  store,
  categories,
  menuItems,
  cart,
  theme,
  onToggleTheme,
  orderHistoryCount,
  trackedOrders,
  notificationPermission,
  activeStatusAlert,
  onRequestNotifications,
  onDismissStatusAlert,
  onDismissTrackedOrder,
  onAddToCart,
  onUpdateCartQtyByItemId,
  onOpenCart,
  onOpenOrderHistory,
  onOpenOrderTracking,
  onOpenAdmin,
}: StorefrontProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(loadInitialFavorites);
  const [itemRatings, setItemRatings] = useState<ItemRatingsMap>(loadItemRatings);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const storeStatus = useStoreStatus(store);
  const prepTimeEstimate = store.estimatedPrepTime?.trim() || store.estimatedTime;

  useEffect(() => {
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteIds));
    } catch {
      // Ignore storage quota or privacy-mode errors
    }
  }, [favoriteIds]);

  useEffect(() => {
    saveItemRatings(itemRatings);
  }, [itemRatings]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const toggleFavorite = useCallback((itemId: string) => {
    setFavoriteIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  }, []);

  const handleRateItem = useCallback((itemId: string, stars: number) => {
    setItemRatings((prev) => applyItemRating(prev, itemId, stars));
  }, []);

  const totalItemsInBag = cart.reduce((sum, entry) => sum + entry.quantity, 0);
  const bagSubtotal = cart.reduce((sum, entry) => {
    const optsDelta = entry.selectedOptions.reduce((oSum, opt) => oSum + opt.priceDelta, 0);
    return sum + (entry.item.price + optsDelta) * entry.quantity;
  }, 0);

  const [cartPulseSeq, setCartPulseSeq] = useState(0);
  const [isCartHighlighted, setIsCartHighlighted] = useState(false);
  const prevTotalItemsRef = useRef(totalItemsInBag);
  const cartHighlightTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (totalItemsInBag > prevTotalItemsRef.current) {
      setCartPulseSeq((seq) => seq + 1);
      setIsCartHighlighted(true);
      if (cartHighlightTimerRef.current !== undefined) {
        window.clearTimeout(cartHighlightTimerRef.current);
      }
      cartHighlightTimerRef.current = window.setTimeout(() => {
        setIsCartHighlighted(false);
        cartHighlightTimerRef.current = undefined;
      }, 460);
    } else if (totalItemsInBag < prevTotalItemsRef.current) {
      if (cartHighlightTimerRef.current !== undefined) {
        window.clearTimeout(cartHighlightTimerRef.current);
        cartHighlightTimerRef.current = undefined;
      }
      setIsCartHighlighted(false);
    }
    prevTotalItemsRef.current = totalItemsInBag;
  }, [totalItemsInBag]);

  useEffect(() => {
    return () => {
      if (cartHighlightTimerRef.current !== undefined) {
        window.clearTimeout(cartHighlightTimerRef.current);
      }
    };
  }, []);

  const handleQuickAddOrCustomize = (item: MenuItem) => {
    if (item.options && item.options.length > 0) {
      setIsSearchFocused(false);
      setSelectedItem(item);
      return;
    }
    onAddToCart(item, 1, '', []);
  };

  const quickSearchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return menuItems
      .filter((item) => item.available && item.name.toLowerCase().includes(q))
      .sort(
        (a, b) =>
          Number(favoriteSet.has(b.id)) - Number(favoriteSet.has(a.id)) ||
          a.sortOrder - b.sortOrder
      )
      .slice(0, 6);
  }, [menuItems, searchQuery, favoriteSet]);

  const activeCategories = useMemo(
    () =>
      categories
        .filter((cat) => cat.active)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  const groupedSections = useMemo<GroupedCategorySection[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const availableItems = menuItems.filter((item) => {
      if (!item.available) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const sortByFavoriteThenOrder = (a: MenuItem, b: MenuItem) =>
      Number(favoriteSet.has(b.id)) - Number(favoriteSet.has(a.id)) ||
      a.sortOrder - b.sortOrder;

    const targetCategories =
      selectedCategory === 'todos'
        ? activeCategories
        : activeCategories.filter((cat) => cat.id === selectedCategory);

    const sections: GroupedCategorySection[] = [];
    const matchedIds = new Set<string>();

    if (selectedCategory === 'todos') {
      const favoriteItems = availableItems
        .filter((item) => favoriteSet.has(item.id))
        .sort((a, b) => a.sortOrder - b.sortOrder);

      if (favoriteItems.length > 0) {
        sections.push({
          category: {
            id: 'favoritos',
            name: 'Seus Favoritos',
            description: 'Seus itens preferidos salvos neste dispositivo para pedir mais rápido.',
            sortOrder: -1,
            active: true,
          },
          items: favoriteItems,
        });
      }
    }

    for (const cat of targetCategories) {
      const itemsInCat = availableItems
        .filter((item) => item.category === cat.id)
        .sort(sortByFavoriteThenOrder);
      if (itemsInCat.length > 0) {
        itemsInCat.forEach((it) => matchedIds.add(it.id));
        sections.push({ category: cat, items: itemsInCat });
      }
    }

    if (selectedCategory === 'todos') {
      const uncategorized = availableItems
        .filter((item) => !matchedIds.has(item.id))
        .sort(sortByFavoriteThenOrder);
      if (uncategorized.length > 0) {
        sections.push({
          category: {
            id: 'outros',
            name: 'Outras Opções',
            description: 'Itens especiais disponíveis hoje no cardápio.',
            sortOrder: 999,
            active: true,
          },
          items: uncategorized,
        });
      }
    }

    return sections;
  }, [activeCategories, menuItems, selectedCategory, searchQuery, favoriteSet]);

  const totalVisibleItems = useMemo(() => {
    const uniqueIds = new Set<string>();
    groupedSections.forEach((sec) => sec.items.forEach((it) => uniqueIds.add(it.id)));
    return uniqueIds.size;
  }, [groupedSections]);

  const getItemQuantityInCart = (itemId: string): number =>
    cart
      .filter((entry) => entry.item.id === itemId)
      .reduce((sum, entry) => sum + entry.quantity, 0);

  const whatsappDirectUrl = `https://wa.me/${sanitizePhoneDigits(
    store.whatsappNumber
  )}?text=${encodeURIComponent(
    `Olá! Gostaria de tirar uma dúvida sobre o cardápio da ${store.storeName}.`
  )}`;

  const scrollToSection = (id: string, categoryId?: string) => {
    if (categoryId) setSelectedCategory(categoryId);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleTopSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setIsSearchFocused(false);
    setSelectedCategory('todos');
    scrollToSection('cardapio');
  };

  return (
    <div id="topo" className="min-h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col transition-colors">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#topo"
            className="font-display text-xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 whitespace-nowrap shrink-0"
          >
            {store.storeName}
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600 dark:text-zinc-400"
          >
            <button
              type="button"
              onClick={() => scrollToSection('cardapio', 'todos')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Cardápio
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('cardapio', 'combos')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Combos
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('sobre')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Sobre
            </button>
            <button
              type="button"
              onClick={onOpenOrderHistory}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Perfil
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Lojista
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenCart}
              className={`relative h-10 px-4 rounded-lg text-white text-sm font-semibold inline-flex items-center gap-2.5 transition-all duration-200 whitespace-nowrap shrink-0 ${
                isCartHighlighted
                  ? 'bg-orange-600 dark:bg-orange-500 scale-[1.03]'
                  : 'bg-zinc-900 dark:bg-orange-600 hover:bg-zinc-800 dark:hover:bg-orange-500'
              }`}
            >
              {cartPulseSeq > 0 && (
                <span
                  key={`cart-ring-${cartPulseSeq}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-lg border-2 border-orange-500 dark:border-orange-300 animate-cart-ring"
                />
              )}
              <span
                key={`cart-icon-${cartPulseSeq}`}
                className={`inline-flex items-center justify-center ${
                  cartPulseSeq > 0 ? 'animate-cart-pop' : ''
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
              </span>
              <span>Sacola</span>
              {totalItemsInBag > 0 && (
                <span className="font-mono text-xs tabular-nums text-orange-200 dark:text-orange-100">
                  {totalItemsInBag} · {formatBRL(bagSubtotal)}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Top Search & Utility Toolbar */}
        <section
          aria-label="Pesquisa rápida no cardápio"
          className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/70"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              ref={searchContainerRef}
              className="relative flex-1 max-w-2xl"
              onBlur={(e) => {
                if (!searchContainerRef.current?.contains(e.relatedTarget as Node)) {
                  setIsSearchFocused(false);
                }
              }}
            >
              <form onSubmit={handleTopSearchSubmit} className="relative flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onFocus={() => setIsSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setIsSearchFocused(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setIsSearchFocused(false);
                      }
                    }}
                    placeholder="Pesquisar item pelo nome (ex.: Smash, Chicken, Fritas, Milkshake)..."
                    aria-label="Pesquisar item do cardápio pelo nome"
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-hidden shadow-2xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Limpar pesquisa"
                      className="h-8 w-8 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  className="h-11 px-4 rounded-xl bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-900 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Buscar
                </button>
              </form>

              {isSearchFocused && searchQuery.trim().length > 0 && (
                <div
                  role="region"
                  aria-label="Resultados rápidos da pesquisa"
                  className="absolute left-0 right-0 top-full mt-2 z-20 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg overflow-hidden"
                >
                  {quickSearchMatches.length === 0 ? (
                    <div className="px-4 py-4 text-sm text-zinc-500 dark:text-zinc-400">
                      Nenhum item encontrado com o nome &ldquo;{searchQuery.trim()}&rdquo;.
                    </div>
                  ) : (
                    <>
                      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-80 overflow-y-auto">
                        {quickSearchMatches.map((item) => {
                          const catLabel = getCategoryName(item.category, categories);
                          return (
                            <li
                              key={item.id}
                              className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setIsSearchFocused(false);
                                  setSelectedItem(item);
                                }}
                                className="flex items-center gap-3 min-w-0 flex-1 text-left"
                              >
                                <ProductVisual
                                  imageUrl={item.imageUrl}
                                  name={item.name}
                                  category={item.category}
                                  categoryLabel={catLabel}
                                  className="w-14 h-11 rounded-lg shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {item.name}
                                  </p>
                                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                    {catLabel} · {item.prepTimeMinutes} min
                                  </p>
                                </div>
                              </button>

                              <div className="flex items-center gap-3 shrink-0">
                                <span className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                  {formatBRL(item.price)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleQuickAddOrCustomize(item)}
                                  className="h-9 px-3 rounded-lg bg-zinc-900 dark:bg-orange-600 hover:bg-orange-600 dark:hover:bg-orange-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                                >
                                  {item.options && item.options.length > 0 ? 'Opções' : 'Adicionar'}
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                      <div className="px-4 py-2.5 bg-zinc-50 dark:bg-zinc-950/60 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs">
                        <span className="text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                          {totalVisibleItems}{' '}
                          {totalVisibleItems === 1 ? 'resultado no cardápio' : 'resultados no cardápio'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setIsSearchFocused(false);
                            setSelectedCategory('todos');
                            scrollToSection('cardapio');
                          }}
                          className="font-semibold text-zinc-900 dark:text-zinc-100 hover:underline underline-offset-2"
                        >
                          Ver no cardápio
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onToggleTheme}
                aria-pressed={theme === 'dark'}
                aria-label={
                  theme === 'dark'
                    ? 'Alternar para tema claro'
                    : 'Alternar para tema escuro'
                }
                className="h-11 px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 shadow-2xs"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-4 h-4 text-amber-400" />
                    <span>Claro</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 text-zinc-600" />
                    <span>Escuro</span>
                  </>
                )}
              </button>

              {trackedOrders.length > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenOrderTracking(trackedOrders[0]?.id)}
                  aria-label="Abrir acompanhamento do pedido"
                  className="h-11 px-3.5 rounded-xl border border-orange-200 dark:border-orange-900/60 bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-950/60 text-orange-800 dark:text-orange-300 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 shadow-2xs"
                >
                  <Clock className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  <span>Acompanhar</span>
                  <span className="font-mono text-xs tabular-nums">
                    ({trackedOrders.length})
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenOrderHistory}
                aria-label="Abrir perfil e histórico de pedidos"
                className="h-11 px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 shadow-2xs"
              >
                <User className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
                <span>Perfil</span>
                {orderHistoryCount > 0 && (
                  <span className="font-mono text-xs text-orange-700 dark:text-orange-400 tabular-nums">
                    ({orderHistoryCount})
                  </span>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Live Tracked Orders & Browser Notification Banner */}
        {(activeStatusAlert || trackedOrders.length > 0) && (
          <section
            aria-label="Acompanhamento de pedidos"
            className="border-b border-zinc-200 dark:border-zinc-800 bg-orange-50/60 dark:bg-orange-950/25"
          >
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 space-y-2">
              {activeStatusAlert && (
                <div
                  role="alert"
                  className="rounded-xl bg-emerald-600 text-white px-4 py-3 flex items-center justify-between gap-3 shadow-xs"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Bell className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-bold">{activeStatusAlert.title}</p>
                      <p className="text-emerald-50">{activeStatusAlert.body}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenOrderTracking(activeStatusAlert.orderId)}
                      className="h-8 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                    >
                      Acompanhar
                    </button>
                    <button
                      type="button"
                      onClick={onDismissStatusAlert}
                      aria-label="Fechar alerta"
                      className="h-8 w-8 rounded-lg hover:bg-emerald-700 flex items-center justify-center shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {trackedOrders.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {trackedOrders.slice(0, 2).map((tracked) => (
                      <div key={tracked.id} className="inline-flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
                        <button
                          type="button"
                          onClick={() => onOpenOrderTracking(tracked.id)}
                          className="inline-flex items-center gap-2 hover:underline underline-offset-2 text-left"
                        >
                          <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            #{tracked.orderNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              tracked.status === 'saiu' || tracked.status === 'pronto'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : tracked.status === 'cancelado'
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-orange-700 dark:text-orange-400'
                            }`}
                          >
                            {ORDER_TRACK_LABELS[tracked.status]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            Ver progresso
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDismissTrackedOrder(tracked.id)}
                          aria-label={`Remover acompanhamento do pedido #${tracked.orderNumber}`}
                          className="text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 ml-0.5"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {notificationPermission === 'default' && (
                    <button
                      type="button"
                      onClick={() => void onRequestNotifications()}
                      className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>Ativar alertas no navegador</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-10 lg:pt-12 lg:pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center py-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-4">
                <span
                  className={
                    storeStatus.isOpenNow
                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      : 'text-red-700 dark:text-red-400 font-semibold'
                  }
                >
                  {storeStatus.isOpenNow ? 'Aberto agora' : 'Fechado'}
                </span>
                <span aria-hidden="true">·</span>
                <span>Horário: {storeStatus.scheduleLabel}</span>
                <span aria-hidden="true">·</span>
                <span>Preparo: {prepTimeEstimate}</span>
                <span aria-hidden="true">·</span>
                <span>Entrega em {store.estimatedTime}</span>
              </div>

              {!storeStatus.isOpenNow && (
                <div
                  role="status"
                  className="mb-5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-4 py-3 text-xs text-red-800 dark:text-red-200 flex items-start gap-2.5 max-w-xl"
                >
                  <Clock className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">Fechado no momento</span>
                    <span>
                      {storeStatus.isManualClosed
                        ? `A loja pausou temporariamente novos pedidos. Horário habitual: ${storeStatus.scheduleLabel}.`
                        : `Estamos fora do horário de atendimento (${storeStatus.scheduleLabel}). Você pode explorar o cardápio e montar sua sacola, mas o checkout fica disponível apenas no horário de funcionamento.`}
                    </span>
                  </div>
                </div>
              )}

              <h1
                className="font-display font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 mb-4"
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3.5rem)',
                  lineHeight: 1.06,
                  textWrap: 'balance',
                }}
              >
                Chapa quente, ingredientes frescos e pedido direto no WhatsApp.
              </h1>

              <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl mb-8">
                {store.tagline}
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => scrollToSection('cardapio')}
                  className="h-12 px-6 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Explorar Cardápio
                </button>
                <a
                  href={whatsappDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-12 px-5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600 hover:bg-zinc-50 dark:hover:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Falar no WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-64 sm:h-80 lg:h-full min-h-[320px] w-full overflow-hidden rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <img
                  src={HERO_IMAGE_PATH}
                  alt="Burger artesanal duplo com cheddar derretido e bacon na chapa"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-5 text-white">
                  <p className="text-xs text-zinc-200 font-medium">
                    Destaque da chapa · Feito na hora
                  </p>
                  <p className="font-display text-lg font-bold">
                    Duplo Smash Cheddar &amp; Cebola Caramelizada
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column info strip */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-y border-zinc-200 dark:border-zinc-800 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800">
            <div className="py-4 sm:pr-6 flex items-start gap-3">
              <MapPin className="w-4 h-4 text-zinc-500 dark:text-zinc-400 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Endereço para retirada
                </p>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {store.address}
                </p>
              </div>
            </div>

            <div className="py-4 sm:px-6 flex items-start gap-3">
              <Clock className="w-4 h-4 text-zinc-500 dark:text-zinc-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Horário de funcionamento
                </p>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {store.openingHours}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                  Pedidos: {storeStatus.scheduleLabel}
                </p>
              </div>
            </div>

            <div className="py-4 sm:px-6 flex items-start gap-3">
              <Flame className="w-4 h-4 text-zinc-500 dark:text-zinc-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Preparo &amp; entrega
                </p>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums">
                  {store.deliveryFee > 0 ? formatBRL(store.deliveryFee) : 'Entrega grátis'}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                  Preparo: {prepTimeEstimate}
                </p>
              </div>
            </div>

            <div className="py-4 sm:pl-6 flex items-start gap-3">
              <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Pedidos no WhatsApp
                </p>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums">
                  {formatPhoneDisplay(store.whatsappNumber)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Cardápio Section Grouped by Category */}
        <section id="cardapio" className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-50">
                Cardápio Completo
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                Navegue por categoria, personalize suas observações e envie direto para nossa cozinha.
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 flex flex-wrap items-center gap-2">
                <span>
                  Tempo estimado de preparo:{' '}
                  <strong className="font-mono font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
                    {prepTimeEstimate}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Entrega:{' '}
                  <span className="font-mono tabular-nums">{store.estimatedTime}</span>
                </span>
              </p>
            </div>

            {searchQuery.trim() && (
              <div className="flex items-center gap-3 text-sm text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3.5 py-2 shrink-0">
                <span>
                  Filtrando por{' '}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    &ldquo;{searchQuery.trim()}&rdquo;
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-semibold text-orange-700 dark:text-orange-400 hover:text-orange-800 dark:hover:text-orange-300 whitespace-nowrap"
                >
                  Limpar filtro
                </button>
              </div>
            )}
          </div>

          {/* Dynamic Category segmented filter bar */}
          <div
            role="tablist"
            aria-label="Categorias do cardápio"
            className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-10"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'todos'}
              onClick={() => setSelectedCategory('todos')}
              className={`px-4 h-10 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === 'todos'
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
              }`}
            >
              Todas as categorias
            </button>
            {activeCategories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-4 h-10 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                      : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>

          {totalVisibleItems === 0 ? (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 py-14 px-6 text-center">
              <p className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                Nenhum item encontrado
              </p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-5">
                Tente limpar o filtro de busca ou selecionar outra categoria.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('todos');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-orange-600 text-white text-sm font-semibold hover:bg-zinc-800 dark:hover:bg-orange-500 transition-colors"
              >
                Mostrar todo o cardápio
              </button>
            </div>
          ) : (
            <div className="space-y-14">
              {groupedSections.map((section, sectionIdx) => (
                <div
                  key={section.category.id}
                  className={sectionIdx > 0 ? 'pt-10 border-t border-zinc-200 dark:border-zinc-800' : ''}
                >
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-6">
                    <div>
                      <div className="flex items-baseline gap-3">
                        <h3 className="font-display text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                          {section.category.name}
                        </h3>
                        <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {section.items.length}{' '}
                          {section.items.length === 1 ? 'opção' : 'opções'}
                        </span>
                      </div>
                      {section.category.description && (
                        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                          {section.category.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                    {section.items.map((item) => {
                      const qty = getItemQuantityInCart(item.id);
                      const isFav = favoriteSet.has(item.id);
                      const categoryLabel =
                        section.category.id === 'favoritos'
                          ? getCategoryName(item.category, categories)
                          : section.category.name;
                      return (
                        <article
                          key={`${section.category.id}-${item.id}`}
                          className="group flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                        >
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setSelectedItem(item)}
                              className="block w-full text-left focus:outline-hidden"
                            >
                              <ProductVisual
                                imageUrl={item.imageUrl}
                                name={item.name}
                                category={item.category}
                                categoryLabel={categoryLabel}
                                className="aspect-[4/3] w-full"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFavorite(item.id)}
                              aria-pressed={isFav}
                              aria-label={
                                isFav
                                  ? `Remover ${item.name} dos favoritos`
                                  : `Favoritar ${item.name}`
                              }
                              className="absolute top-3 right-3 z-10 h-10 w-10 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xs border border-zinc-200 dark:border-zinc-700 flex items-center justify-center shadow-xs hover:bg-white dark:hover:bg-zinc-800 transition-colors"
                            >
                              <Heart
                                className={`w-4 h-4 transition-colors ${
                                  isFav
                                    ? 'fill-rose-500 text-rose-500'
                                    : 'text-zinc-600 dark:text-zinc-300 hover:text-rose-500'
                                }`}
                              />
                            </button>
                          </div>

                          <div className="p-5 flex-1 flex flex-col">
                            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mb-1.5">
                              <span>{categoryLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.prepTimeMinutes} min</span>
                              {item.options && item.options.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Personalizável</span>
                                </>
                              )}
                              {item.featured && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-orange-700 dark:text-orange-400 font-medium">
                                    Mais pedido
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="flex items-start justify-between gap-3 mb-2">
                              <button
                                type="button"
                                onClick={() => setSelectedItem(item)}
                                className="text-left"
                              >
                                <h4 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-50 group-hover:text-orange-700 dark:group-hover:text-orange-400 transition-colors">
                                  {item.name}
                                </h4>
                              </button>
                              <span className="font-mono text-base font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums shrink-0">
                                {formatBRL(item.price)}
                              </span>
                            </div>

                            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-2 mb-3 flex-1">
                              {item.description}
                            </p>

                            <div className="border-t border-zinc-100 dark:border-zinc-800">
                              <StarRating
                                itemName={item.name}
                                rating={itemRatings[item.id]}
                                onRate={(stars) => handleRateItem(item.id, stars)}
                              />
                            </div>

                            <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => setSelectedItem(item)}
                                className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors"
                              >
                                {item.options && item.options.length > 0
                                  ? `Opções (${item.options.length})`
                                  : 'Personalizar'}
                              </button>

                              {qty > 0 ? (
                                <div className="flex items-center border border-zinc-200 dark:border-zinc-700 rounded-lg bg-zinc-50 dark:bg-zinc-800">
                                  <button
                                    type="button"
                                    onClick={() => onUpdateCartQtyByItemId(item.id, -1)}
                                    aria-label={`Remover uma unidade de ${item.name}`}
                                    className="h-9 w-9 flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="w-7 text-center font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleQuickAddOrCustomize(item)}
                                    aria-label={`Adicionar mais uma unidade de ${item.name}`}
                                    className="h-9 w-9 flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleQuickAddOrCustomize(item)}
                                  className="h-9 px-4 rounded-lg bg-zinc-900 dark:bg-orange-600 hover:bg-orange-600 dark:hover:bg-orange-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                                >
                                  Adicionar
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Story / Pickup Section */}
        <section id="sobre" className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 mt-10">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-50">
                Preparo artesanal, sem taxas de intermediários.
              </h2>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
                Cada lanche é prensado na hora em chapa de ferro com blend bovino fresco, pão brioche selado na manteiga e molhos feitos diariamente na cozinha. Ao pedir direto pelo nosso cardápio, o pedido cai na nossa bancada e vai direto para o WhatsApp da loja.
              </p>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Painel Administrativo
                </span>
                <SlidersHorizontal className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
              </div>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                É o proprietário da lanchonete? Acesse o painel administrativo para gerenciar categorias, itens do cardápio, acompanhar novos pedidos em tempo real e atualizar o WhatsApp de recebimento.
              </p>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="w-full h-10 rounded-lg border border-zinc-900 dark:border-zinc-200 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-900 dark:hover:bg-zinc-100 hover:text-white dark:hover:text-zinc-900 text-sm font-semibold transition-colors"
              >
                Acessar Painel do Lojista
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{store.storeName}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{store.address}</span>
          </div>
          <div className="flex items-center gap-6">
            <span>{store.openingHours}</span>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="font-semibold text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors"
            >
              Área do Lojista
            </button>
          </div>
        </div>
      </footer>

      <ItemDetailModal
        item={selectedItem}
        categoryLabel={selectedItem ? getCategoryName(selectedItem.category, categories) : ''}
        isFavorite={selectedItem ? favoriteSet.has(selectedItem.id) : false}
        onToggleFavorite={selectedItem ? () => toggleFavorite(selectedItem.id) : undefined}
        rating={selectedItem ? itemRatings[selectedItem.id] : undefined}
        onRate={selectedItem ? (stars) => handleRateItem(selectedItem.id, stars) : undefined}
        onClose={() => setSelectedItem(null)}
        onAdd={(item, qty, notes, selectedOpts) =>
          onAddToCart(item, qty, notes, selectedOpts)
        }
      />
    </div>
  );
}
