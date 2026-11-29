import {
  Check,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { createOrder } from '../services/firestoreService';
import type { CartItem, DeliveryType, Order, PaymentMethod, StoreConfig } from '../types';
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppOrderUrl,
  formatBRL,
} from '../utils/whatsapp';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  store: StoreConfig;
  onUpdateQty: (index: number, delta: number) => void;
  onRemoveItem: (index: number) => void;
  onClearCart: () => void;
}

function getCartItemUnitPrice(entry: CartItem): number {
  const optionsTotal = entry.selectedOptions.reduce((sum, opt) => sum + opt.priceDelta, 0);
  return entry.item.price + optionsTotal;
}

export function CartDrawer({
  isOpen,
  onClose,
  cart,
  store,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('delivery');
  const [customerAddress, setCustomerAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [changeFor, setChangeFor] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const subtotal = cart.reduce(
    (acc, entry) => acc + getCartItemUnitPrice(entry) * entry.quantity,
    0
  );
  const deliveryFee = deliveryType === 'delivery' ? store.deliveryFee : 0;
  const total = subtotal + deliveryFee;

  const handleSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (cart.length === 0) {
      setFormError('Adicione pelo menos um item antes de finalizar.');
      return;
    }
    if (!store.isOpen) {
      setFormError('A loja está fechada no momento para novos pedidos.');
      return;
    }
    if (customerName.trim().length < 2) {
      setFormError('Informe seu nome completo.');
      return;
    }
    const phoneDigits = customerPhone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      setFormError('Informe um número de WhatsApp válido com DDD.');
      return;
    }
    if (deliveryType === 'delivery' && customerAddress.trim().length < 6) {
      setFormError('Informe o endereço completo para entrega (rua, número e bairro).');
      return;
    }

    setSubmitting(true);
    try {
      const orderNumber = `BP-${Math.floor(1000 + Math.random() * 9000)}`;
      const created = await createOrder({
        orderNumber,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryType,
        customerAddress: deliveryType === 'delivery' ? customerAddress.trim() : '',
        paymentMethod,
        changeFor: paymentMethod === 'dinheiro' ? changeFor.trim() : '',
        notes: notes.trim(),
        items: cart.map((entry) => ({
          itemId: entry.item.id,
          name: entry.item.name,
          price: getCartItemUnitPrice(entry),
          quantity: entry.quantity,
          notes: entry.notes,
          selectedOptions: entry.selectedOptions,
        })),
        subtotal,
        deliveryFee,
        total,
      });

      setCompletedOrder(created);
      onClearCart();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? 'Não foi possível registrar o pedido. Tente novamente.'
          : 'Erro ao enviar pedido.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!completedOrder) return;
    const text = buildOrderWhatsAppMessage(completedOrder, store);
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleNewOrder = () => {
    setCompletedOrder(null);
    setFormError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Sacola e Checkout"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white h-full flex flex-col border-l border-zinc-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-zinc-900" />
            <h2 className="font-display text-lg font-bold text-zinc-900">
              {completedOrder ? `Pedido #${completedOrder.orderNumber}` : 'Sua Sacola'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar sacola"
            className="h-10 w-10 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {completedOrder ? (
            <div className="space-y-5">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4">
                <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm mb-1">
                  <Check className="w-4 h-4" />
                  <span>Pedido #{completedOrder.orderNumber} registrado com sucesso</span>
                </div>
                <p className="text-xs text-emerald-700 leading-relaxed">
                  Seu pedido já apareceu no painel da lanchonete. Clique abaixo para enviar a confirmação no WhatsApp da loja.
                </p>
              </div>

              <a
                href={buildWhatsAppOrderUrl(completedOrder, store)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-12 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors shadow-xs"
              >
                <MessageCircle className="w-5 h-5" />
                <span>Enviar Pedido no WhatsApp da Loja</span>
                <ExternalLink className="w-4 h-4 opacity-80" />
              </a>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-semibold text-zinc-700">
                    Mensagem pronta para o WhatsApp
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 px-2.5 py-1 rounded-md border border-zinc-200 bg-white"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copiado' : 'Copiar texto'}</span>
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-zinc-700 leading-relaxed bg-white border border-zinc-200 rounded-lg p-3.5">
                  {buildOrderWhatsAppMessage(completedOrder, store)}
                </pre>
              </div>

              <button
                type="button"
                onClick={handleNewOrder}
                className="w-full h-11 rounded-lg border border-zinc-200 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 transition-colors"
              >
                Voltar ao cardápio
              </button>
            </div>
          ) : cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-14 h-14 rounded-2xl bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-500 mb-4">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-zinc-900 mb-1">
                Sua sacola está vazia
              </h3>
              <p className="text-sm text-zinc-500 max-w-xs mb-6">
                Escolha seus burgers, porções ou shakes favoritos no cardápio para iniciar o pedido.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-lg bg-zinc-900 text-white text-sm font-semibold hover:bg-zinc-800 transition-colors"
              >
                Explorar cardápio
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <ul className="divide-y divide-zinc-200 border-b border-zinc-200 pb-4">
                {cart.map((entry, idx) => {
                  const unitPrice = getCartItemUnitPrice(entry);
                  return (
                    <li key={`${entry.item.id}-${idx}`} className="py-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-zinc-900 truncate">
                          {entry.item.name}
                        </p>
                        {entry.selectedOptions.length > 0 && (
                          <ul className="mt-1 space-y-0.5 text-xs text-zinc-600">
                            {entry.selectedOptions.map((opt) => (
                              <li key={opt.id}>
                                + {opt.label}
                                {opt.priceDelta > 0 && (
                                  <span className="font-mono text-zinc-500 ml-1 tabular-nums">
                                    (+{formatBRL(opt.priceDelta)})
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                        {entry.notes && (
                          <p className="text-xs text-zinc-500 mt-1 break-words">
                            Obs: {entry.notes}
                          </p>
                        )}
                        <p className="text-xs font-mono text-zinc-700 font-semibold tabular-nums mt-1.5">
                          {formatBRL(unitPrice * entry.quantity)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center border border-zinc-200 rounded-lg bg-zinc-50">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(idx, -1)}
                            aria-label="Diminuir"
                            className="h-8 w-8 flex items-center justify-center text-zinc-700 hover:text-zinc-900"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono text-xs font-semibold tabular-nums">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(idx, 1)}
                            aria-label="Aumentar"
                            className="h-8 w-8 flex items-center justify-center text-zinc-700 hover:text-zinc-900"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(idx)}
                          aria-label="Remover item"
                          className="h-8 w-8 flex items-center justify-center text-zinc-400 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-4">
                <h3 className="text-sm font-bold text-zinc-900">Dados para o pedido</h3>

                <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setDeliveryType('delivery')}
                    className={`h-9 rounded-md text-xs font-semibold transition-colors ${
                      deliveryType === 'delivery'
                        ? 'bg-white text-zinc-900 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    Entrega ({formatBRL(store.deliveryFee)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryType('pickup')}
                    className={`h-9 rounded-md text-xs font-semibold transition-colors ${
                      deliveryType === 'pickup'
                        ? 'bg-white text-zinc-900 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    Retirada (Grátis)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="cust-name">
                      Seu nome
                    </label>
                    <input
                      id="cust-name"
                      type="text"
                      required
                      maxLength={80}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ex.: Mariana Silva"
                      className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="cust-phone">
                      Seu WhatsApp
                    </label>
                    <input
                      id="cust-phone"
                      type="tel"
                      required
                      maxLength={20}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                </div>

                {deliveryType === 'delivery' ? (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="cust-addr">
                      Endereço completo (Rua, número, complemento e bairro)
                    </label>
                    <input
                      id="cust-addr"
                      type="text"
                      required
                      maxLength={240}
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      placeholder="Rua das Flores, 240, Apto 12 - Centro"
                      className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                ) : (
                  <div className="rounded-lg bg-zinc-50 border border-zinc-200 p-3 flex items-start gap-2.5 text-xs text-zinc-600">
                    <MapPin className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-zinc-900 block">Retirada no balcão</span>
                      <span>{store.address}</span>
                    </div>
                  </div>
                )}

                <div>
                  <span className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Forma de pagamento
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'pix', label: 'Pix' },
                        { id: 'cartao', label: 'Cartão' },
                        { id: 'dinheiro', label: 'Dinheiro' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`h-10 rounded-lg border text-xs font-semibold transition-colors ${
                          paymentMethod === opt.id
                            ? 'border-zinc-900 bg-zinc-900 text-white'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {paymentMethod === 'dinheiro' && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="cust-change">
                      Precisa de troco para quanto?
                    </label>
                    <input
                      id="cust-change"
                      type="text"
                      maxLength={30}
                      value={changeFor}
                      onChange={(e) => setChangeFor(e.target.value)}
                      placeholder="Ex.: R$ 100,00 ou Não precisa"
                      className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="cust-notes">
                    Observações gerais (opcional)
                  </label>
                  <input
                    id="cust-notes"
                    type="text"
                    maxLength={300}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ex.: Mandar sachês de ketchup e maionese..."
                    className="w-full h-10 rounded-lg border border-zinc-200 px-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                  />
                </div>

                {formError && (
                  <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {formError}
                  </p>
                )}
              </form>
            </div>
          )}
        </div>

        {!completedOrder && cart.length > 0 && (
          <div className="px-6 py-4 border-t border-zinc-200 bg-zinc-50/80 space-y-3">
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatBRL(subtotal)}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Taxa de entrega</span>
                <span className="font-mono tabular-nums">
                  {deliveryFee > 0 ? formatBRL(deliveryFee) : 'Grátis'}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-zinc-900 pt-1.5 border-t border-zinc-200">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatBRL(total)}</span>
              </div>
            </div>

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || !store.isOpen}
              className="w-full h-12 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-zinc-300 disabled:text-zinc-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>
                {!store.isOpen
                  ? 'Loja fechada no momento'
                  : submitting
                    ? 'Registrando pedido...'
                    : 'Finalizar Pedido & Enviar no WhatsApp'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
