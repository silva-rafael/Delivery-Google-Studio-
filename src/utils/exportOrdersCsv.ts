import type { Order, OrderStatus, PaymentMethod } from '../types';
import { formatPhoneDisplay } from './whatsapp';

const STATUS_LABELS: Record<OrderStatus, string> = {
  novo: 'Novo Pedido',
  preparando: 'Em Preparo',
  pronto: 'Pronto',
  saiu: 'Saiu p/ Entrega',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
};

function resolveOrderDate(ts: unknown): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? null : ts;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    const d = (ts as { toDate: () => Date }).toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'seconds' in ts &&
    typeof (ts as { seconds: unknown }).seconds === 'number'
  ) {
    const d = new Date((ts as { seconds: number }).seconds * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatDateTimeForCsv(ts: unknown): string {
  const date = resolveOrderDate(ts);
  if (!date) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function escapeCsvCell(value: unknown, guardFormula = true): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (guardFormula && str.length > 0 && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  if (/[",\n\r;]/.test(escaped)) {
    return `"${escaped}"`;
  }
  return escaped;
}

function formatOrderItemsSummary(order: Order): string {
  return order.items
    .map((item) => {
      const opts =
        item.selectedOptions && item.selectedOptions.length > 0
          ? ` (${item.selectedOptions.map((o) => `+${o.label}`).join(', ')})`
          : '';
      const notes = item.notes && item.notes.trim() ? ` [Obs: ${item.notes.trim()}]` : '';
      return `${item.quantity}x ${item.name}${opts}${notes}`;
    })
    .join(' | ');
}

export function buildOrdersCsv(orders: Order[]): string {
  const headers = [
    'Pedido',
    'Data e Hora',
    'Status',
    'Cliente',
    'Telefone',
    'Recebimento',
    'Endereço',
    'Pagamento',
    'Troco Para',
    'Itens',
    'Qtd Total de Itens',
    'Subtotal (R$)',
    'Taxa de Entrega (R$)',
    'Total (R$)',
    'Observações Gerais',
    'WhatsApp Enviado',
  ];

  const rows = orders.map((order) => {
    const totalItemQty = order.items.reduce((sum, item) => sum + item.quantity, 0);
    const cells = [
      escapeCsvCell(`#${order.orderNumber}`),
      escapeCsvCell(formatDateTimeForCsv(order.createdAt)),
      escapeCsvCell(STATUS_LABELS[order.status] || order.status),
      escapeCsvCell(order.customerName),
      escapeCsvCell(formatPhoneDisplay(order.customerPhone)),
      escapeCsvCell(order.deliveryType === 'delivery' ? 'Entrega' : 'Retirada'),
      escapeCsvCell(order.deliveryType === 'delivery' ? order.customerAddress : 'Retirada no balcão'),
      escapeCsvCell(PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod),
      escapeCsvCell(order.paymentMethod === 'dinheiro' ? order.changeFor : ''),
      escapeCsvCell(formatOrderItemsSummary(order)),
      escapeCsvCell(totalItemQty, false),
      escapeCsvCell(order.subtotal.toFixed(2), false),
      escapeCsvCell(order.deliveryFee.toFixed(2), false),
      escapeCsvCell(order.total.toFixed(2), false),
      escapeCsvCell(order.notes),
      escapeCsvCell(order.whatsappSent ? 'Sim' : 'Não'),
    ];
    return cells.join(',');
  });

  return `\uFEFF${[headers.map((h) => escapeCsvCell(h, false)).join(','), ...rows].join('\r\n')}`;
}

export function downloadOrdersCsv(orders: Order[], storeName: string): void {
  if (orders.length === 0) return;

  const csvContent = buildOrdersCsv(orders);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const slug = storeName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'loja';

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `pedidos-${slug}-${datePart}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
