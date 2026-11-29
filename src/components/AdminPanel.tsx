import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  BellOff,
  CheckCircle2,
  ChefHat,
  Clock,
  Download,
  ExternalLink,
  FolderKanban,
  ImagePlus,
  Link2,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  Upload,
  UtensilsCrossed,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import { GALLERY_IMAGES, getCategoryName } from '../data/seedMenu';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, db, googleProvider } from '../firebase';
import {
  addAdminUser,
  deleteMenuCategory,
  deleteMenuItem,
  deleteOrder,
  removeAdminUser,
  saveMenuCategory,
  saveMenuItem,
  saveStoreConfig,
  seedInitialDataIfEmpty,
  subscribeAdmins,
  subscribeAllCategories,
  subscribeAllMenu,
  subscribeOrders,
  updateOrderStatus,
} from '../services/firestoreService';
import type {
  AdminUser,
  MenuCategory,
  MenuItem,
  MenuItemOption,
  Order,
  OrderStatus,
  StoreConfig,
} from '../types';
import {
  buildCustomerStatusWhatsAppUrl,
  formatBRL,
  formatPhoneDisplay,
  sanitizePhoneDigits,
} from '../utils/whatsapp';
import { getEffectiveOperatingHours, isWithinOperatingHours } from '../utils/storeHours';
import { downloadOrdersCsv } from '../utils/exportOrdersCsv';
import { processProductImageFile } from '../utils/imageUpload';
import { AdminAnalyticsSection } from './AdminAnalyticsSection';
import { KitchenTicketModal } from './KitchenTicketModal';
import { ProductVisual } from './ProductVisual';

interface AdminPanelProps {
  user: User | null;
  authReady: boolean;
  store: StoreConfig;
  onBackToStore: () => void;
}

type AdminTab = 'pedidos' | 'relatorios' | 'cardapio' | 'config';

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; bg: string; text: string; border: string }
> = {
  novo: {
    label: 'Novo Pedido',
    bg: 'bg-orange-50',
    text: 'text-orange-800',
    border: 'border-orange-200',
  },
  preparando: {
    label: 'Em Preparo',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
  },
  pronto: {
    label: 'Pronto',
    bg: 'bg-teal-50',
    text: 'text-teal-800',
    border: 'border-teal-200',
  },
  saiu: {
    label: 'Saiu p/ Entrega',
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    border: 'border-sky-200',
  },
  concluido: {
    label: 'Concluído',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
  },
  cancelado: {
    label: 'Cancelado',
    bg: 'bg-zinc-100',
    text: 'text-zinc-600',
    border: 'border-zinc-200',
  },
};

function playNewOrderChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [587.33, 880];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.08, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.32);
    });
  } catch {
    // Ignore audio context autoplay restriction errors
  }
}

function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Agora';
  if (ts instanceof Date) {
    return ts.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    const d = (ts as { toDate: () => Date }).toDate();
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Agora';
}

export function AdminPanel({ user, authReady, store, onBackToStore }: AdminPanelProps) {
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [activeTab, setActiveTab] = useState<AdminTab>('pedidos');

  const [orders, setOrders] = useState<Order[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [orderStatusFilter, setOrderStatusFilter] = useState<'todos' | OrderStatus>('todos');
  const [orderSearch, setOrderSearch] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [newOrderToast, setNewOrderToast] = useState<string | null>(null);
  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const firstOrderLoadRef = useRef(true);

  const [menuSearch, setMenuSearch] = useState('');
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<string>('todos');
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);
  const [printingOrder, setPrintingOrder] = useState<Order | null>(null);

  // Category modal & management state
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<MenuCategory | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catSortOrder, setCatSortOrder] = useState('1');
  const [catActive, setCatActive] = useState(true);
  const [savingCategory, setSavingCategory] = useState(false);
  const [catFormError, setCatFormError] = useState('');
  const [catDeleteNotice, setCatDeleteNotice] = useState('');
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);

  // Item modal form state
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemPrice, setItemPrice] = useState('34.90');
  const [itemCategory, setItemCategory] = useState<string>('burgers');
  const [itemImageUrl, setItemImageUrl] = useState(GALLERY_IMAGES[0].path);
  const [itemPrepTime, setItemPrepTime] = useState('15');
  const [itemSortOrder, setItemSortOrder] = useState('10');
  const [itemAvailable, setItemAvailable] = useState(true);
  const [itemFeatured, setItemFeatured] = useState(false);
  const [itemOptions, setItemOptions] = useState<MenuItemOption[]>([]);
  const [newOptLabel, setNewOptLabel] = useState('');
  const [newOptPrice, setNewOptPrice] = useState('0');
  const [savingItem, setSavingItem] = useState(false);
  const [itemFormError, setItemFormError] = useState('');
  const [imageUploading, setImageUploading] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const [imageUploadMeta, setImageUploadMeta] = useState('');
  const [isDragOverImage, setIsDragOverImage] = useState(false);
  const [showCustomImageUrlInput, setShowCustomImageUrlInput] = useState(false);
  const imageFileInputRef = useRef<HTMLInputElement>(null);

  // Store config form state
  const initialHours = getEffectiveOperatingHours(store);
  const [cfgName, setCfgName] = useState(store.storeName);
  const [cfgTagline, setCfgTagline] = useState(store.tagline);
  const [cfgWhatsapp, setCfgWhatsapp] = useState(store.whatsappNumber);
  const [cfgIsOpen, setCfgIsOpen] = useState(store.isOpen);
  const [cfgHours, setCfgHours] = useState(store.openingHours);
  const [cfgOpenTime, setCfgOpenTime] = useState(initialHours.openTime);
  const [cfgCloseTime, setCfgCloseTime] = useState(initialHours.closeTime);
  const [cfgAddress, setCfgAddress] = useState(store.address);
  const [cfgDeliveryFee, setCfgDeliveryFee] = useState(String(store.deliveryFee));
  const [cfgEstimatedPrepTime, setCfgEstimatedPrepTime] = useState(
    store.estimatedPrepTime?.trim() || '20–30 min'
  );
  const [cfgEstimatedTime, setCfgEstimatedTime] = useState(store.estimatedTime);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSavedNotice, setConfigSavedNotice] = useState('');

  // Add admin form
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [adminAddMsg, setAdminAddMsg] = useState('');

  useEffect(() => {
    const resolved = getEffectiveOperatingHours(store);
    setCfgName(store.storeName);
    setCfgTagline(store.tagline);
    setCfgWhatsapp(store.whatsappNumber);
    setCfgIsOpen(store.isOpen);
    setCfgHours(store.openingHours);
    setCfgOpenTime(resolved.openTime);
    setCfgCloseTime(resolved.closeTime);
    setCfgAddress(store.address);
    setCfgDeliveryFee(String(store.deliveryFee));
    setCfgEstimatedPrepTime(store.estimatedPrepTime?.trim() || '20–30 min');
    setCfgEstimatedTime(store.estimatedTime);
  }, [store]);

  useEffect(() => {
    if (!authReady) return;
    let active = true;

    async function verifyRole() {
      if (!user) {
        if (active) {
          setIsAuthorized(false);
          setCheckingAuth(false);
        }
        return;
      }

      setCheckingAuth(true);
      if (user.email === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified) {
        if (active) {
          setIsAuthorized(true);
          setCheckingAuth(false);
        }
        return;
      }

      try {
        const snap = await getDoc(doc(db, 'admins', user.uid));
        if (active) {
          setIsAuthorized(snap.exists());
          setCheckingAuth(false);
        }
      } catch {
        if (active) {
          setIsAuthorized(false);
          setCheckingAuth(false);
        }
      }
    }

    void verifyRole();
    return () => {
      active = false;
    };
  }, [user, authReady]);

  useEffect(() => {
    if (!isAuthorized) return;

    void seedInitialDataIfEmpty();
    setDataLoading(true);

    const unsubOrders = subscribeOrders((list) => {
      if (firstOrderLoadRef.current) {
        firstOrderLoadRef.current = false;
        list.forEach((o) => knownOrderIdsRef.current.add(o.id));
      } else {
        const brandNew = list.filter(
          (o) => o.status === 'novo' && !knownOrderIdsRef.current.has(o.id)
        );
        if (brandNew.length > 0) {
          brandNew.forEach((o) => knownOrderIdsRef.current.add(o.id));
          setNewOrderToast(
            `Novo pedido #${brandNew[0].orderNumber} de ${brandNew[0].customerName}`
          );
          if (soundEnabled) {
            playNewOrderChime();
          }
        }
      }
      setOrders(list);
      setDataLoading(false);
    });

    const unsubCategories = subscribeAllCategories((list) => {
      setCategories(list);
    });

    const unsubMenu = subscribeAllMenu((list) => {
      setMenuItems(list);
    });

    const unsubAdmins = subscribeAdmins((list) => {
      setAdmins(list);
    });

    return () => {
      unsubOrders();
      unsubCategories();
      unsubMenu();
      unsubAdmins();
    };
  }, [isAuthorized, soundEnabled]);

  const handleGoogleSignIn = async () => {
    setLoginError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? `Não foi possível entrar: ${err.message}`
          : 'Erro ao fazer login com Google.'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setIsAuthorized(false);
  };

  const openCreateCategoryModal = () => {
    setEditingCategory(null);
    setCatName('');
    setCatDesc('');
    setCatSortOrder(String(categories.length + 1));
    setCatActive(true);
    setCatFormError('');
    setIsCategoryModalOpen(true);
  };

  const openEditCategoryModal = (cat: MenuCategory) => {
    setEditingCategory(cat);
    setCatName(cat.name);
    setCatDesc(cat.description);
    setCatSortOrder(String(cat.sortOrder));
    setCatActive(cat.active);
    setCatFormError('');
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    setCatFormError('');
    if (catName.trim().length < 2) {
      setCatFormError('O nome da categoria deve ter pelo menos 2 caracteres.');
      return;
    }

    setSavingCategory(true);
    try {
      await saveMenuCategory(editingCategory ? editingCategory.id : null, {
        name: catName.trim(),
        description: catDesc.trim(),
        sortOrder: Number(catSortOrder) || 1,
        active: catActive,
      });
      setIsCategoryModalOpen(false);
    } catch {
      setCatFormError('Erro ao salvar categoria. Verifique os campos e tente novamente.');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (cat: MenuCategory) => {
    setCatDeleteNotice('');
    const countInCat = menuItems.filter((item) => item.category === cat.id).length;
    if (countInCat > 0) {
      setCatDeleteNotice(
        `A categoria "${cat.name}" possui ${countInCat} ${countInCat === 1 ? 'item vinculado' : 'itens vinculados'}. Mova ou exclua esses itens antes de remover a categoria.`
      );
      setConfirmDeleteCatId(null);
      return;
    }
    await deleteMenuCategory(cat.id);
    setConfirmDeleteCatId(null);
  };

  const openCreateItemModal = () => {
    setEditingItem(null);
    setItemName('');
    setItemDesc('');
    setItemPrice('34.90');
    setItemCategory(categories[0]?.id || 'burgers');
    setItemImageUrl(GALLERY_IMAGES[0].path);
    setItemPrepTime('15');
    setItemSortOrder(String(menuItems.length + 1));
    setItemAvailable(true);
    setItemFeatured(false);
    setItemOptions([]);
    setNewOptLabel('');
    setNewOptPrice('0');
    setItemFormError('');
    setImageUploadError('');
    setImageUploadMeta('');
    setIsDragOverImage(false);
    setShowCustomImageUrlInput(false);
    setIsItemModalOpen(true);
  };

  const openEditItemModal = (item: MenuItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemDesc(item.description);
    setItemPrice(String(item.price));
    setItemCategory(item.category);
    setItemImageUrl(item.imageUrl);
    setItemPrepTime(String(item.prepTimeMinutes));
    setItemSortOrder(String(item.sortOrder));
    setItemAvailable(item.available);
    setItemFeatured(item.featured);
    setItemOptions(item.options || []);
    setNewOptLabel('');
    setNewOptPrice('0');
    setItemFormError('');
    setImageUploadError('');
    setImageUploadMeta(
      item.imageUrl.startsWith('data:image/')
        ? 'Foto enviada salva no produto'
        : ''
    );
    setIsDragOverImage(false);
    setShowCustomImageUrlInput(
      Boolean(
        item.imageUrl &&
          !item.imageUrl.startsWith('data:image/') &&
          !GALLERY_IMAGES.some((g) => g.path === item.imageUrl)
      )
    );
    setIsItemModalOpen(true);
  };

  const handleImageFileSelection = async (file: File | undefined) => {
    if (!file) return;
    setImageUploadError('');
    setImageUploading(true);
    try {
      const processed = await processProductImageFile(file);
      setItemImageUrl(processed.dataUrl);
      setImageUploadMeta(
        `${processed.width}×${processed.height} px · ${processed.sizeKb} KB`
      );
      setShowCustomImageUrlInput(false);
    } catch (err) {
      setImageUploadError(
        err instanceof Error
          ? err.message
          : 'Não foi possível processar a foto selecionada.'
      );
    } finally {
      setImageUploading(false);
      if (imageFileInputRef.current) {
        imageFileInputRef.current.value = '';
      }
    }
  };

  const handleImageDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOverImage(false);
    const file = e.dataTransfer.files?.[0];
    void handleImageFileSelection(file);
  };

  const handleAddOptionToItem = (label: string, priceValue: number) => {
    const cleanLabel = label.trim().slice(0, 60);
    if (cleanLabel.length < 2) return;
    if (itemOptions.length >= 20) return;
    const slug = cleanLabel
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    const id = `${slug || 'opt'}_${Math.random().toString(36).slice(2, 6)}`;
    const priceDelta = Math.max(0, Math.min(500, Number(priceValue.toFixed(2))));
    setItemOptions((prev) => [...prev, { id, label: cleanLabel, priceDelta }]);
  };

  const handleSaveMenuItem = async (e: FormEvent) => {
    e.preventDefault();
    setItemFormError('');
    const parsedPrice = Number(itemPrice.replace(',', '.'));
    if (itemName.trim().length < 2) {
      setItemFormError('Nome deve ter pelo menos 2 caracteres.');
      return;
    }
    if (itemDesc.trim().length < 4) {
      setItemFormError('Descrição deve ter pelo menos 4 caracteres.');
      return;
    }
    if (!itemCategory) {
      setItemFormError('Crie ou selecione uma categoria antes de salvar o item.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 5000) {
      setItemFormError('Informe um preço válido maior que zero.');
      return;
    }
    if (itemImageUrl.trim().length > 200000) {
      setItemFormError('A imagem excede o limite suportado. Envie uma foto menor.');
      return;
    }

    setSavingItem(true);
    try {
      await saveMenuItem(editingItem ? editingItem.id : null, {
        name: itemName.trim(),
        description: itemDesc.trim(),
        price: parsedPrice,
        category: itemCategory,
        imageUrl: itemImageUrl.trim(),
        available: itemAvailable,
        featured: itemFeatured,
        prepTimeMinutes: Number(itemPrepTime) || 15,
        sortOrder: Number(itemSortOrder) || 1,
        options: itemOptions,
      });
      setIsItemModalOpen(false);
    } catch {
      setItemFormError('Erro ao salvar item. Verifique os campos e tente novamente.');
    } finally {
      setSavingItem(false);
    }
  };

  const handleToggleItemAvailability = async (item: MenuItem) => {
    await saveMenuItem(item.id, {
      name: item.name,
      description: item.description,
      price: item.price,
      category: item.category,
      imageUrl: item.imageUrl,
      available: !item.available,
      featured: item.featured,
      prepTimeMinutes: item.prepTimeMinutes,
      sortOrder: item.sortOrder,
      options: item.options || [],
    });
  };

  const handleSaveStoreSettings = async (e: FormEvent) => {
    e.preventDefault();
    setConfigSavedNotice('');
    const digits = sanitizePhoneDigits(cfgWhatsapp);
    if (digits.length < 10 || digits.length > 15) {
      setConfigSavedNotice('Informe um WhatsApp válido com DDI e DDD (ex.: 5511999999999).');
      return;
    }
    const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!timeRegex.test(cfgOpenTime) || !timeRegex.test(cfgCloseTime)) {
      setConfigSavedNotice('Informe horários válidos de abertura e fechamento (HH:MM).');
      return;
    }
    if (cfgEstimatedPrepTime.trim().length < 2) {
      setConfigSavedNotice('Informe o tempo estimado de preparo (ex.: 20–30 min).');
      return;
    }
    if (cfgEstimatedTime.trim().length < 2) {
      setConfigSavedNotice('Informe o tempo médio de entrega (ex.: 30–40 min).');
      return;
    }
    setSavingConfig(true);
    try {
      await saveStoreConfig({
        storeName: cfgName.trim(),
        tagline: cfgTagline.trim(),
        whatsappNumber: digits,
        isOpen: cfgIsOpen,
        openingHours: cfgHours.trim(),
        openTime: cfgOpenTime,
        closeTime: cfgCloseTime,
        address: cfgAddress.trim(),
        deliveryFee: Math.max(0, Number(cfgDeliveryFee.replace(',', '.')) || 0),
        estimatedPrepTime: cfgEstimatedPrepTime.trim(),
        estimatedTime: cfgEstimatedTime.trim(),
      });
      setConfigSavedNotice('Configurações atualizadas e publicadas no cardápio.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAddAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setAdminAddMsg('');
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(newAdminUid.trim())) {
      setAdminAddMsg('UID inválido. Use apenas letras, números, hífen ou underline.');
      return;
    }
    if (!newAdminEmail.includes('@')) {
      setAdminAddMsg('Informe um e-mail Google válido.');
      return;
    }
    await addAdminUser(
      newAdminUid.trim(),
      newAdminEmail.trim(),
      newAdminName.trim() || 'Gerente'
    );
    setNewAdminUid('');
    setNewAdminEmail('');
    setNewAdminName('');
    setAdminAddMsg('Administrador adicionado com sucesso.');
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      if (orderStatusFilter !== 'todos' && order.status !== orderStatusFilter) return false;
      if (q) {
        return (
          order.orderNumber.toLowerCase().includes(q) ||
          order.customerName.toLowerCase().includes(q) ||
          order.customerPhone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, orderStatusFilter, orderSearch]);

  const filteredAdminMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (menuCategoryFilter !== 'todos' && item.category !== menuCategoryFilter) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [menuItems, menuCategoryFilter, menuSearch]);

  const kpiStats = useMemo(() => {
    const activeOrders = orders.filter((o) => o.status !== 'cancelado');
    const revenue = activeOrders.reduce((sum, o) => sum + o.total, 0);
    const waitingCount = orders.filter((o) => o.status === 'novo').length;
    const avgTicket = activeOrders.length > 0 ? revenue / activeOrders.length : 0;
    return {
      totalOrders: orders.length,
      revenue,
      waitingCount,
      avgTicket,
    };
  }, [orders]);

  if (!authReady || checkingAuth) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-zinc-600">
          Verificando acesso administrativo...
        </div>
      </div>
    );
  }

  if (!user || !isAuthorized) {
    return (
      <div className="min-h-screen bg-zinc-50 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl p-8 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-zinc-900 text-white flex items-center justify-center mb-5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-bold text-zinc-900 mb-2">
            Painel Administrativo do Lojista
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed mb-6">
            Entre com sua conta Google autorizada para gerenciar categorias, itens do cardápio, acompanhar novos pedidos em tempo real e configurar o WhatsApp da loja.
          </p>

          {user && !isAuthorized && (
            <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-2">
              <p className="font-semibold">
                Conta conectada ({user.email}) não possui permissão administrativa.
              </p>
              <p>
                Entre com a conta proprietária ({BOOTSTRAPPED_ADMIN_EMAIL}) ou solicite inclusão pelo UID: <span className="font-mono select-all">{user.uid}</span>.
              </p>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-2"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair e trocar de conta
              </button>
            </div>
          )}

          {loginError && (
            <div className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              {loginError}
            </div>
          )}

          {!user && (
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="w-full h-11 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold transition-colors mb-3"
            >
              Entrar com Google
            </button>
          )}

          <button
            type="button"
            onClick={onBackToStore}
            className="w-full h-10 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar ao Cardápio Online</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={`min-h-screen bg-zinc-50 text-zinc-900 flex flex-col lg:flex-row ${
          printingOrder ? 'print:hidden' : ''
        }`}
      >
      {/* Sidebar (240px desktop) */}
      <aside className="w-full lg:w-60 bg-white border-b lg:border-b-0 lg:border-r border-zinc-200 shrink-0 flex flex-col">
        <div className="h-16 px-5 border-b border-zinc-200 flex items-center justify-between gap-3">
          <span className="font-display text-lg font-extrabold text-zinc-900 truncate">
            {store.storeName}
          </span>
          <button
            type="button"
            onClick={onBackToStore}
            className="lg:hidden text-xs font-semibold text-zinc-700 hover:text-zinc-900 whitespace-nowrap"
          >
            Ver Cardápio
          </button>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('pedidos')}
            className={`h-10 px-3.5 rounded-lg text-sm font-semibold inline-flex items-center justify-between gap-2.5 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'pedidos'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <ShoppingBag className="w-4 h-4" />
              <span>Pedidos</span>
            </span>
            {kpiStats.waitingCount > 0 && (
              <span
                className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded ${
                  activeTab === 'pedidos'
                    ? 'bg-orange-500 text-white'
                    : 'bg-orange-100 text-orange-800'
                }`}
              >
                {kpiStats.waitingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('relatorios')}
            className={`h-10 px-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'relatorios'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Relatórios</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('cardapio')}
            className={`h-10 px-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'cardapio'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>Cardápio</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('config')}
            className={`h-10 px-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'config'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>WhatsApp &amp; Loja</span>
          </button>
        </nav>

        <div className="hidden lg:flex mt-auto p-4 border-t border-zinc-200 flex-col gap-3">
          <div className="text-xs">
            <p className="font-semibold text-zinc-900 truncate">{user.displayName || 'Lojista'}</p>
            <p className="text-zinc-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onBackToStore}
            className="h-9 px-3 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Ver Cardápio Online</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="h-9 px-3 rounded-lg text-xs font-medium text-zinc-500 hover:text-red-700 hover:bg-red-50 inline-flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-zinc-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="text-sm text-zinc-500 flex items-center gap-2 truncate">
            <span>Painel do Lojista</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-zinc-900">
              {activeTab === 'pedidos'
                ? 'Fila de Pedidos'
                : activeTab === 'relatorios'
                  ? 'Relatórios e Desempenho'
                  : activeTab === 'cardapio'
                    ? 'Categorias e Itens'
                    : 'Configurações & WhatsApp'}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              title={soundEnabled ? 'Desativar alerta sonoro' : 'Ativar alerta sonoro'}
              className="h-9 px-3 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">Alerta sonoro ativo</span>
                </>
              ) : (
                <>
                  <BellOff className="w-3.5 h-3.5 text-zinc-400" />
                  <span className="hidden sm:inline">Alerta mudo</span>
                </>
              )}
            </button>

            {activeTab === 'pedidos' && (
              <button
                type="button"
                onClick={() => downloadOrdersCsv(filteredOrders, store.storeName)}
                disabled={filteredOrders.length === 0}
                title={
                  filteredOrders.length === 0
                    ? 'Nenhum pedido para exportar'
                    : `Exportar ${filteredOrders.length} pedido(s) em CSV`
                }
                className="h-9 px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar CSV</span>
              </button>
            )}

            {activeTab === 'cardapio' && (
              <>
                <button
                  type="button"
                  onClick={openCreateCategoryModal}
                  className="h-9 px-3.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <FolderKanban className="w-3.5 h-3.5" />
                  <span>Nova Categoria</span>
                </button>
                <button
                  type="button"
                  onClick={openCreateItemModal}
                  className="h-9 px-3.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Novo Item</span>
                </button>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {newOrderToast && (
            <div className="rounded-xl bg-orange-50 border border-orange-200 px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-orange-900">
                <Bell className="w-4 h-4 text-orange-600 shrink-0" />
                <span>{newOrderToast}</span>
              </div>
              <button
                type="button"
                onClick={() => setNewOrderToast(null)}
                aria-label="Dispensar aviso"
                className="text-orange-700 hover:text-orange-950"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: PEDIDOS */}
          {activeTab === 'pedidos' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-zinc-200 rounded-xl p-4">
                  <p className="text-xs font-medium text-zinc-500">Pedidos Recebidos</p>
                  <p className="font-mono text-2xl font-bold text-zinc-900 tabular-nums mt-1">
                    {kpiStats.totalOrders}
                  </p>
                </div>
                <div className="bg-white border border-zinc-200 rounded-xl p-4">
                  <p className="text-xs font-medium text-zinc-500">Novos Aguardando</p>
                  <p className="font-mono text-2xl font-bold text-orange-700 tabular-nums mt-1">
                    {kpiStats.waitingCount}
                  </p>
                </div>
                <div className="bg-white border border-zinc-200 rounded-xl p-4">
                  <p className="text-xs font-medium text-zinc-500">Faturamento Válido</p>
                  <p className="font-mono text-2xl font-bold text-zinc-900 tabular-nums mt-1">
                    {formatBRL(kpiStats.revenue)}
                  </p>
                </div>
                <div className="bg-white border border-zinc-200 rounded-xl p-4">
                  <p className="text-xs font-medium text-zinc-500">Ticket Médio</p>
                  <p className="font-mono text-2xl font-bold text-zinc-900 tabular-nums mt-1">
                    {formatBRL(kpiStats.avgTicket)}
                  </p>
                </div>
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      { id: 'todos', label: 'Todos' },
                      { id: 'novo', label: 'Novos' },
                      { id: 'preparando', label: 'Em Preparo' },
                      { id: 'pronto', label: 'Prontos' },
                      { id: 'saiu', label: 'Saiu p/ Entrega' },
                      { id: 'concluido', label: 'Concluídos' },
                      { id: 'cancelado', label: 'Cancelados' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setOrderStatusFilter(st.id)}
                      className={`h-9 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        orderStatusFilter === st.id
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white border border-zinc-200 text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-64">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Buscar pedido ou cliente..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                  />
                </div>
              </div>

              {dataLoading ? (
                <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center text-sm text-zinc-500">
                  Carregando pedidos em tempo real...
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center">
                  <p className="text-base font-semibold text-zinc-900 mb-1">
                    Nenhum pedido encontrado neste filtro
                  </p>
                  <p className="text-sm text-zinc-500 max-w-md mx-auto">
                    Assim que um cliente finalizar um pedido no cardápio online, ele aparecerá aqui instantaneamente junto com o link para resposta no WhatsApp.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredOrders.map((order) => {
                    const meta = ORDER_STATUS_META[order.status];
                    return (
                      <div
                        key={order.id}
                        className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-zinc-100">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="font-mono text-base font-bold text-zinc-900 tabular-nums">
                                #{order.orderNumber}
                              </span>
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-semibold ${meta.bg} ${meta.text} ${meta.border}`}
                              >
                                {meta.label}
                              </span>
                              <span className="text-xs text-zinc-500 font-mono tabular-nums">
                                {formatTimestamp(order.createdAt)}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-zinc-900">
                              {order.customerName}{' '}
                              <span className="font-normal text-zinc-500 font-mono text-xs">
                                · {formatPhoneDisplay(order.customerPhone)}
                              </span>
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="font-mono text-lg font-bold text-zinc-900 tabular-nums">
                              {formatBRL(order.total)}
                            </p>
                            <p className="text-xs text-zinc-500 capitalize">
                              {order.deliveryType === 'delivery' ? 'Entrega' : 'Retirada'} ·{' '}
                              {order.paymentMethod}
                              {order.paymentMethod === 'dinheiro' && order.changeFor
                                ? ` (Troco p/ ${order.changeFor})`
                                : ''}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-sm">
                          <div className="lg:col-span-7 space-y-1.5">
                            {order.items.map((item, idx) => (
                              <div key={idx} className="flex items-start justify-between gap-3">
                                <div>
                                  <span className="font-mono text-xs font-semibold text-zinc-900 mr-2">
                                    {item.quantity}x
                                  </span>
                                  <span className="text-zinc-800 font-medium">{item.name}</span>
                                  {item.selectedOptions && item.selectedOptions.length > 0 && (
                                    <ul className="ml-6 mt-0.5 space-y-0.5 text-xs text-zinc-600">
                                      {item.selectedOptions.map((opt) => (
                                        <li key={opt.id}>
                                          + {opt.label}
                                          {opt.priceDelta > 0 ? ` (+${formatBRL(opt.priceDelta)})` : ''}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                  {item.notes && (
                                    <p className="text-xs text-zinc-500 ml-6">Obs: {item.notes}</p>
                                  )}
                                </div>
                                <span className="font-mono text-xs text-zinc-600 tabular-nums shrink-0">
                                  {formatBRL(item.price * item.quantity)}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="lg:col-span-5 bg-zinc-50 border border-zinc-200/80 rounded-lg p-3.5 text-xs text-zinc-600 space-y-1.5">
                            <p className="font-semibold text-zinc-900">
                              {order.deliveryType === 'delivery'
                                ? 'Endereço de entrega:'
                                : 'Retirada no balcão'}
                            </p>
                            {order.deliveryType === 'delivery' && (
                              <p className="break-words">{order.customerAddress}</p>
                            )}
                            {order.notes && (
                              <p className="pt-1 border-t border-zinc-200 text-zinc-700">
                                <span className="font-semibold">Obs. gerais:</span> {order.notes}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {order.status === 'novo' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateOrderStatus(order.id, 'preparando', true, {
                                    orderNumber: order.orderNumber,
                                    deliveryType: order.deliveryType,
                                  })
                                }
                                className="h-9 px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <ChefHat className="w-3.5 h-3.5" />
                                <span>Aceitar e Preparar</span>
                              </button>
                            )}
                            {order.status === 'preparando' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateOrderStatus(order.id, 'pronto', true, {
                                    orderNumber: order.orderNumber,
                                    deliveryType: order.deliveryType,
                                  })
                                }
                                className="h-9 px-3.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  {order.deliveryType === 'pickup'
                                    ? 'Pronto para Retirada'
                                    : 'Marcar como Pronto'}
                                </span>
                              </button>
                            )}
                            {(order.status === 'preparando' || order.status === 'pronto') &&
                              order.deliveryType === 'delivery' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateOrderStatus(order.id, 'saiu', true, {
                                      orderNumber: order.orderNumber,
                                      deliveryType: order.deliveryType,
                                    })
                                  }
                                  className="h-9 px-3.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                  <span>Saiu para Entrega</span>
                                </button>
                              )}
                            {(order.status === 'preparando' ||
                              order.status === 'pronto' ||
                              order.status === 'saiu') && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateOrderStatus(order.id, 'concluido', true, {
                                    orderNumber: order.orderNumber,
                                    deliveryType: order.deliveryType,
                                  })
                                }
                                className="h-9 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Concluir</span>
                              </button>
                            )}
                            {order.status !== 'cancelado' && order.status !== 'concluido' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateOrderStatus(order.id, 'cancelado', true, {
                                    orderNumber: order.orderNumber,
                                    deliveryType: order.deliveryType,
                                  })
                                }
                                className="h-9 px-3 rounded-lg border border-zinc-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-medium text-zinc-600 inline-flex items-center gap-1.5"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Cancelar</span>
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPrintingOrder(order)}
                              className="h-9 px-3.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Imprimir Tíquete</span>
                            </button>

                            <a
                              href={buildCustomerStatusWhatsAppUrl(order, store)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-9 px-3.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Avisar Cliente no WhatsApp</span>
                              <ExternalLink className="w-3 h-3 opacity-75" />
                            </a>

                            {confirmDeleteOrderId === order.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteOrder(order.id);
                                    setConfirmDeleteOrderId(null);
                                  }}
                                  className="h-9 px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteOrderId(null)}
                                  className="h-9 px-2.5 rounded-lg border border-zinc-200 text-xs text-zinc-600"
                                >
                                  Não
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOrderId(order.id)}
                                aria-label="Excluir registro do pedido"
                                className="h-9 w-9 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-200 flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: RELATÓRIOS (RECHARTS) */}
          {activeTab === 'relatorios' && (
            <AdminAnalyticsSection
              orders={orders}
              loading={dataLoading}
              onGoToOrders={() => setActiveTab('pedidos')}
            />
          )}

          {/* TAB 3: CARDÁPIO E CATEGORIAS */}
          {activeTab === 'cardapio' && (
            <div className="space-y-6">
              {/* Categories overview strip */}
              <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-zinc-900">
                      Categorias do Cardápio
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Defina a ordem e os grupos exibidos na vitrine do cliente.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openCreateCategoryModal}
                    className="h-8 px-3 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar Categoria</span>
                  </button>
                </div>

                {catDeleteNotice && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center justify-between gap-3">
                    <span>{catDeleteNotice}</span>
                    <button
                      type="button"
                      onClick={() => setCatDeleteNotice('')}
                      className="text-amber-700 hover:text-amber-950 font-semibold"
                    >
                      Fechar
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {categories.map((cat) => {
                    const count = menuItems.filter((it) => it.category === cat.id).length;
                    return (
                      <div
                        key={cat.id}
                        className="rounded-lg border border-zinc-200 p-3.5 flex items-start justify-between gap-3 bg-zinc-50/50"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-zinc-400 tabular-nums">
                              {String(cat.sortOrder).padStart(2, '0')}
                            </span>
                            <p className="text-sm font-semibold text-zinc-900 truncate">
                              {cat.name}
                            </p>
                          </div>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            {count} {count === 1 ? 'item' : 'itens'} ·{' '}
                            <span className={cat.active ? 'text-emerald-700' : 'text-zinc-400'}>
                              {cat.active ? 'Ativa' : 'Oculta'}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditCategoryModal(cat)}
                            aria-label={`Editar categoria ${cat.name}`}
                            className="h-7 w-7 rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-600 flex items-center justify-center"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          {confirmDeleteCatId === cat.id ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteCategory(cat)}
                              className="h-7 px-2 rounded-md bg-red-600 text-white text-xs font-semibold"
                            >
                              Excluir
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCatId(cat.id)}
                              aria-label={`Excluir categoria ${cat.name}`}
                              className="h-7 w-7 rounded-md border border-zinc-200 bg-white hover:border-red-200 hover:text-red-600 text-zinc-400 flex items-center justify-center"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setMenuCategoryFilter('todos')}
                    className={`h-9 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      menuCategoryFilter === 'todos'
                        ? 'bg-zinc-900 text-white'
                        : 'bg-white border border-zinc-200 text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    Todos
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setMenuCategoryFilter(cat.id)}
                      className={`h-9 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        menuCategoryFilter === cat.id
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white border border-zinc-200 text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-64">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Filtrar itens..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                        <th className="py-3 px-4">Item</th>
                        <th className="py-3 px-4">Categoria</th>
                        <th className="py-3 px-4 text-right">Preço</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 text-sm">
                      {filteredAdminMenu.map((item) => {
                        const catName = getCategoryName(item.category, categories);
                        return (
                          <tr key={item.id} className="hover:bg-zinc-50/70">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <ProductVisual
                                  imageUrl={item.imageUrl}
                                  name={item.name}
                                  category={item.category}
                                  categoryLabel={catName}
                                  className="w-14 h-11 rounded-lg shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-zinc-900 truncate max-w-xs">
                                    {item.name}
                                  </p>
                                  <p className="text-xs text-zinc-500 truncate max-w-xs">
                                    {item.prepTimeMinutes} min
                                    {item.options && item.options.length > 0
                                      ? ` · ${item.options.length} ${item.options.length === 1 ? 'opção' : 'opções'}`
                                      : ''}
                                    {item.featured ? ' · Destaque' : ''}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-xs text-zinc-600 whitespace-nowrap">
                              {catName}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold text-zinc-900 tabular-nums whitespace-nowrap">
                              {formatBRL(item.price)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => void handleToggleItemAvailability(item)}
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                                  item.available
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-zinc-100 text-zinc-600 border-zinc-200 hover:bg-zinc-200'
                                }`}
                              >
                                {item.available ? 'Disponível' : 'Pausado'}
                              </button>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditItemModal(item)}
                                  className="h-8 px-2.5 rounded-md border border-zinc-200 hover:bg-zinc-100 text-xs font-medium text-zinc-700 inline-flex items-center gap-1"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Editar</span>
                                </button>
                                {confirmDeleteItemId === item.id ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await deleteMenuItem(item.id);
                                        setConfirmDeleteItemId(null);
                                      }}
                                      className="h-8 px-2.5 rounded-md bg-red-600 text-white text-xs font-semibold"
                                    >
                                      Excluir
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteItemId(null)}
                                      className="h-8 px-2 rounded-md border border-zinc-200 text-xs text-zinc-600"
                                    >
                                      Cancelar
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteItemId(item.id)}
                                    aria-label={`Excluir ${item.name}`}
                                    className="h-8 w-8 rounded-md border border-zinc-200 hover:border-red-200 hover:text-red-600 text-zinc-500 flex items-center justify-center"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: CONFIGURAÇÕES & WHATSAPP */}
          {activeTab === 'config' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleSaveStoreSettings}
                className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-6 space-y-5"
              >
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-100">
                  <div>
                    <h2 className="font-display text-lg font-bold text-zinc-900">
                      Dados da Lanchonete &amp; WhatsApp
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Os novos pedidos dos clientes serão encaminhados para este número.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfgIsOpen}
                      onChange={(e) => setCfgIsOpen(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span className="text-xs font-semibold text-zinc-800">
                      {cfgIsOpen ? 'Loja Aberta' : 'Loja Fechada'}
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cfg-name">
                      Nome da Lanchonete
                    </label>
                    <input
                      id="cfg-name"
                      type="text"
                      required
                      maxLength={80}
                      value={cfgName}
                      onChange={(e) => setCfgName(e.target.value)}
                      className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cfg-wpp">
                      WhatsApp do Lojista (DDI + DDD + Número)
                    </label>
                    <input
                      id="cfg-wpp"
                      type="text"
                      required
                      maxLength={20}
                      value={cfgWhatsapp}
                      onChange={(e) => setCfgWhatsapp(e.target.value)}
                      placeholder="5511999999999"
                      className="w-full h-10 rounded-lg border border-zinc-200 px-3 font-mono text-sm focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cfg-tag">
                    Descrição / Slogan
                  </label>
                  <input
                    id="cfg-tag"
                    type="text"
                    required
                    maxLength={140}
                    value={cfgTagline}
                    onChange={(e) => setCfgTagline(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm focus:border-zinc-900 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cfg-addr">
                    Endereço completo (para retirada)
                  </label>
                  <input
                    id="cfg-addr"
                    type="text"
                    required
                    maxLength={180}
                    value={cfgAddress}
                    onChange={(e) => setCfgAddress(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm focus:border-zinc-900 focus:outline-hidden"
                  />
                </div>

                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-zinc-900">
                      Horário de Funcionamento
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        cfgIsOpen && isWithinOperatingHours(cfgOpenTime, cfgCloseTime)
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      }`}
                    >
                      {!cfgIsOpen
                        ? 'Fechado manualmente'
                        : isWithinOperatingHours(cfgOpenTime, cfgCloseTime)
                          ? 'Aberto no horário atual'
                          : 'Fechado no horário atual'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cfg-open-time">
                        Abertura
                      </label>
                      <input
                        id="cfg-open-time"
                        type="time"
                        required
                        value={cfgOpenTime}
                        onChange={(e) => setCfgOpenTime(e.target.value)}
                        className="w-full h-10 rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm focus:border-zinc-900 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cfg-close-time">
                        Fechamento
                      </label>
                      <input
                        id="cfg-close-time"
                        type="time"
                        required
                        value={cfgCloseTime}
                        onChange={(e) => setCfgCloseTime(e.target.value)}
                        className="w-full h-10 rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm focus:border-zinc-900 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cfg-hours">
                        Texto exibido na vitrine
                      </label>
                      <input
                        id="cfg-hours"
                        type="text"
                        required
                        maxLength={100}
                        value={cfgHours}
                        onChange={(e) => setCfgHours(e.target.value)}
                        placeholder="Ter a Dom · 18:00 às 23:30"
                        className="w-full h-10 rounded-lg border border-zinc-200 bg-white px-3 text-sm focus:border-zinc-900 focus:outline-hidden"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-zinc-500">
                    Fora do intervalo entre {cfgOpenTime} e {cfgCloseTime}, o botão de finalizar pedido é desabilitado automaticamente e o cardápio exibe aviso de &ldquo;Fechado&rdquo;.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cfg-fee">
                      Taxa de entrega (R$)
                    </label>
                    <input
                      id="cfg-fee"
                      type="text"
                      required
                      value={cfgDeliveryFee}
                      onChange={(e) => setCfgDeliveryFee(e.target.value)}
                      className="w-full h-10 rounded-lg border border-zinc-200 px-3 font-mono text-sm focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cfg-prep-time">
                      Tempo estimado de preparo
                    </label>
                    <input
                      id="cfg-prep-time"
                      type="text"
                      required
                      minLength={2}
                      maxLength={50}
                      value={cfgEstimatedPrepTime}
                      onChange={(e) => setCfgEstimatedPrepTime(e.target.value)}
                      placeholder="Ex.: 20–30 min"
                      className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cfg-eta">
                      Tempo médio de entrega
                    </label>
                    <input
                      id="cfg-eta"
                      type="text"
                      required
                      minLength={2}
                      maxLength={50}
                      value={cfgEstimatedTime}
                      onChange={(e) => setCfgEstimatedTime(e.target.value)}
                      placeholder="Ex.: 30–40 min"
                      className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                </div>

                {configSavedNotice && (
                  <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    {configSavedNotice}
                  </p>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <a
                    href={`https://wa.me/${sanitizePhoneDigits(cfgWhatsapp)}?text=${encodeURIComponent(
                      `Teste de recebimento de pedidos — ${cfgName}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-4 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold inline-flex items-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Testar Link do WhatsApp</span>
                  </a>

                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="h-10 px-5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold transition-colors"
                  >
                    {savingConfig ? 'Salvando...' : 'Salvar Configurações'}
                  </button>
                </div>
              </form>

              <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
                <div className="pb-4 border-b border-zinc-100">
                  <h2 className="font-display text-lg font-bold text-zinc-900">
                    Equipe Administradora
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Proprietário principal: {BOOTSTRAPPED_ADMIN_EMAIL}
                  </p>
                </div>

                <form onSubmit={handleAddAdmin} className="space-y-3">
                  <input
                    type="text"
                    placeholder="Firebase UID do colaborador"
                    value={newAdminUid}
                    onChange={(e) => setNewAdminUid(e.target.value)}
                    className="w-full h-9 rounded-lg border border-zinc-200 px-3 font-mono text-xs focus:border-zinc-900 focus:outline-hidden"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="email"
                      placeholder="E-mail Google"
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      className="w-full h-9 rounded-lg border border-zinc-200 px-3 text-xs focus:border-zinc-900 focus:outline-hidden"
                    />
                    <input
                      type="text"
                      placeholder="Nome"
                      value={newAdminName}
                      onChange={(e) => setNewAdminName(e.target.value)}
                      className="w-full h-9 rounded-lg border border-zinc-200 px-3 text-xs focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                  {adminAddMsg && (
                    <p className="text-xs text-zinc-700 font-medium">{adminAddMsg}</p>
                  )}
                  <button
                    type="submit"
                    className="w-full h-9 rounded-lg border border-zinc-900 text-zinc-900 hover:bg-zinc-900 hover:text-white text-xs font-semibold transition-colors"
                  >
                    Adicionar Administrador
                  </button>
                </form>

                <ul className="divide-y divide-zinc-100 text-xs">
                  {admins.map((adm) => (
                    <li key={adm.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-900 truncate">{adm.name}</p>
                        <p className="text-zinc-500 truncate">{adm.email}</p>
                      </div>
                      {adm.id !== user.uid && (
                        <button
                          type="button"
                          onClick={() => void removeAdminUser(adm.id)}
                          className="text-red-600 hover:underline font-medium shrink-0"
                        >
                          Remover
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Category Create / Edit Modal */}
      {isCategoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsCategoryModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-zinc-200 p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-100 mb-5">
              <h2 className="font-display text-lg font-bold text-zinc-900">
                {editingCategory ? 'Editar Categoria' : 'Nova Categoria'}
              </h2>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="h-9 w-9 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-600 hover:text-zinc-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cat-name">
                  Nome da categoria
                </label>
                <input
                  id="cat-name"
                  type="text"
                  required
                  maxLength={50}
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Ex.: Lanches, Porções, Bebidas..."
                  className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm focus:border-zinc-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cat-desc">
                  Subtítulo (opcional)
                </label>
                <input
                  id="cat-desc"
                  type="text"
                  maxLength={160}
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Breve descrição exibida no cardápio"
                  className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm focus:border-zinc-900 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="cat-order">
                    Ordem de exibição
                  </label>
                  <input
                    id="cat-order"
                    type="number"
                    min={0}
                    max={1000}
                    value={catSortOrder}
                    onChange={(e) => setCatSortOrder(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-200 px-3 font-mono text-sm focus:border-zinc-900 focus:outline-hidden"
                  />
                </div>
                <label className="inline-flex items-center gap-2 h-10 text-xs font-semibold text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={catActive}
                    onChange={(e) => setCatActive(e.target.checked)}
                    className="w-4 h-4 accent-zinc-900"
                  />
                  <span>Ativa no cardápio</span>
                </label>
              </div>

              {catFormError && (
                <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {catFormError}
                </p>
              )}

              <div className="pt-3 border-t border-zinc-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCategory}
                  className="h-10 px-5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold"
                >
                  {savingCategory ? 'Salvando...' : 'Salvar Categoria'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Menu Item Create / Edit Modal */}
      {isItemModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsItemModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-zinc-200 p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-100 mb-5">
              <h2 className="font-display text-lg font-bold text-zinc-900">
                {editingItem ? 'Editar Item do Cardápio' : 'Novo Item do Cardápio'}
              </h2>
              <button
                type="button"
                onClick={() => setIsItemModalOpen(false)}
                className="h-9 w-9 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-600 hover:text-zinc-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMenuItem} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="mi-name">
                  Nome do produto
                </label>
                <input
                  id="mi-name"
                  type="text"
                  required
                  maxLength={80}
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm focus:border-zinc-900 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="mi-cat">
                    Categoria
                  </label>
                  <select
                    id="mi-cat"
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm bg-white focus:border-zinc-900 focus:outline-hidden"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="mi-price">
                    Preço (R$)
                  </label>
                  <input
                    id="mi-price"
                    type="text"
                    required
                    value={itemPrice}
                    onChange={(e) => setItemPrice(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-200 px-3 font-mono text-sm focus:border-zinc-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="mi-desc">
                  Descrição e ingredientes
                </label>
                <textarea
                  id="mi-desc"
                  rows={3}
                  required
                  maxLength={280}
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 p-3 text-sm focus:border-zinc-900 focus:outline-hidden"
                />
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-zinc-700" htmlFor="mi-img-upload">
                    Foto real do produto
                  </label>
                  {imageUploadMeta && (
                    <span className="text-xs font-mono text-emerald-700 tabular-nums">
                      {imageUploadMeta}
                    </span>
                  )}
                </div>

                <input
                  ref={imageFileInputRef}
                  id="mi-img-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                  onChange={(e) => void handleImageFileSelection(e.target.files?.[0])}
                  className="sr-only"
                />

                <div className="flex flex-col sm:flex-row gap-3 items-stretch">
                  <ProductVisual
                    imageUrl={itemImageUrl}
                    name={itemName.trim() || 'Prévia do item'}
                    category={itemCategory}
                    categoryLabel={getCategoryName(itemCategory, categories)}
                    className="w-full sm:w-44 aspect-[4/3] rounded-xl border border-zinc-200 shrink-0"
                  />

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragOverImage(true);
                    }}
                    onDragLeave={() => setIsDragOverImage(false)}
                    onDrop={handleImageDrop}
                    className={`flex-1 rounded-xl border border-dashed p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                      isDragOverImage
                        ? 'border-orange-500 bg-orange-50/70'
                        : 'border-zinc-300 bg-zinc-50/70'
                    }`}
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-zinc-800 flex items-center gap-1.5">
                        <ImagePlus className="w-4 h-4 text-orange-600 shrink-0" />
                        <span>
                          {imageUploading
                            ? 'Otimizando imagem...'
                            : 'Envie uma foto real ou arraste aqui'}
                        </span>
                      </p>
                      <p className="text-xs text-zinc-500">
                        JPG, PNG ou WebP. Redimensionada automaticamente para carregamento rápido no cardápio.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={imageUploading}
                        onClick={() => imageFileInputRef.current?.click()}
                        className="h-8 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{imageUploading ? 'Processando...' : 'Escolher Foto'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowCustomImageUrlInput((v) => !v)}
                        className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                          showCustomImageUrlInput
                            ? 'border-zinc-900 bg-zinc-900 text-white'
                            : 'border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700'
                        }`}
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>URL</span>
                      </button>

                      {itemImageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setItemImageUrl('');
                            setImageUploadMeta('');
                            setImageUploadError('');
                          }}
                          className="h-8 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-zinc-600 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                        >
                          Remover Foto
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {imageUploadError && (
                  <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {imageUploadError}
                  </p>
                )}

                {showCustomImageUrlInput && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="mi-img-url">
                      URL da imagem (opcional)
                    </label>
                    <input
                      id="mi-img-url"
                      type="text"
                      value={itemImageUrl.startsWith('data:image/') ? '' : itemImageUrl}
                      onChange={(e) => {
                        setItemImageUrl(e.target.value);
                        setImageUploadMeta('');
                        setImageUploadError('');
                      }}
                      placeholder="https://... ou /src/assets/images/..."
                      className="w-full h-9 rounded-lg border border-zinc-200 px-3 text-xs font-mono focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-zinc-500">
                    Ou selecione uma foto pronta da casa:
                  </p>
                  <div className="grid grid-cols-5 gap-2">
                    {GALLERY_IMAGES.map((g) => {
                      const isSelected = itemImageUrl === g.path;
                      return (
                        <button
                          key={g.path}
                          type="button"
                          title={g.label}
                          onClick={() => {
                            setItemImageUrl(g.path);
                            setImageUploadMeta('');
                            setImageUploadError('');
                            setShowCustomImageUrlInput(false);
                          }}
                          className={`group relative aspect-[4/3] rounded-lg overflow-hidden border transition-all ${
                            isSelected
                              ? 'border-orange-600 ring-2 ring-orange-600/30'
                              : 'border-zinc-200 hover:border-zinc-400'
                          }`}
                        >
                          <img
                            src={g.path}
                            alt={g.label}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="mi-prep">
                    Preparo (min)
                  </label>
                  <div className="relative">
                    <Clock className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="mi-prep"
                      type="number"
                      min={1}
                      max={180}
                      value={itemPrepTime}
                      onChange={(e) => setItemPrepTime(e.target.value)}
                      className="w-full h-10 rounded-lg border border-zinc-200 pl-8 pr-3 font-mono text-sm focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1" htmlFor="mi-order">
                    Ordem de exibição
                  </label>
                  <input
                    id="mi-order"
                    type="number"
                    min={0}
                    max={1000}
                    value={itemSortOrder}
                    onChange={(e) => setItemSortOrder(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-200 px-3 font-mono text-sm focus:border-zinc-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-100 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-800">
                    Opções e modificações (adicionais / remoções)
                  </span>
                  <span className="text-xs font-mono text-zinc-500 tabular-nums">
                    {itemOptions.length}/20
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: 'Queijo cheddar extra', priceDelta: 5 },
                    { label: 'Bacon crocante extra', priceDelta: 6 },
                    { label: 'Remover alface', priceDelta: 0 },
                    { label: 'Remover cebola', priceDelta: 0 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleAddOptionToItem(preset.label, preset.priceDelta)}
                      className="px-2.5 py-1 rounded-md border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs text-zinc-700"
                    >
                      + {preset.label}
                      {preset.priceDelta > 0 ? ` (${formatBRL(preset.priceDelta)})` : ''}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={60}
                    value={newOptLabel}
                    onChange={(e) => setNewOptLabel(e.target.value)}
                    placeholder="Ex.: Hambúrguer extra ou Sem picles"
                    className="flex-1 h-9 rounded-lg border border-zinc-200 px-3 text-xs focus:border-zinc-900 focus:outline-hidden"
                  />
                  <input
                    type="text"
                    value={newOptPrice}
                    onChange={(e) => setNewOptPrice(e.target.value)}
                    placeholder="0.00"
                    aria-label="Valor adicional em reais"
                    className="w-20 h-9 rounded-lg border border-zinc-200 px-2.5 font-mono text-xs focus:border-zinc-900 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = Number(newOptPrice.replace(',', '.')) || 0;
                      handleAddOptionToItem(newOptLabel, parsed);
                      setNewOptLabel('');
                      setNewOptPrice('0');
                    }}
                    className="h-9 px-3 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 shrink-0"
                  >
                    Incluir
                  </button>
                </div>

                {itemOptions.length > 0 && (
                  <ul className="divide-y divide-zinc-200 border border-zinc-200 rounded-lg bg-zinc-50/50">
                    {itemOptions.map((opt) => (
                      <li
                        key={opt.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-medium text-zinc-800 truncate">{opt.label}</span>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="font-mono text-zinc-600 tabular-nums">
                            {opt.priceDelta > 0 ? `+ ${formatBRL(opt.priceDelta)}` : 'Grátis'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setItemOptions((prev) => prev.filter((o) => o.id !== opt.id))
                            }
                            aria-label={`Remover opção ${opt.label}`}
                            className="text-zinc-400 hover:text-red-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={itemAvailable}
                    onChange={(e) => setItemAvailable(e.target.checked)}
                    className="w-4 h-4 accent-zinc-900"
                  />
                  <span>Disponível no cardápio</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={itemFeatured}
                    onChange={(e) => setItemFeatured(e.target.checked)}
                    className="w-4 h-4 accent-orange-600"
                  />
                  <span>Marcar como Favorito</span>
                </label>
              </div>

              {itemFormError && (
                <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {itemFormError}
                </p>
              )}

              <div className="pt-3 border-t border-zinc-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsItemModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="h-10 px-5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold"
                >
                  {savingItem ? 'Salvando...' : editingItem ? 'Salvar Alterações' : 'Criar Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>

      {printingOrder && (
        <KitchenTicketModal
          order={printingOrder}
          store={store}
          onClose={() => setPrintingOrder(null)}
        />
      )}
    </>
  );
}
