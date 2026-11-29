import { BarChart3, ShoppingBag, TrendingUp, UtensilsCrossed } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Order } from '../types';
import { formatBRL } from '../utils/whatsapp';

interface AdminAnalyticsSectionProps {
  orders: Order[];
  loading: boolean;
  onGoToOrders: () => void;
}

type ChartViewMode = 'revenue' | 'top-items';
type PeriodRange = '7d' | '14d' | '30d' | 'all';

interface DailyRevenuePoint {
  dateKey: string;
  label: string;
  fullDate: string;
  revenue: number;
  ordersCount: number;
}

interface TopItemPoint {
  name: string;
  shortName: string;
  quantity: number;
  revenue: number;
}

function extractOrderDate(ts: unknown): Date | null {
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
    return new Date((ts as { seconds: number }).seconds * 1000);
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayShort(d: Date): string {
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function formatDayFull(d: Date): string {
  return d.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function truncateLabel(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

interface TooltipPayloadEntry<T> {
  payload?: T;
}

function RevenueTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry<DailyRevenuePoint>[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const data = payload[0].payload;
  return (
    <div className="bg-white border border-zinc-200 rounded-lg px-3.5 py-2.5 shadow-sm text-xs">
      <p className="font-semibold text-zinc-900 capitalize mb-1">{data.fullDate}</p>
      <div className="flex items-center justify-between gap-4 text-zinc-600">
        <span>Faturamento</span>
        <span className="font-mono font-bold text-orange-700 tabular-nums">
          {formatBRL(data.revenue)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-zinc-500 mt-0.5">
        <span>Pedidos válidos</span>
        <span className="font-mono font-semibold text-zinc-800 tabular-nums">
          {data.ordersCount}
        </span>
      </div>
    </div>
  );
}

function TopItemsTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry<TopItemPoint>[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const data = payload[0].payload;
  return (
    <div className="bg-white border border-zinc-200 rounded-lg px-3.5 py-2.5 shadow-sm text-xs max-w-xs">
      <p className="font-semibold text-zinc-900 mb-1">{data.name}</p>
      <div className="flex items-center justify-between gap-4 text-zinc-600">
        <span>Unidades vendidas</span>
        <span className="font-mono font-bold text-orange-700 tabular-nums">
          {data.quantity}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-zinc-500 mt-0.5">
        <span>Receita gerada</span>
        <span className="font-mono font-semibold text-zinc-800 tabular-nums">
          {formatBRL(data.revenue)}
        </span>
      </div>
    </div>
  );
}

export function AdminAnalyticsSection({
  orders,
  loading,
  onGoToOrders,
}: AdminAnalyticsSectionProps) {
  const [chartMode, setChartMode] = useState<ChartViewMode>('revenue');
  const [period, setPeriod] = useState<PeriodRange>('7d');

  const validOrdersInPeriod = useMemo(() => {
    const nonCancelled = orders.filter((o) => o.status !== 'cancelado');
    if (period === 'all') return nonCancelled;

    const days = period === '7d' ? 7 : period === '14d' ? 14 : 30;
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - (days - 1));

    return nonCancelled.filter((order) => {
      const d = extractOrderDate(order.createdAt);
      if (!d) return true; // Keep newly submitted local-pending timestamps
      return d.getTime() >= cutoff.getTime();
    });
  }, [orders, period]);

  const dailyRevenueData = useMemo<DailyRevenuePoint[]>(() => {
    const byDay = new Map<string, { revenue: number; count: number; dateObj: Date }>();

    if (period !== 'all') {
      const days = period === '7d' ? 7 : period === '14d' ? 14 : 30;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        byDay.set(toLocalDateKey(d), { revenue: 0, count: 0, dateObj: d });
      }
    }

    for (const order of validOrdersInPeriod) {
      const d = extractOrderDate(order.createdAt) ?? new Date();
      const dayMidnight = new Date(d);
      dayMidnight.setHours(0, 0, 0, 0);
      const key = toLocalDateKey(dayMidnight);

      const existing = byDay.get(key);
      if (existing) {
        existing.revenue = Number((existing.revenue + order.total).toFixed(2));
        existing.count += 1;
      } else if (period === 'all') {
        byDay.set(key, {
          revenue: Number(order.total.toFixed(2)),
          count: 1,
          dateObj: dayMidnight,
        });
      }
    }

    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, entry]) => ({
        dateKey,
        label: formatDayShort(entry.dateObj),
        fullDate: formatDayFull(entry.dateObj),
        revenue: entry.revenue,
        ordersCount: entry.count,
      }));
  }, [validOrdersInPeriod, period]);

  const topItemsData = useMemo<TopItemPoint[]>(() => {
    const byItem = new Map<string, { name: string; quantity: number; revenue: number }>();

    for (const order of validOrdersInPeriod) {
      for (const line of order.items) {
        const key = line.itemId || line.name.toLowerCase();
        const existing = byItem.get(key);
        const lineRevenue = line.price * line.quantity;
        if (existing) {
          existing.quantity += line.quantity;
          existing.revenue = Number((existing.revenue + lineRevenue).toFixed(2));
        } else {
          byItem.set(key, {
            name: line.name,
            quantity: line.quantity,
            revenue: Number(lineRevenue.toFixed(2)),
          });
        }
      }
    }

    return Array.from(byItem.values())
      .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
      .slice(0, 8)
      .map((entry) => ({
        name: entry.name,
        shortName: truncateLabel(entry.name, 22),
        quantity: entry.quantity,
        revenue: entry.revenue,
      }));
  }, [validOrdersInPeriod]);

  const summary = useMemo(() => {
    const totalRevenue = validOrdersInPeriod.reduce((sum, o) => sum + o.total, 0);
    const totalUnits = validOrdersInPeriod.reduce(
      (sum, o) => sum + o.items.reduce((s, it) => s + it.quantity, 0),
      0
    );
    const peakDay = dailyRevenueData.reduce<DailyRevenuePoint | null>(
      (best, cur) => (!best || cur.revenue > best.revenue ? cur : best),
      null
    );
    const topItem = topItemsData[0] ?? null;

    return {
      totalRevenue,
      validOrdersCount: validOrdersInPeriod.length,
      totalUnits,
      peakDayLabel:
        peakDay && peakDay.revenue > 0
          ? `${peakDay.label} (${formatBRL(peakDay.revenue)})`
          : '—',
      topItemLabel: topItem ? `${topItem.name} (${topItem.quantity}x)` : '—',
    };
  }, [validOrdersInPeriod, dailyRevenueData, topItemsData]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-white border border-zinc-200 rounded-xl p-4 h-[84px] animate-pulse"
            >
              <div className="h-3 w-24 bg-zinc-200 rounded" />
              <div className="h-6 w-28 bg-zinc-100 rounded mt-3" />
            </div>
          ))}
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-6 h-[420px] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-zinc-200 rounded-xl p-4">
          <p className="text-xs font-medium text-zinc-500">Faturamento no Período</p>
          <p className="font-mono text-2xl font-bold text-zinc-900 tabular-nums mt-1">
            {formatBRL(summary.totalRevenue)}
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-4">
          <p className="text-xs font-medium text-zinc-500">Pedidos Válidos</p>
          <p className="font-mono text-2xl font-bold text-zinc-900 tabular-nums mt-1">
            {summary.validOrdersCount}
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-4">
          <p className="text-xs font-medium text-zinc-500">Unidades Vendidas</p>
          <p className="font-mono text-2xl font-bold text-zinc-900 tabular-nums mt-1">
            {summary.totalUnits}
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-4">
          <p className="text-xs font-medium text-zinc-500">
            {chartMode === 'revenue' ? 'Dia de Maior Movimento' : 'Item Mais Vendido'}
          </p>
          <p
            className="text-sm font-bold text-orange-700 mt-2 truncate"
            title={
              chartMode === 'revenue' ? summary.peakDayLabel : summary.topItemLabel
            }
          >
            {chartMode === 'revenue' ? summary.peakDayLabel : summary.topItemLabel}
          </p>
        </div>
      </div>

      {/* Main Chart Card */}
      <section className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-zinc-100">
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-900">
              {chartMode === 'revenue'
                ? 'Faturamento Diário'
                : 'Itens Mais Vendidos'}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {chartMode === 'revenue'
                ? 'Evolução diária da receita de pedidos válidos (exclui cancelados).'
                : 'Ranking dos produtos com maior quantidade saída nos pedidos válidos.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Metric Mode Switcher */}
            <div
              role="tablist"
              aria-label="Tipo de gráfico"
              className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={chartMode === 'revenue'}
                onClick={() => setChartMode('revenue')}
                className={`h-8 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === 'revenue'
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Faturamento Diário</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={chartMode === 'top-items'}
                onClick={() => setChartMode('top-items')}
                className={`h-8 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === 'top-items'
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Mais Vendidos</span>
              </button>
            </div>

            {/* Period Filter */}
            <div
              role="group"
              aria-label="Período de análise"
              className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg"
            >
              {(
                [
                  { id: '7d', label: '7 dias' },
                  { id: '14d', label: '14 dias' },
                  { id: '30d', label: '30 dias' },
                  { id: 'all', label: 'Tudo' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id)}
                  className={`h-8 px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    period === opt.id
                      ? 'bg-zinc-900 text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {validOrdersInPeriod.length === 0 ? (
          <div className="py-16 px-6 text-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60">
            <div className="w-11 h-11 rounded-xl bg-white border border-zinc-200 text-zinc-500 flex items-center justify-center mx-auto mb-3">
              {chartMode === 'revenue' ? (
                <ShoppingBag className="w-5 h-5" />
              ) : (
                <UtensilsCrossed className="w-5 h-5" />
              )}
            </div>
            <p className="text-sm font-semibold text-zinc-900 mb-1">
              Sem pedidos válidos neste período
            </p>
            <p className="text-xs text-zinc-500 max-w-md mx-auto mb-5">
              Os gráficos de faturamento diário e itens mais vendidos são atualizados automaticamente conforme novos pedidos são recebidos.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {period !== 'all' && (
                <button
                  type="button"
                  onClick={() => setPeriod('all')}
                  className="h-9 px-4 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-800 transition-colors"
                >
                  Ver Todo o Histórico
                </button>
              )}
              <button
                type="button"
                onClick={onGoToOrders}
                className="h-9 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold text-white transition-colors"
              >
                Ir para Fila de Pedidos
              </button>
            </div>
          </div>
        ) : chartMode === 'revenue' ? (
          <div className="w-full h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={dailyRevenueData}
                margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
              >
                <defs>
                  <linearGradient id="brasaRevenueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ea580c" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#ea580c" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#71717a', fontSize: 12 }}
                  axisLine={{ stroke: '#e4e4e7' }}
                  tickLine={false}
                  dy={6}
                />
                <YAxis
                  tickFormatter={(val: number) => `R$ ${val}`}
                  tick={{ fill: '#71717a', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={76}
                />
                <Tooltip content={<RevenueTooltip />} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Faturamento"
                  stroke="#ea580c"
                  strokeWidth={2.5}
                  fill="url(#brasaRevenueGradient)"
                  activeDot={{ r: 5, fill: '#ea580c', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="w-full h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topItemsData}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 12, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: '#71717a', fontSize: 12 }}
                  axisLine={{ stroke: '#e4e4e7' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="shortName"
                  width={165}
                  tick={{ fill: '#18181b', fontSize: 12, fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f4f4f5' }}
                  content={<TopItemsTooltip />}
                />
                <Bar
                  dataKey="quantity"
                  name="Unidades vendidas"
                  fill="#ea580c"
                  radius={[0, 6, 6, 0]}
                  barSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Breakdown Table */}
      {validOrdersInPeriod.length > 0 && (
        <section className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
            <h3 className="font-display text-base font-bold text-zinc-900">
              {chartMode === 'revenue'
                ? 'Detalhamento Diário'
                : 'Ranking de Produtos Vendidos'}
            </h3>
            <span className="text-xs font-mono text-zinc-500 tabular-nums">
              {chartMode === 'revenue'
                ? `${dailyRevenueData.length} ${dailyRevenueData.length === 1 ? 'dia' : 'dias'}`
                : `${topItemsData.length} ${topItemsData.length === 1 ? 'produto' : 'produtos'}`}
            </span>
          </div>

          <div className="overflow-x-auto">
            {chartMode === 'revenue' ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                    <th className="py-2.5 px-5">Data</th>
                    <th className="py-2.5 px-5 text-right">Pedidos</th>
                    <th className="py-2.5 px-5 text-right">Ticket Médio</th>
                    <th className="py-2.5 px-5 text-right">Faturamento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 text-sm">
                  {[...dailyRevenueData].reverse().map((day) => {
                    const avg = day.ordersCount > 0 ? day.revenue / day.ordersCount : 0;
                    return (
                      <tr key={day.dateKey} className="hover:bg-zinc-50/70">
                        <td className="py-2.5 px-5 text-zinc-800 font-medium capitalize whitespace-nowrap">
                          {day.fullDate}
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono text-zinc-700 tabular-nums">
                          {day.ordersCount}
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono text-zinc-600 tabular-nums">
                          {day.ordersCount > 0 ? formatBRL(avg) : '—'}
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono font-semibold text-zinc-900 tabular-nums">
                          {formatBRL(day.revenue)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                    <th className="py-2.5 px-5">Produto</th>
                    <th className="py-2.5 px-5 text-right">Unidades</th>
                    <th className="py-2.5 px-5 text-right">Receita Gerada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 text-sm">
                  {topItemsData.map((item, idx) => (
                    <tr key={item.name} className="hover:bg-zinc-50/70">
                      <td className="py-2.5 px-5 font-medium text-zinc-900">
                        <span className="font-mono text-xs text-zinc-400 tabular-nums mr-2.5">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        {item.name}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono font-semibold text-zinc-800 tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono font-semibold text-zinc-900 tabular-nums">
                        {formatBRL(item.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
