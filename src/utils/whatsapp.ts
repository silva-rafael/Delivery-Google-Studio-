import type { Order, StoreConfig } from '../types';

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function sanitizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function formatPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return phone;
}

const PAYMENT_LABELS: Record<Order['paymentMethod'], string> = {
  pix: 'Pix',
  cartao: 'Cartão na entrega/retirada',
  dinheiro: 'Dinheiro',
};

export function buildOrderWhatsAppMessage(order: Order, store: StoreConfig): string {
  const lines: string[] = [
    `*NOVO PEDIDO — ${store.storeName}*`,
    `Pedido: *#${order.orderNumber}*`,
    ``,
    `*Cliente:* ${order.customerName}`,
    `*WhatsApp:* ${order.customerPhone}`,
    `*Recebimento:* ${order.deliveryType === 'delivery' ? 'Entrega' : 'Retirada no balcão'}`,
  ];

  if (order.deliveryType === 'delivery' && order.customerAddress) {
    lines.push(`*Endereço:* ${order.customerAddress}`);
  } else {
    lines.push(`*Local de retirada:* ${store.address}`);
  }
  const prepTime = store.estimatedPrepTime?.trim() || store.estimatedTime;
  if (prepTime) {
    lines.push(`*Preparo estimado:* ${prepTime}`);
  }

  lines.push(``);
  lines.push(`*Itens do pedido:*`);
  for (const item of order.items) {
    const lineTotal = formatBRL(item.price * item.quantity);
    lines.push(`• ${item.quantity}x ${item.name} — ${lineTotal}`);
    if (item.selectedOptions && item.selectedOptions.length > 0) {
      for (const opt of item.selectedOptions) {
        const deltaLabel = opt.priceDelta > 0 ? ` (+${formatBRL(opt.priceDelta)})` : '';
        lines.push(`  + ${opt.label}${deltaLabel}`);
      }
    }
    if (item.notes && item.notes.trim()) {
      lines.push(`  _Obs: ${item.notes.trim()}_`);
    }
  }

  lines.push(``);
  lines.push(`Subtotal: ${formatBRL(order.subtotal)}`);
  lines.push(
    `Taxa de entrega: ${order.deliveryFee > 0 ? formatBRL(order.deliveryFee) : 'Grátis (Retirada)'}`
  );
  lines.push(`*Total: ${formatBRL(order.total)}*`);
  lines.push(``);
  lines.push(`*Pagamento:* ${PAYMENT_LABELS[order.paymentMethod]}`);
  if (order.paymentMethod === 'dinheiro' && order.changeFor.trim()) {
    lines.push(`*Troco para:* ${order.changeFor.trim()}`);
  }
  if (order.notes.trim()) {
    lines.push(`*Observações gerais:* ${order.notes.trim()}`);
  }

  return lines.join('\n');
}

export function buildWhatsAppOrderUrl(order: Order, store: StoreConfig): string {
  const phone = sanitizePhoneDigits(store.whatsappNumber);
  const message = buildOrderWhatsAppMessage(order, store);
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function buildCustomerStatusWhatsAppUrl(order: Order, store: StoreConfig): string {
  const customerDigits = sanitizePhoneDigits(order.customerPhone);
  const statusText: Record<Order['status'], string> = {
    novo: `recebemos seu pedido #${order.orderNumber} na ${store.storeName}! Em breve iniciaremos o preparo.`,
    preparando: `seu pedido #${order.orderNumber} na ${store.storeName} já está sendo preparado na chapa!`,
    pronto:
      order.deliveryType === 'pickup'
        ? `seu pedido #${order.orderNumber} na ${store.storeName} está pronto para retirada no balcão!`
        : `seu pedido #${order.orderNumber} na ${store.storeName} já está pronto na cozinha e logo sairá para entrega!`,
    saiu:
      order.deliveryType === 'delivery'
        ? `seu pedido #${order.orderNumber} na ${store.storeName} acabou de sair para entrega! Fique atento ao portão.`
        : `seu pedido #${order.orderNumber} na ${store.storeName} já está pronto para retirada no balcão!`,
    concluido: `obrigado por pedir na ${store.storeName}! Pedido #${order.orderNumber} concluído. Bom apetite!`,
    cancelado: `informamos que o pedido #${order.orderNumber} na ${store.storeName} precisou ser cancelado. Qualquer dúvida nos chame por aqui.`,
  };

  const text = `Olá ${order.customerName}, ${statusText[order.status]}`;
  return `https://wa.me/${customerDigits}?text=${encodeURIComponent(text)}`;
}
