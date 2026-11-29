import { Clock, Plus, RotateCcw, ShoppingBag, Trash2, User, X } from 'lucide-react';
import { useState } from 'react';
import type {
  MenuItem,
  OrderHistoryEntry,
  OrderLineItem,
  TrackedOrder,
} from '../types';
import { formatBRL } from '../utils/whatsapp';

interface OrderHistoryProps {
  isOpen: boolean;
  onClose: () => void;
  orders: OrderHistoryEntry[];
  menuItems: MenuItem[];
  trackedOrders?: TrackedOrder[];
  onOpenOrderTracking?: (orderId: string) => void;
  onReorderOrder: (entry: OrderHistoryEntry) => {
    addedCount: number;
    unavailableNames: string[];
  };
  onReorderLineItem: (line: OrderLineItem) => boolean;
  onRemoveOrder: (orderId: string) => void;
  onClearHistory: () => void;
}

const PAYMENT_LABELS: Record<OrderHistoryEntry['paymentMethod'], string> = {
  pix: 'Pix',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
};

function formatOrderDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recente';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OrderHistory({
  isOpen,
  onClose,
  orders,
  menuItems,
  trackedOrders = [],
  onOpenOrderTracking,
  onReorderOrder,
  onReorderLineItem,
  onRemoveOrder,
  onClearHistory,
}: OrderHistoryProps) {
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const isLineItemAvailable = (line: OrderLineItem): boolean =>
    menuItems.some(
      (item) =>
        item.available &&
        (item.id === line.itemId ||
          item.name.toLowerCase() === line.name.trim().toLowerCase())
    );

  const handleReorderAllClick = (entry: OrderHistoryEntry) => {
    const result = onReorderOrder(entry);
    if (result.addedCount === 0) {
      setFeedbackMsg(
        `Os itens do pedido #${entry.orderNumber} não estão disponíveis no cardápio no momento.`
      );
      return;
    }
    if (result.unavailableNames.length > 0) {
      setFeedbackMsg(
        `Itens disponíveis adicionados à sacola. Indisponíveis no momento: ${result.unavailableNames.join(', ')}.`
      );
    } else {
      setFeedbackMsg(null);
    }
  };

  const handleReorderSingleClick = (line: OrderLineItem) => {
    const added = onReorderLineItem(line);
    if (!added) {
      setFeedbackMsg(`"${line.name}" não está disponível no cardápio no momento.`);
    } else {
      setFeedbackMsg(`${line.quantity}x ${line.name} adicionado à sacola.`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Perfil e Histórico de Pedidos"
      onClick={onClose}
    >
      <section
        id="order-history"
        aria-label="OrderHistory"
        className="w-full max-w-lg bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 h-full flex flex-col border-l border-zinc-200 dark:border-zinc-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-50 truncate">
                Perfil &amp; Histórico de Pedidos
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                {orders.length}{' '}
                {orders.length === 1 ? 'pedido salvo neste dispositivo' : 'pedidos salvos neste dispositivo'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar histórico de pedidos"
            className="h-10 w-10 rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {feedbackMsg && (
            <div
              role="status"
              className="rounded-xl bg-zinc-900 dark:bg-zinc-800 text-white px-4 py-3 text-xs flex items-center justify-between gap-3"
            >
              <span>{feedbackMsg}</span>
              <button
                type="button"
                onClick={() => setFeedbackMsg(null)}
                aria-label="Fechar aviso"
                className="text-zinc-300 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {orders.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-500 dark:text-zinc-400 mb-4">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                Você ainda não fez pedidos por aqui
              </h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-xs mb-6">
                Seus pedidos finalizados ficam salvos localmente no seu navegador para que você possa repetir qualquer pedido com um clique.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 rounded-lg bg-zinc-900 dark:bg-orange-600 text-white text-sm font-semibold hover:bg-zinc-800 dark:hover:bg-orange-500 transition-colors"
              >
                Explorar cardápio
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((entry) => {
                const anyAvailable = entry.items.some(isLineItemAvailable);
                return (
                  <article
                    key={entry.id}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/50 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                          <span className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            #{entry.orderNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatOrderDate(entry.createdAtIso)}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {entry.deliveryType === 'delivery' ? 'Entrega' : 'Retirada no balcão'} ·{' '}
                          {PAYMENT_LABELS[entry.paymentMethod]}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {formatBRL(entry.total)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveOrder(entry.id)}
                          aria-label={`Remover pedido #${entry.orderNumber} do histórico`}
                          className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-800 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                      {entry.items.map((line, idx) => {
                        const available = isLineItemAvailable(line);
                        return (
                          <li
                            key={`${entry.id}-${line.itemId}-${idx}`}
                            className="py-2 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-zinc-900 dark:text-zinc-100 font-medium">
                                <span className="font-mono font-semibold mr-1.5 tabular-nums">
                                  {line.quantity}x
                                </span>
                                {line.name}
                              </p>
                              {line.selectedOptions && line.selectedOptions.length > 0 && (
                                <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                                  {line.selectedOptions.map((opt) => `+ ${opt.label}`).join(' · ')}
                                </p>
                              )}
                              {line.notes && (
                                <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                                  Obs: {line.notes}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-zinc-600 dark:text-zinc-300 tabular-nums">
                                {formatBRL(line.price * line.quantity)}
                              </span>
                              <button
                                type="button"
                                disabled={!available}
                                onClick={() => handleReorderSingleClick(line)}
                                title={
                                  available
                                    ? `Adicionar ${line.name} à sacola`
                                    : 'Item indisponível no momento'
                                }
                                aria-label={`Pedir novamente ${line.name}`}
                                className="h-7 px-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-900 dark:hover:bg-zinc-100 hover:text-white dark:hover:text-zinc-900 hover:border-zinc-900 dark:hover:border-zinc-100 disabled:opacity-40 disabled:pointer-events-none text-zinc-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add</span>
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                        {entry.items.reduce((sum, it) => sum + it.quantity, 0)}{' '}
                        {entry.items.reduce((sum, it) => sum + it.quantity, 0) === 1
                          ? 'item'
                          : 'itens'}
                      </span>

                      <div className="flex items-center gap-2 shrink-0">
                        {onOpenOrderTracking &&
                          trackedOrders.some((t) => t.id === entry.id) && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenOrderTracking(entry.id);
                              }}
                              className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                            >
                              <Clock className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                              <span>Acompanhar</span>
                            </button>
                          )}

                        <button
                          type="button"
                          disabled={!anyAvailable}
                          onClick={() => handleReorderAllClick(entry)}
                          className="h-9 px-3.5 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>
                            {anyAvailable ? 'Pedir novamente' : 'Itens indisponíveis'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {orders.length > 0 && (
          <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 flex items-center justify-between gap-3">
            {confirmClearAll ? (
              <>
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Apagar todo o histórico salvo?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory();
                      setConfirmClearAll(false);
                    }}
                    className="h-9 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                  >
                    Limpar tudo
                  </button>
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                >
                  Limpar histórico
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-4 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                >
                  Fechar
                </button>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
