import {
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  PackageCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import type { DeliveryType, OrderStatus } from '../types';

interface OrderProgressTimelineProps {
  status: OrderStatus;
  deliveryType: DeliveryType;
  compact?: boolean;
}

interface TimelineStep {
  key: Exclude<OrderStatus, 'cancelado'>;
  label: string;
  description: string;
  icon: typeof Clock;
}

function getStepsForDeliveryType(deliveryType: DeliveryType): TimelineStep[] {
  if (deliveryType === 'pickup') {
    return [
      {
        key: 'novo',
        label: 'Pendente',
        description: 'Pedido recebido e aguardando confirmação da cozinha.',
        icon: Clock,
      },
      {
        key: 'preparando',
        label: 'Em Preparo',
        description: 'Sua solicitação está sendo preparada na chapa agora.',
        icon: ChefHat,
      },
      {
        key: 'pronto',
        label: 'Pronto para Retirada',
        description: 'Tudo embalado e aguardando você no balcão.',
        icon: PackageCheck,
      },
      {
        key: 'concluido',
        label: 'Retirado',
        description: 'Pedido entregue no balcão. Bom apetite!',
        icon: CheckCircle2,
      },
    ];
  }

  return [
    {
      key: 'novo',
      label: 'Pendente',
      description: 'Pedido recebido e aguardando confirmação da cozinha.',
      icon: Clock,
    },
    {
      key: 'preparando',
      label: 'Em Preparo',
      description: 'Seus itens estão sendo preparados na hora.',
      icon: ChefHat,
    },
    {
      key: 'pronto',
      label: 'Pronto',
      description: 'Pedido finalizado e embalado para despacho.',
      icon: PackageCheck,
    },
    {
      key: 'saiu',
      label: 'Saiu para Entrega',
      description: 'O entregador já está a caminho do seu endereço.',
      icon: Truck,
    },
    {
      key: 'concluido',
      label: 'Entregue',
      description: 'Pedido entregue com sucesso. Bom apetite!',
      icon: CheckCircle2,
    },
  ];
}

export function OrderProgressTimeline({
  status,
  deliveryType,
  compact = false,
}: OrderProgressTimelineProps) {
  if (status === 'cancelado') {
    return (
      <div
        role="status"
        className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-4 flex items-start gap-3"
      >
        <div className="w-8 h-8 rounded-full bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 flex items-center justify-center shrink-0">
          <XCircle className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-red-900 dark:text-red-200">
            Pedido Cancelado
          </p>
          <p className="text-xs text-red-700 dark:text-red-300/90 mt-0.5 leading-relaxed">
            Este pedido foi cancelado pela loja. Caso tenha dúvidas, entre em contato pelo WhatsApp.
          </p>
        </div>
      </div>
    );
  }

  const steps = getStepsForDeliveryType(deliveryType);
  let activeIndex = steps.findIndex((step) => step.key === status);
  if (activeIndex === -1 && deliveryType === 'pickup' && status === 'saiu') {
    activeIndex = steps.findIndex((step) => step.key === 'pronto');
  }
  if (activeIndex === -1) activeIndex = 0;

  const progressPercent = Math.round(((activeIndex + 1) / steps.length) * 100);
  const currentStep = steps[activeIndex];

  return (
    <div
      className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/50 p-4 space-y-4"
      aria-label="Linha do tempo do pedido"
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            {currentStep.label}
          </span>
          <span className="font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
            Etapa {activeIndex + 1} de {steps.length}
          </span>
        </div>
        <div
          className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden"
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              status === 'concluido'
                ? 'bg-emerald-600 dark:bg-emerald-500'
                : 'bg-orange-600 dark:bg-orange-500'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <ol className="space-y-0">
        {steps.map((step, index) => {
          const isLast = index === steps.length - 1;
          const isCompleted =
            index < activeIndex || (status === 'concluido' && index === activeIndex);
          const isCurrent = index === activeIndex && status !== 'concluido';
          const Icon = step.icon;

          return (
            <li
              key={step.key}
              aria-current={isCurrent ? 'step' : undefined}
              className="relative flex items-stretch gap-3.5"
            >
              <div className="flex flex-col items-center shrink-0">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                        ? 'bg-orange-600 text-white ring-4 ring-orange-100 dark:ring-orange-950/60'
                        : 'bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-400 dark:text-zinc-500'
                  }`}
                >
                  {isCompleted ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
                </div>

                {!isLast && (
                  <div
                    aria-hidden="true"
                    className={`w-0.5 flex-1 my-1 min-h-4 ${
                      isCompleted
                        ? 'bg-emerald-500 dark:bg-emerald-600'
                        : 'bg-zinc-200 dark:bg-zinc-800'
                    }`}
                  />
                )}
              </div>

              <div className={`${isLast ? 'pb-0' : compact ? 'pb-3' : 'pb-4'} min-w-0 flex-1 pt-0.5`}>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span
                    className={`font-semibold ${
                      isCurrent
                        ? 'text-orange-700 dark:text-orange-400'
                        : isCompleted
                          ? 'text-zinc-900 dark:text-zinc-100'
                          : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  >
                    {step.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className="text-zinc-300 dark:text-zinc-600"
                  >
                    ·
                  </span>
                  <span
                    className={
                      isCompleted
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : isCurrent
                          ? 'text-zinc-700 dark:text-zinc-300 font-medium'
                          : 'text-zinc-400 dark:text-zinc-500'
                    }
                  >
                    {isCompleted
                      ? 'Concluída'
                      : isCurrent
                        ? 'Etapa atual'
                        : 'Aguardando'}
                  </span>
                </div>

                {(!compact || isCurrent || isCompleted) && (
                  <p
                    className={`text-xs mt-0.5 leading-relaxed ${
                      isCurrent
                        ? 'text-zinc-600 dark:text-zinc-300'
                        : isCompleted
                          ? 'text-zinc-500 dark:text-zinc-400'
                          : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  >
                    {step.description}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
