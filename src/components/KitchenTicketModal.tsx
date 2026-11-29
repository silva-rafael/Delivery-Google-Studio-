import { Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Order, PaymentMethod, StoreConfig } from '../types';
import { formatBRL, formatPhoneDisplay } from '../utils/whatsapp';

interface KitchenTicketModalProps {
  order: Order;
  store: StoreConfig;
  onClose: () => void;
}

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  cartao: 'Cartão na entrega/retirada',
  dinheiro: 'Dinheiro',
};

function formatTicketDateTime(ts: unknown): string {
  let date: Date | null = null;
  if (ts instanceof Date) {
    date = ts;
  } else if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (
    typeof ts === 'object' &&
    ts !== null &&
    'seconds' in ts &&
    typeof (ts as { seconds: unknown }).seconds === 'number'
  ) {
    date = new Date((ts as { seconds: number }).seconds * 1000);
  }

  if (!date || Number.isNaN(date.getTime())) {
    date = new Date();
  }

  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function KitchenTicketModal({ order, store, onClose }: KitchenTicketModalProps) {
  const [includeTotals, setIncludeTotals] = useState(true);
  const prepTimeEstimate = store.estimatedPrepTime?.trim() || store.estimatedTime;
  const totalQty = order.items.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label={`Tíquete de cozinha do pedido #${order.orderNumber}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl shadow-2xl overflow-hidden print:max-w-none print:w-full print:border-0 print:rounded-none print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Action Bar (hidden when printing) */}
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between gap-3 bg-zinc-50 print:hidden">
          <div>
            <h2 className="font-display text-base font-bold text-zinc-900">
              Tíquete de Cozinha · #{order.orderNumber}
            </h2>
            <p className="text-xs text-zinc-500">
              Visualização pronta para impressora térmica (80mm) ou folha A4
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar visualização de impressão"
            className="h-9 w-9 rounded-lg border border-zinc-200 bg-white flex items-center justify-center text-zinc-600 hover:text-zinc-900 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Options + Print Trigger Bar (hidden when printing) */}
        <div className="px-5 py-3 border-b border-zinc-200 bg-white flex flex-wrap items-center justify-between gap-3 print:hidden">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeTotals}
              onChange={(e) => setIncludeTotals(e.target.checked)}
              className="w-4 h-4 accent-zinc-900"
            />
            <span>Incluir valores e pagamento</span>
          </label>

          <button
            type="button"
            onClick={handlePrint}
            className="h-9 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Tíquete</span>
          </button>
        </div>

        {/* Preview Container */}
        <div className="p-5 bg-zinc-100/80 max-h-[72vh] overflow-y-auto flex justify-center print:p-0 print:bg-white print:max-h-none print:overflow-visible print:block">
          <article
            id="kitchen-ticket-printable"
            className="w-full max-w-[320px] bg-white border border-zinc-300 px-5 py-5 text-zinc-950 font-mono text-xs leading-relaxed shadow-xs print:max-w-[80mm] print:w-[80mm] print:border-0 print:shadow-none print:px-2 print:py-2 print:mx-auto"
          >
            {/* Header */}
            <header className="text-center border-b-2 border-dashed border-zinc-900 pb-3 mb-3 space-y-1">
              <p className="text-sm font-bold tracking-tight text-zinc-950">
                {store.storeName}
              </p>
              <p className="text-[11px] font-bold tracking-wider uppercase text-zinc-800">
                Comanda de Cozinha
              </p>
              <p className="text-2xl font-extrabold tracking-tight tabular-nums pt-1 text-zinc-950">
                #{order.orderNumber}
              </p>
              <p className="text-[11px] text-zinc-700 tabular-nums">
                {formatTicketDateTime(order.createdAt)}
              </p>
              {prepTimeEstimate && (
                <p className="text-[11px] font-semibold text-zinc-900 tabular-nums">
                  Preparo estimado: {prepTimeEstimate}
                </p>
              )}
            </header>

            {/* Fulfillment & Customer Info */}
            <section className="border-b border-dashed border-zinc-400 pb-3 mb-3 space-y-1">
              <p className="text-sm font-extrabold uppercase tracking-wide text-zinc-950">
                {order.deliveryType === 'delivery' ? 'Entrega' : 'Retirada no balcão'}
              </p>
              <p className="font-semibold text-zinc-950">
                Cliente: {order.customerName}
              </p>
              <p className="text-[11px] text-zinc-800 tabular-nums">
                Tel: {formatPhoneDisplay(order.customerPhone)}
              </p>
              {order.deliveryType === 'delivery' && order.customerAddress && (
                <p className="text-[11px] text-zinc-900 break-words pt-0.5">
                  End.: {order.customerAddress}
                </p>
              )}
            </section>

            {/* Items List */}
            <section className="border-b-2 border-dashed border-zinc-900 pb-3 mb-3">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-zinc-800 border-b border-zinc-300 pb-1 mb-2">
                <span>Itens ({totalQty})</span>
                {includeTotals && <span>Valor</span>}
              </div>

              <ul className="space-y-2.5">
                {order.items.map((item, idx) => (
                  <li key={`${item.itemId}-${idx}`} className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-sm leading-snug text-zinc-950">
                        <span className="tabular-nums mr-1.5">{item.quantity}x</span>
                        <span>{item.name}</span>
                      </div>
                      {includeTotals && (
                        <span className="text-xs font-semibold tabular-nums shrink-0 pt-0.5">
                          {formatBRL(item.price * item.quantity)}
                        </span>
                      )}
                    </div>

                    {item.selectedOptions && item.selectedOptions.length > 0 && (
                      <ul className="pl-4 space-y-0.5 text-[11px] font-medium text-zinc-800">
                        {item.selectedOptions.map((opt) => (
                          <li key={opt.id}>
                            + {opt.label}
                            {includeTotals && opt.priceDelta > 0
                              ? ` (${formatBRL(opt.priceDelta)})`
                              : ''}
                          </li>
                        ))}
                      </ul>
                    )}

                    {item.notes && item.notes.trim() && (
                      <p className="ml-4 px-2 py-1 border border-zinc-900 text-[11px] font-bold text-zinc-950 break-words">
                        OBS: {item.notes.trim()}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            {/* General Kitchen Notes */}
            {order.notes && order.notes.trim() && (
              <section className="border border-zinc-900 p-2 mb-3">
                <p className="text-[11px] font-bold uppercase text-zinc-950">
                  Observações gerais:
                </p>
                <p className="text-xs font-semibold text-zinc-950 break-words mt-0.5">
                  {order.notes.trim()}
                </p>
              </section>
            )}

            {/* Totals & Payment */}
            {includeTotals && (
              <section className="border-b border-dashed border-zinc-400 pb-3 mb-3 space-y-1 text-[11px]">
                <div className="flex justify-between tabular-nums">
                  <span>Subtotal:</span>
                  <span>{formatBRL(order.subtotal)}</span>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span>Taxa de entrega:</span>
                  <span>{order.deliveryFee > 0 ? formatBRL(order.deliveryFee) : 'Grátis'}</span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-zinc-950 pt-1 border-t border-zinc-300 tabular-nums">
                  <span>TOTAL:</span>
                  <span>{formatBRL(order.total)}</span>
                </div>
                <p className="pt-1 font-semibold text-zinc-900">
                  Pgto: {PAYMENT_LABELS[order.paymentMethod]}
                </p>
                {order.paymentMethod === 'dinheiro' && order.changeFor.trim() && (
                  <p className="font-bold text-zinc-950">
                    Troco para: {order.changeFor.trim()}
                  </p>
                )}
              </section>
            )}

            {/* Footer */}
            <footer className="text-center text-[10px] text-zinc-700 pt-1">
              <p>Conferido na chapa · {store.storeName}</p>
            </footer>
          </article>
        </div>
      </div>
    </div>
  );
}
