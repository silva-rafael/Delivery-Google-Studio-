import type { Order, OrderHistoryEntry } from '../types';

export const ORDER_HISTORY_STORAGE_KEY = 'brasa_pao_order_history_v1';
const MAX_HISTORY_ENTRIES = 25;

export function loadOrderHistory(): OrderHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(ORDER_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is OrderHistoryEntry => {
        if (typeof entry !== 'object' || entry === null) return false;
        const candidate = entry as OrderHistoryEntry;
        return (
          typeof candidate.id === 'string' &&
          typeof candidate.orderNumber === 'string' &&
          typeof candidate.createdAtIso === 'string' &&
          (candidate.deliveryType === 'delivery' || candidate.deliveryType === 'pickup') &&
          (candidate.paymentMethod === 'pix' ||
            candidate.paymentMethod === 'cartao' ||
            candidate.paymentMethod === 'dinheiro') &&
          Array.isArray(candidate.items) &&
          typeof candidate.total === 'number'
        );
      })
      .slice(0, MAX_HISTORY_ENTRIES);
  } catch {
    return [];
  }
}

export function saveOrderHistory(entries: OrderHistoryEntry[]): void {
  try {
    window.localStorage.setItem(
      ORDER_HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_HISTORY_ENTRIES))
    );
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function createHistoryEntryFromOrder(
  order: Order,
  storeName: string
): OrderHistoryEntry {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    createdAtIso: new Date().toISOString(),
    deliveryType: order.deliveryType,
    paymentMethod: order.paymentMethod,
    items: order.items,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    storeName,
  };
}
