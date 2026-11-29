import type { DeliveryType, OrderStatus, TrackedOrder } from '../types';

export const TRACKED_ORDERS_STORAGE_KEY = 'brasa_pao_tracked_orders_v1';
const NOTIFIED_PREFIX = 'brasa_pao_notified_';
const MAX_TRACKED_AGE_MS = 24 * 60 * 60 * 1000;

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  if (window.Notification.permission === 'granted') return 'granted';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

export function loadTrackedOrders(): TrackedOrder[] {
  try {
    const raw = window.localStorage.getItem(TRACKED_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed
      .filter((entry): entry is TrackedOrder => {
        if (typeof entry !== 'object' || entry === null) return false;
        const candidate = entry as TrackedOrder;
        return (
          typeof candidate.id === 'string' &&
          /^[a-zA-Z0-9_-]{1,128}$/.test(candidate.id) &&
          typeof candidate.orderNumber === 'string' &&
          (candidate.deliveryType === 'delivery' || candidate.deliveryType === 'pickup') &&
          typeof candidate.status === 'string' &&
          typeof candidate.createdAtMs === 'number' &&
          now - candidate.createdAtMs < MAX_TRACKED_AGE_MS
        );
      })
      .slice(0, 5);
  } catch {
    return [];
  }
}

export function saveTrackedOrders(orders: TrackedOrder[]): void {
  try {
    window.localStorage.setItem(TRACKED_ORDERS_STORAGE_KEY, JSON.stringify(orders.slice(0, 5)));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function buildOrderAlertContent(
  orderNumber: string,
  status: OrderStatus,
  deliveryType: DeliveryType,
  storeName: string
): { title: string; body: string } | null {
  if (status === 'pronto') {
    return {
      title: `Pedido #${orderNumber} está pronto!`,
      body:
        deliveryType === 'pickup'
          ? `Seu pedido na ${storeName} já está pronto para retirada no balcão.`
          : `Seu pedido na ${storeName} ficou pronto na cozinha e logo sairá para entrega.`,
    };
  }
  if (status === 'saiu') {
    return {
      title: `Pedido #${orderNumber} saiu para entrega!`,
      body: `O entregador da ${storeName} já está a caminho do seu endereço.`,
    };
  }
  return null;
}

export function triggerOrderBrowserNotification(
  order: TrackedOrder,
  storeName: string
): { title: string; body: string } | null {
  if (order.status !== 'pronto' && order.status !== 'saiu') {
    return null;
  }

  const content = buildOrderAlertContent(
    order.orderNumber,
    order.status,
    order.deliveryType,
    storeName
  );
  if (!content) return null;

  const dedupeKey = `${NOTIFIED_PREFIX}${order.id}_${order.status}`;
  try {
    if (window.sessionStorage.getItem(dedupeKey) === '1') {
      return null;
    }
    window.sessionStorage.setItem(dedupeKey, '1');
  } catch {
    // Proceed even if sessionStorage is unavailable
  }

  if (isBrowserNotificationSupported() && window.Notification.permission === 'granted') {
    try {
      const notification = new window.Notification(content.title, {
        body: content.body,
        tag: `order-${order.id}-${order.status}`,
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    } catch {
      // Some restricted embedded webviews block Notification constructor even when granted
    }
  }

  return content;
}
