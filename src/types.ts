export interface MenuCategory {
  id: string;
  name: string;
  description: string;
  sortOrder: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface MenuItemOption {
  id: string;
  label: string;
  priceDelta: number;
}

export type OrderStatus = 'novo' | 'preparando' | 'pronto' | 'saiu' | 'concluido' | 'cancelado';

export type DeliveryType = 'delivery' | 'pickup';

export type PaymentMethod = 'pix' | 'cartao' | 'dinheiro';

export interface StoreConfig {
  storeName: string;
  tagline: string;
  whatsappNumber: string;
  isOpen: boolean;
  openingHours: string;
  openTime?: string;
  closeTime?: string;
  address: string;
  deliveryFee: number;
  estimatedPrepTime?: string;
  estimatedTime: string;
  updatedAt?: unknown;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string;
  available: boolean;
  featured: boolean;
  prepTimeMinutes: number;
  sortOrder: number;
  options?: MenuItemOption[];
  updatedAt?: unknown;
}

export interface CartItem {
  item: MenuItem;
  quantity: number;
  notes: string;
  selectedOptions: MenuItemOption[];
}

export interface OrderLineItem {
  itemId: string;
  name: string;
  price: number;
  quantity: number;
  notes?: string;
  selectedOptions?: MenuItemOption[];
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryType: DeliveryType;
  customerAddress: string;
  paymentMethod: PaymentMethod;
  changeFor: string;
  notes: string;
  items: OrderLineItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  whatsappSent: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TrackedOrder {
  id: string;
  orderNumber: string;
  deliveryType: DeliveryType;
  status: OrderStatus;
  createdAtMs: number;
  updatedAt?: unknown;
}

export interface OrderHistoryEntry {
  id: string;
  orderNumber: string;
  createdAtIso: string;
  deliveryType: DeliveryType;
  paymentMethod: PaymentMethod;
  items: OrderLineItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  storeName: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'admin';
  createdAt?: unknown;
}
