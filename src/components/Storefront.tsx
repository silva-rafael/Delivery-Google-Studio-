import {
  Clock,
  Flame,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { getCategoryName, HERO_IMAGE_PATH } from '../data/seedMenu';
import type { CartItem, MenuCategory, MenuItem, MenuItemOption, StoreConfig } from '../types';
import { formatBRL, formatPhoneDisplay, sanitizePhoneDigits } from '../utils/whatsapp';
import { ItemDetailModal } from './ItemDetailModal';
import { ProductVisual } from './ProductVisual';

interface StorefrontProps {
  store: StoreConfig;
  categories: MenuCategory[];
  menuItems: MenuItem[];
  cart: CartItem[];
  onAddToCart: (
    item: MenuItem,
    quantity?: number,
    notes?: string,
    selectedOptions?: MenuItemOption[]
  ) => void;
  onUpdateCartQtyByItemId: (itemId: string, delta: number) => void;
  onOpenCart: () => void;
  onOpenAdmin: () => void;
}

interface GroupedCategorySection {
  category: MenuCategory;
  items: MenuItem[];
}

export function Storefront({
  store,
  categories,
  menuItems,
  cart,
  onAddToCart,
  onUpdateCartQtyByItemId,
  onOpenCart,
  onOpenAdmin,
}: StorefrontProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const totalItemsInBag = cart.reduce((sum, entry) => sum + entry.quantity, 0);
  const bagSubtotal = cart.reduce((sum, entry) => {
    const optsDelta = entry.selectedOptions.reduce((oSum, opt) => oSum + opt.priceDelta, 0);
    return sum + (entry.item.price + optsDelta) * entry.quantity;
  }, 0);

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
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, 6);
  }, [menuItems, searchQuery]);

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

    const targetCategories =
      selectedCategory === 'todos'
        ? activeCategories
        : activeCategories.filter((cat) => cat.id === selectedCategory);

    const sections: GroupedCategorySection[] = [];
    const matchedIds = new Set<string>();

    for (const cat of targetCategories) {
      const itemsInCat = availableItems
        .filter((item) => item.category === cat.id)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      if (itemsInCat.length > 0) {
        itemsInCat.forEach((it) => matchedIds.add(it.id));
        sections.push({ category: cat, items: itemsInCat });
      }
    }

    if (selectedCategory === 'todos') {
      const uncategorized = availableItems.filter((item) => !matchedIds.has(item.id));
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
  }, [activeCategories, menuItems, selectedCategory, searchQuery]);

  const totalVisibleItems = groupedSections.reduce((sum, sec) => sum + sec.items.length, 0);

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
    <div id="topo" className="min-h-screen bg-white text-zinc-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-zinc-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#topo"
            className="font-display text-xl font-extrabold tracking-tight text-zinc-900 whitespace-nowrap shrink-0"
          >
            {store.storeName}
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600"
          >
            <button
              type="button"
              onClick={() => scrollToSection('cardapio', 'todos')}
              className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Cardápio
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('cardapio', 'combos')}
              className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Combos
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('sobre')}
              className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Sobre
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Lojista
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenCart}
              className="h-10 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold inline-flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Sacola</span>
              {totalItemsInBag > 0 && (
                <span className="font-mono text-xs tabular-nums text-orange-300">
                  {totalItemsInBag} · {formatBRL(bagSubtotal)}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Top Search Bar */}
        <section
          aria-label="Pesquisa rápida no cardápio"
          className="border-b border-zinc-200 bg-zinc-50/80"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3">
            <div
              ref={searchContainerRef}
              className="relative max-w-2xl"
              onBlur={(e) => {
                if (!searchContainerRef.current?.contains(e.relatedTarget as Node)) {
                  setIsSearchFocused(false);
                }
              }}
            >
              <form onSubmit={handleTopSearchSubmit} className="relative flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-hidden shadow-2xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Limpar pesquisa"
                      className="h-8 w-8 rounded-lg text-zinc-400 hover:text-zinc-900 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  className="h-11 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Buscar
                </button>
              </form>

              {isSearchFocused && searchQuery.trim().length > 0 && (
                <div
                  role="region"
                  aria-label="Resultados rápidos da pesquisa"
                  className="absolute left-0 right-0 top-full mt-2 z-20 rounded-xl border border-zinc-200 bg-white shadow-lg overflow-hidden"
                >
                  {quickSearchMatches.length === 0 ? (
                    <div className="px-4 py-4 text-sm text-zinc-500">
                      Nenhum item encontrado com o nome &ldquo;{searchQuery.trim()}&rdquo;.
                    </div>
                  ) : (
                    <>
                      <ul className="divide-y divide-zinc-100 max-h-80 overflow-y-auto">
                        {quickSearchMatches.map((item) => {
                          const catLabel = getCategoryName(item.category, categories);
                          return (
                            <li
                              key={item.id}
                              className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-zinc-50 transition-colors"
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
                                  <p className="text-sm font-semibold text-zinc-900 truncate">
                                    {item.name}
                                  </p>
                                  <p className="text-xs text-zinc-500 truncate">
                                    {catLabel} · {item.prepTimeMinutes} min
                                  </p>
                                </div>
                              </button>

                              <div className="flex items-center gap-3 shrink-0">
                                <span className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
                                  {formatBRL(item.price)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleQuickAddOrCustomize(item)}
                                  className="h-9 px-3 rounded-lg bg-zinc-900 hover:bg-orange-600 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                                >
                                  {item.options && item.options.length > 0 ? 'Opções' : 'Adicionar'}
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                      <div className="px-4 py-2.5 bg-zinc-50 border-t border-zinc-100 flex items-center justify-between text-xs">
                        <span className="text-zinc-500 font-mono tabular-nums">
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
                          className="font-semibold text-zinc-900 hover:underline underline-offset-2"
                        >
                          Ver no cardápio
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-10 lg:pt-12 lg:pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center py-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-600 mb-4">
                <span className={store.isOpen ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                  {store.isOpen ? 'Aberto agora' : 'Fechado no momento'}
                </span>
                <span aria-hidden="true">·</span>
                <span>Entrega em {store.estimatedTime}</span>
                <span aria-hidden="true">·</span>
                <span>Retirada sem taxa</span>
              </div>

              <h1
                className="font-display font-extrabold tracking-tight text-zinc-900 mb-4"
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3.5rem)',
                  lineHeight: 1.06,
                  textWrap: 'balance',
                }}
              >
                Chapa quente, ingredientes frescos e pedido direto no WhatsApp.
              </h1>

              <p className="text-base text-zinc-600 leading-relaxed max-w-xl mb-8">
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
                  className="h-12 px-5 rounded-xl border border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 text-zinc-800 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600" />
                  <span>Falar no WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-64 sm:h-80 lg:h-full min-h-[320px] w-full overflow-hidden rounded-2xl bg-zinc-100 border border-zinc-200">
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
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-y border-zinc-200 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200">
            <div className="py-4 sm:pr-6 flex items-start gap-3">
              <MapPin className="w-4 h-4 text-zinc-500 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-500">Endereço para retirada</p>
                <p className="text-sm font-semibold text-zinc-900 truncate">{store.address}</p>
              </div>
            </div>

            <div className="py-4 sm:px-6 flex items-start gap-3">
              <Clock className="w-4 h-4 text-zinc-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-zinc-500">Funcionamento</p>
                <p className="text-sm font-semibold text-zinc-900">{store.openingHours}</p>
              </div>
            </div>

            <div className="py-4 sm:px-6 flex items-start gap-3">
              <Flame className="w-4 h-4 text-zinc-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-zinc-500">Taxa de entrega</p>
                <p className="text-sm font-semibold text-zinc-900 font-mono tabular-nums">
                  {store.deliveryFee > 0 ? formatBRL(store.deliveryFee) : 'Entrega grátis'}
                </p>
              </div>
            </div>

            <div className="py-4 sm:pl-6 flex items-start gap-3">
              <MessageCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-zinc-500">Pedidos no WhatsApp</p>
                <p className="text-sm font-semibold text-zinc-900 font-mono tabular-nums">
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
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900">
                Cardápio Completo
              </h2>
              <p className="text-sm text-zinc-600 mt-1">
                Navegue por categoria, personalize suas observações e envie direto para nossa cozinha.
              </p>
            </div>

            {searchQuery.trim() && (
              <div className="flex items-center gap-3 text-sm text-zinc-600 bg-zinc-50 border border-zinc-200 rounded-lg px-3.5 py-2 shrink-0">
                <span>
                  Filtrando por <strong className="text-zinc-900">&ldquo;{searchQuery.trim()}&rdquo;</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-semibold text-orange-700 hover:text-orange-800 whitespace-nowrap"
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
                  ? 'bg-zinc-900 text-white'
                  : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70'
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
                      ? 'bg-zinc-900 text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>

          {totalVisibleItems === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50 py-14 px-6 text-center">
              <p className="text-base font-semibold text-zinc-900 mb-1">
                Nenhum item encontrado
              </p>
              <p className="text-sm text-zinc-500 mb-5">
                Tente limpar o filtro de busca ou selecionar outra categoria.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('todos');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-lg bg-zinc-900 text-white text-sm font-semibold hover:bg-zinc-800 transition-colors"
              >
                Mostrar todo o cardápio
              </button>
            </div>
          ) : (
            <div className="space-y-14">
              {groupedSections.map((section, sectionIdx) => (
                <div
                  key={section.category.id}
                  className={sectionIdx > 0 ? 'pt-10 border-t border-zinc-200' : ''}
                >
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-6">
                    <div>
                      <div className="flex items-baseline gap-3">
                        <h3 className="font-display text-xl sm:text-2xl font-bold text-zinc-900">
                          {section.category.name}
                        </h3>
                        <span className="text-xs font-mono text-zinc-500 tabular-nums">
                          {section.items.length}{' '}
                          {section.items.length === 1 ? 'opção' : 'opções'}
                        </span>
                      </div>
                      {section.category.description && (
                        <p className="text-sm text-zinc-600 mt-1">
                          {section.category.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                    {section.items.map((item) => {
                      const qty = getItemQuantityInCart(item.id);
                      const categoryLabel = section.category.name;
                      return (
                        <article
                          key={item.id}
                          className="group flex flex-col rounded-2xl border border-zinc-200 bg-white overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedItem(item)}
                            className="text-left focus:outline-hidden"
                          >
                            <ProductVisual
                              imageUrl={item.imageUrl}
                              name={item.name}
                              category={item.category}
                              categoryLabel={categoryLabel}
                              className="aspect-[4/3] w-full"
                            />
                          </button>

                          <div className="p-5 flex-1 flex flex-col">
                            <div className="flex items-center gap-2 text-xs text-zinc-500 mb-1.5">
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
                                  <span className="text-orange-700 font-medium">Mais pedido</span>
                                </>
                              )}
                            </div>

                            <div className="flex items-start justify-between gap-3 mb-2">
                              <button
                                type="button"
                                onClick={() => setSelectedItem(item)}
                                className="text-left"
                              >
                                <h4 className="font-display text-lg font-bold text-zinc-900 group-hover:text-orange-700 transition-colors">
                                  {item.name}
                                </h4>
                              </button>
                              <span className="font-mono text-base font-semibold text-zinc-900 tabular-nums shrink-0">
                                {formatBRL(item.price)}
                              </span>
                            </div>

                            <p className="text-sm text-zinc-600 leading-relaxed line-clamp-2 mb-5 flex-1">
                              {item.description}
                            </p>

                            <div className="pt-3 border-t border-zinc-100 flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => setSelectedItem(item)}
                                className="text-xs font-semibold text-zinc-600 hover:text-zinc-900 transition-colors"
                              >
                                {item.options && item.options.length > 0
                                  ? `Opções (${item.options.length})`
                                  : 'Personalizar'}
                              </button>

                              {qty > 0 ? (
                                <div className="flex items-center border border-zinc-200 rounded-lg bg-zinc-50">
                                  <button
                                    type="button"
                                    onClick={() => onUpdateCartQtyByItemId(item.id, -1)}
                                    aria-label={`Remover uma unidade de ${item.name}`}
                                    className="h-9 w-9 flex items-center justify-center text-zinc-700 hover:text-zinc-900"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleQuickAddOrCustomize(item)}
                                    aria-label={`Adicionar mais uma unidade de ${item.name}`}
                                    className="h-9 w-9 flex items-center justify-center text-zinc-700 hover:text-zinc-900"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleQuickAddOrCustomize(item)}
                                  className="h-9 px-4 rounded-lg bg-zinc-900 hover:bg-orange-600 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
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
        <section id="sobre" className="border-t border-zinc-200 bg-zinc-50/70 mt-10">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900">
                Preparo artesanal, sem taxas de intermediários.
              </h2>
              <p className="text-sm sm:text-base text-zinc-600 leading-relaxed max-w-2xl">
                Cada lanche é prensado na hora em chapa de ferro com blend bovino fresco, pão brioche selado na manteiga e molhos feitos diariamente na cozinha. Ao pedir direto pelo nosso cardápio, o pedido cai na nossa bancada e vai direto para o WhatsApp da loja.
              </p>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-white border border-zinc-200 p-6 space-y-4">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-zinc-100">
                <span className="text-xs font-semibold text-zinc-500">Painel Administrativo</span>
                <SlidersHorizontal className="w-4 h-4 text-zinc-400" />
              </div>
              <p className="text-sm text-zinc-600 leading-relaxed">
                É o proprietário da lanchonete? Acesse o painel administrativo para gerenciar categorias, itens do cardápio, acompanhar novos pedidos em tempo real e atualizar o WhatsApp de recebimento.
              </p>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="w-full h-10 rounded-lg border border-zinc-900 text-zinc-900 hover:bg-zinc-900 hover:text-white text-sm font-semibold transition-colors"
              >
                Acessar Painel do Lojista
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
          <div>
            <span className="font-semibold text-zinc-900">{store.storeName}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{store.address}</span>
          </div>
          <div className="flex items-center gap-6">
            <span>{store.openingHours}</span>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="font-semibold text-zinc-700 hover:text-zinc-900 transition-colors"
            >
              Área do Lojista
            </button>
          </div>
        </div>
      </footer>

      <ItemDetailModal
        item={selectedItem}
        categoryLabel={selectedItem ? getCategoryName(selectedItem.category, categories) : ''}
        onClose={() => setSelectedItem(null)}
        onAdd={(item, qty, notes, selectedOpts) =>
          onAddToCart(item, qty, notes, selectedOpts)
        }
      />
    </div>
  );
}
