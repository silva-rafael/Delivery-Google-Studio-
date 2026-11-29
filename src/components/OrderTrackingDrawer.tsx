import {
  Bell,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { OrderHistoryEntry, StoreConfig, TrackedOrder } from '../types';
import type { BrowserNotificationPermission } from '../utils/orderNotifications';
import { formatBRL, sanitizePhoneDigits } from '../utils/whatsapp';
import { OrderProgressTimeline } from './OrderProgressTimeline';

interface OrderTrackingDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  trackedOrders: TrackedOrder[];
  orderHistory: OrderHistoryEntry[];
  store: StoreConfig;
  initialOrderId?: string | null;
  notificationPermission: BrowserNotificationPermission;
  onRequestNotifications: () => Promise<void>;
  onDismissTrackedOrder: (orderId: string) => void;
}

function formatTrackedTime(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return 'Agora';
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function OrderTrackingDrawer({
  isOpen,
  onClose,
  trackedOrders,
  orderHistory,
  store,
  initialOrderId,
  notificationPermission,
  onRequestNotifications,
  onDismissTrackedOrder,
}: OrderTrackingDrawerProps) {
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(
    initialOrderId || trackedOrders[0]?.id || null
  );

  useEffect(() => {
    if (!isOpen) return;
    if (initialOrderId && trackedOrders.some((o) => o.id === initialOrderId)) {
      setSelectedOrderId(initialOrderId);
      return;
    }
    if (!selectedOrderId || !trackedOrders.some((o) => o.id === selectedOrderId)) {
      setSelectedOrderId(trackedOrders[0]?.id || null);
    }
  }, [isOpen, initialOrderId, trackedOrders, selectedOrderId]);

  if (!isOpen) return null;

  const activeOrder =
    trackedOrders.find((o) => o.id === selectedOrderId) || trackedOrders[0] || null;
  const matchingHistory = activeOrder
    ? orderHistory.find((entry) => entry.id === activeOrder.id) || null
    : null;
  const prepTimeEstimate = store.estimatedPrepTime?.trim() || store.estimatedTime;

  const whatsappHelpUrl = activeOrder
    ? `https://wa.me/${sanitizePhoneDigits(store.whatsappNumber)}?text=${encodeURIComponent(
        `Olá! Gostaria de acompanhar o meu pedido #${activeOrder.orderNumber} na ${store.storeName}.`
      )}`
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Acompanhamento do Pedido"
      onClick={onClose}
    >
      <section
        id="order-tracking-drawer"
        aria-label="OrderTracking"
        className="w-full max-w-lg bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 h-full flex flex-col border-l border-zinc-200 dark:border-zinc-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-50 truncate">
                Acompanhamento do Pedido
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                {trackedOrders.length === 0
                  ? 'Nenhum pedido em andamento'
                  : `${trackedOrders.length} ${
                      trackedOrders.length === 1 ? 'pedido acompanhado' : 'pedidos acompanhados'
                    }`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar acompanhamento do pedido"
            className="h-10 w-10 rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {!activeOrder ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-500 dark:text-zinc-400 mb-4">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                Nenhum pedido ativo no momento
              </h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-xs mb-6">
                Assim que você finalizar um pedido no cardápio, o progresso passo a passo aparecerá aqui em tempo real.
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
            <>
              {trackedOrders.length > 1 && (
                <div
                  className="flex items-center gap-1.5 overflow-x-auto pb-1"
                  role="tablist"
                  aria-label="Selecionar pedido acompanhado"
                >
                  {trackedOrders.map((order) => {
                    const isSelected = order.id === activeOrder.id;
                    return (
                      <button
                        key={order.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setSelectedOrderId(order.id)}
                        className={`h-9 px-3 rounded-lg font-mono text-xs font-semibold whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                          isSelected
                            ? 'bg-zinc-900 dark:bg-orange-600 text-white'
                            : 'border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-700'
                        }`}
                      >
                        #{order.orderNumber}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-base font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    Pedido #{activeOrder.orderNumber}
                  </span>
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Enviado às {formatTrackedTime(activeOrder.createdAtMs)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <span>
                    {activeOrder.deliveryType === 'delivery'
                      ? 'Entrega no endereço'
                      : 'Retirada no balcão'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Preparo estimado:{' '}
                    <strong className="font-mono font-semibold text-zinc-900 dark:text-zinc-200 tabular-nums">
                      {prepTimeEstimate}
                    </strong>
                  </span>
                </div>

                {activeOrder.deliveryType === 'pickup' && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-start gap-1.5 pt-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{store.address}</span>
                  </p>
                )}
              </div>

              <OrderProgressTimeline
                status={activeOrder.status}
                deliveryType={activeOrder.deliveryType}
              />

              {matchingHistory && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-100 dark:border-zinc-800">
                    <h3 className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      Resumo dos itens
                    </h3>
                    <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {formatBRL(matchingHistory.total)}
                    </span>
                  </div>
                  <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                    {matchingHistory.items.map((line, idx) => (
                      <li
                        key={`${line.itemId}-${idx}`}
                        className="py-2 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-zinc-800 dark:text-zinc-200">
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
                        </div>
                        <span className="font-mono text-zinc-600 dark:text-zinc-300 tabular-nums shrink-0">
                          {formatBRL(line.price * line.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {notificationPermission !== 'unsupported' && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 p-4 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <Bell className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        Alertas no navegador
                      </p>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                        {notificationPermission === 'granted'
                          ? 'Ativado. Avisaremos assim que o pedido ficar Pronto ou Sair para entrega.'
                          : notificationPermission === 'denied'
                            ? 'Bloqueado no navegador. Acompanhe a evolução ao vivo por esta linha do tempo.'
                            : 'Ative para receber um aviso no navegador quando o pedido ficar Pronto ou Sair para entrega.'}
                      </p>
                    </div>
                  </div>
                  {notificationPermission === 'default' && (
                    <button
                      type="button"
                      onClick={() => void onRequestNotifications()}
                      className="w-full h-9 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-900 text-xs font-semibold transition-colors"
                    >
                      Ativar alertas no navegador
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {activeOrder && (
          <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onDismissTrackedOrder(activeOrder.id)}
              className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-300 hover:border-red-200 dark:hover:border-red-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Encerrar acompanhamento</span>
            </button>

            <a
              href={whatsappHelpUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Falar no WhatsApp</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
          </div>
        )}
      </section>
    </div>
  );
}
