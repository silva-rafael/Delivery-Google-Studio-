import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_MENU_CATEGORIES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_STORE_CONFIG,
  HERO_IMAGE_PATH,
} from '../data/seedMenu';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdminUser,
  MenuCategory,
  MenuItem,
  MenuItemOption,
  Order,
  OrderStatus,
  StoreConfig,
  TrackedOrder,
} from '../types';

function normalizeOptions(raw: unknown): MenuItemOption[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 20)
    .filter((entry): entry is MenuItemOption => {
      return (
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as MenuItemOption).id === 'string' &&
        typeof (entry as MenuItemOption).label === 'string' &&
        typeof (entry as MenuItemOption).priceDelta === 'number'
      );
    })
    .map((opt) => ({
      id: opt.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'opt',
      label: opt.label.trim().slice(0, 60),
      priceDelta: Math.max(0, Math.min(500, Number(opt.priceDelta.toFixed(2)))),
    }))
    .filter((opt) => opt.label.length >= 2);
}

export function subscribeStoreConfig(
  onData: (config: StoreConfig | null) => void
): Unsubscribe {
  const path = 'storeConfig/main';
  return onSnapshot(
    doc(db, 'storeConfig', 'main'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as StoreConfig);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribePublicCategories(
  onData: (categories: MenuCategory[] | null) => void
): Unsubscribe {
  const path = 'menuCategories';
  const q = query(collection(db, path), where('active', '==', true));
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onData(null);
        return;
      }
      const list = snapshot.docs
        .map((d) => ({ ...(d.data() as Omit<MenuCategory, 'id'>), id: d.id }))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAllCategories(
  onData: (categories: MenuCategory[]) => void
): Unsubscribe {
  const path = 'menuCategories';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({ ...(d.data() as Omit<MenuCategory, 'id'>), id: d.id }))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribePublicMenu(
  onData: (items: MenuItem[] | null) => void
): Unsubscribe {
  const path = 'menuItems';
  const q = query(collection(db, path), where('available', '==', true));
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onData(null);
        return;
      }
      const items = snapshot.docs
        .map((d) => {
          const raw = d.data() as Omit<MenuItem, 'id'>;
          return {
            ...raw,
            id: d.id,
            options: normalizeOptions(raw.options),
          };
        })
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAllMenu(onData: (items: MenuItem[]) => void): Unsubscribe {
  const path = 'menuItems';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => {
          const raw = d.data() as Omit<MenuItem, 'id'>;
          return {
            ...raw,
            id: d.id,
            options: normalizeOptions(raw.options),
          };
        })
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeOrders(onData: (orders: Order[]) => void): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const orders = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<Order, 'id'>),
        id: d.id,
      }));
      onData(orders);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAdmins(onData: (admins: AdminUser[]) => void): Unsubscribe {
  const path = 'admins';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<AdminUser, 'id'>),
        id: d.id,
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export interface CreateOrderInput {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryType: Order['deliveryType'];
  customerAddress: string;
  paymentMethod: Order['paymentMethod'];
  changeFor: string;
  notes: string;
  items: Order['items'];
  subtotal: number;
  deliveryFee: number;
  total: number;
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `orders/${orderId}`;
  const sanitizedItems = input.items.slice(0, 30).map((item) => {
    const clean: Order['items'][number] = {
      itemId: item.itemId.slice(0, 128),
      name: item.name.trim().slice(0, 80),
      price: Number(item.price.toFixed(2)),
      quantity: Math.max(1, Math.min(50, Math.round(item.quantity))),
    };
    if (item.notes && item.notes.trim()) {
      clean.notes = item.notes.trim().slice(0, 160);
    }
    const cleanOpts = normalizeOptions(item.selectedOptions);
    if (cleanOpts.length > 0) {
      clean.selectedOptions = cleanOpts;
    }
    return clean;
  });

  const payload = {
    orderNumber: input.orderNumber.trim().slice(0, 20),
    customerName: input.customerName.trim().slice(0, 80),
    customerPhone: input.customerPhone.trim().slice(0, 20),
    deliveryType: input.deliveryType,
    customerAddress: input.customerAddress.trim().slice(0, 240),
    paymentMethod: input.paymentMethod,
    changeFor: input.changeFor.trim().slice(0, 30),
    notes: input.notes.trim().slice(0, 300),
    items: sanitizedItems,
    subtotal: Number(input.subtotal.toFixed(2)),
    deliveryFee: Number(input.deliveryFee.toFixed(2)),
    total: Number(input.total.toFixed(2)),
    status: 'novo' as const,
    whatsappSent: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', orderId), payload);
    batch.set(doc(db, 'orderTracking', orderId), {
      orderNumber: payload.orderNumber,
      status: 'novo',
      deliveryType: payload.deliveryType,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      ...payload,
      id: orderId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  whatsappSent = true,
  trackingMeta?: { orderNumber: string; deliveryType: Order['deliveryType'] }
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    const trackingRef = doc(db, 'orderTracking', orderId);
    const trackingSnap = await getDoc(trackingRef);
    const batch = writeBatch(db);

    batch.update(doc(db, 'orders', orderId), {
      status,
      whatsappSent,
      updatedAt: serverTimestamp(),
    });

    if (trackingSnap.exists()) {
      batch.update(trackingRef, {
        status,
        updatedAt: serverTimestamp(),
      });
    } else if (trackingMeta) {
      batch.set(trackingRef, {
        orderNumber: trackingMeta.orderNumber.trim().slice(0, 20),
        status,
        deliveryType: trackingMeta.deliveryType,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'orders', orderId));
    batch.delete(doc(db, 'orderTracking', orderId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeOrderTracking(
  orderId: string,
  onData: (tracking: Omit<TrackedOrder, 'id' | 'createdAtMs'> | null) => void
): Unsubscribe {
  const path = `orderTracking/${orderId}`;
  return onSnapshot(
    doc(db, 'orderTracking', orderId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as {
        orderNumber: string;
        status: OrderStatus;
        deliveryType: Order['deliveryType'];
        updatedAt?: unknown;
      };
      onData({
        orderNumber: data.orderNumber,
        status: data.status,
        deliveryType: data.deliveryType,
        updatedAt: data.updatedAt,
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

function slugifyCategoryId(name: string): string {
  const ascii = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const base = ascii.length >= 2 ? ascii : 'cat';
  return `${base}_${Math.random().toString(36).slice(2, 6)}`;
}

export type SaveMenuCategoryInput = Omit<MenuCategory, 'id' | 'updatedAt'>;

export async function saveMenuCategory(
  categoryId: string | null,
  input: SaveMenuCategoryInput
): Promise<string> {
  const id =
    categoryId && /^[a-zA-Z0-9_-]{2,64}$/.test(categoryId)
      ? categoryId
      : slugifyCategoryId(input.name);
  const path = `menuCategories/${id}`;
  const payload = {
    name: input.name.trim().slice(0, 50),
    description: input.description.trim().slice(0, 160),
    sortOrder: Math.max(0, Math.min(1000, Math.round(input.sortOrder))),
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'menuCategories', id), payload, { merge: false });
    return id;
  } catch (error) {
    handleFirestoreError(error, categoryId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMenuCategory(categoryId: string): Promise<void> {
  const path = `menuCategories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'menuCategories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type SaveMenuItemInput = Omit<MenuItem, 'id' | 'updatedAt'>;

export async function saveMenuItem(
  itemId: string | null,
  input: SaveMenuItemInput
): Promise<void> {
  const id =
    itemId && /^[a-zA-Z0-9_-]+$/.test(itemId)
      ? itemId
      : `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `menuItems/${id}`;
  const cleanCategory = input.category.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const payload = {
    name: input.name.trim().slice(0, 80),
    description: input.description.trim().slice(0, 280),
    price: Number(input.price.toFixed(2)),
    category: cleanCategory,
    imageUrl: input.imageUrl.trim().slice(0, 200000),
    available: Boolean(input.available),
    featured: Boolean(input.featured),
    prepTimeMinutes: Math.max(1, Math.min(180, Math.round(input.prepTimeMinutes))),
    sortOrder: Math.max(0, Math.min(1000, Math.round(input.sortOrder))),
    options: normalizeOptions(input.options),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'menuItems', id), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, itemId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMenuItem(itemId: string): Promise<void> {
  const path = `menuItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'menuItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStoreConfig(config: StoreConfig): Promise<void> {
  const path = 'storeConfig/main';
  const digits = config.whatsappNumber.replace(/\D/g, '').slice(0, 15);
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  const openTime =
    config.openTime && timePattern.test(config.openTime.trim())
      ? config.openTime.trim()
      : DEFAULT_STORE_CONFIG.openTime || '18:00';
  const closeTime =
    config.closeTime && timePattern.test(config.closeTime.trim())
      ? config.closeTime.trim()
      : DEFAULT_STORE_CONFIG.closeTime || '23:30';

  const rawPrepTime = config.estimatedPrepTime?.trim() || '';
  const estimatedPrepTime = (
    rawPrepTime.length >= 2 ? rawPrepTime : DEFAULT_STORE_CONFIG.estimatedPrepTime || '20–30 min'
  ).slice(0, 50);

  const payload = {
    storeName: config.storeName.trim().slice(0, 80),
    tagline: config.tagline.trim().slice(0, 140),
    whatsappNumber: digits,
    isOpen: Boolean(config.isOpen),
    openingHours: config.openingHours.trim().slice(0, 100),
    openTime,
    closeTime,
    address: config.address.trim().slice(0, 180),
    deliveryFee: Math.max(0, Math.min(200, Number(config.deliveryFee.toFixed(2)))),
    estimatedPrepTime,
    estimatedTime: config.estimatedTime.trim().slice(0, 50),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'storeConfig', 'main'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedInitialDataIfEmpty(): Promise<void> {
  try {
    const configSnap = await getDoc(doc(db, 'storeConfig', 'main'));
    if (!configSnap.exists()) {
      await setDoc(doc(db, 'storeConfig', 'main'), {
        ...DEFAULT_STORE_CONFIG,
        updatedAt: serverTimestamp(),
      });
    }

    const catSnap = await getDocs(collection(db, 'menuCategories'));
    if (catSnap.empty) {
      const catBatch = writeBatch(db);
      for (const cat of DEFAULT_MENU_CATEGORIES) {
        const { id, ...rest } = cat;
        catBatch.set(doc(db, 'menuCategories', id), {
          ...rest,
          updatedAt: serverTimestamp(),
        });
      }
      await catBatch.commit();
    }

    const menuSnap = await getDocs(collection(db, 'menuItems'));
    if (menuSnap.empty) {
      const batch = writeBatch(db);
      for (const item of DEFAULT_MENU_ITEMS) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'menuItems', id), {
          ...rest,
          options: normalizeOptions(rest.options),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } else {
      const migrationKey = 'brasa_pao_seed_photos_v2';
      let alreadyMigrated = false;
      try {
        alreadyMigrated = window.localStorage.getItem(migrationKey) === '1';
      } catch {
        alreadyMigrated = false;
      }

      if (!alreadyMigrated) {
        const defaultById = new Map(DEFAULT_MENU_ITEMS.map((item) => [item.id, item]));
        const updateBatch = writeBatch(db);
        let hasUpdates = false;

        for (const docSnap of menuSnap.docs) {
          const def = defaultById.get(docSnap.id);
          if (!def || !def.imageUrl) continue;
          const currentImg = (docSnap.data() as Partial<MenuItem>).imageUrl ?? '';
          const shouldUpgrade =
            currentImg === '' ||
            (docSnap.id === 'burger-cebola-caramelizada' && currentImg === HERO_IMAGE_PATH);

          if (shouldUpgrade) {
            updateBatch.update(doc(db, 'menuItems', docSnap.id), {
              imageUrl: def.imageUrl,
              updatedAt: serverTimestamp(),
            });
            hasUpdates = true;
          }
        }

        if (hasUpdates) {
          await updateBatch.commit();
        }
        try {
          window.localStorage.setItem(migrationKey, '1');
        } catch {
          // Ignore storage errors
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'storeConfig/main');
  }
}

export async function addAdminUser(uid: string, email: string, name: string): Promise<void> {
  const cleanUid = uid.trim();
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      email: email.trim().slice(0, 120),
      name: name.trim().slice(0, 80),
      role: 'admin',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminUser(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
