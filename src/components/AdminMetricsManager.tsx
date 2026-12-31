import React, {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical, Trash2 } from 'lucide-react';
import { formatBRL } from '../utils/catalogLogic';
import {
  getKitchenStatusMeta,
  getOriginLabel,
  PedidoDoc,
} from '../utils/comandasLogic';
import {
  buildAvailableMonthOptions,
  buildRevenueChartSeries,
  computeOriginSplit,
  computeRevenueKPIs,
  filterHistoryOrders,
  formatOrderHistoryDateTimeBR,
  getBrasiliaDateParts,
  MetricsOriginFilter,
  MetricsPeriodFilter,
  RevenueChartPoint,
  RevenueChartRange,
} from '../utils/metricsLogic';
import { PinKeyIcon, PinLockIcon } from './AdminPinGate';
import { CloseIcon } from './BrandGraphics';
import { CustomSelect, CustomSelectOption } from './CustomSelect';

interface AdminMetricsManagerProps {
  pedidos: PedidoDoc[];
  loadingPedidos: boolean;
  onOpenConfigPin: () => void;
  onLock: () => void;
  onDeleteOrder: (pedidoId: string) => Promise<void>;
  onNotify: (message: string) => void;
}

const PERIOD_OPTIONS: CustomSelectOption<MetricsPeriodFilter>[] = [
  { value: 'hoje', label: 'Hoje' },
  { value: 'ontem', label: 'Ontem' },
  { value: 'semana', label: 'Esta semana' },
  { value: 'mes', label: 'Este mês' },
  { value: 'ano', label: 'Este ano' },
  { value: 'mes_especifico', label: 'Mês/Ano específico' },
];

const ORIGIN_OPTIONS: CustomSelectOption<MetricsOriginFilter>[] = [
  { value: 'todos', label: 'Todas as origens' },
  { value: 'local', label: 'Local (Mesas)' },
  { value: 'delivery', label: 'Delivery' },
];

function formatCompactAxisBRL(value: number): string {
  if (value <= 0) return 'R$ 0';
  if (value >= 1000) {
    const k = value / 1000;
    return `R$ ${k >= 10 ? Math.round(k) : k.toFixed(1).replace('.', ',')}k`;
  }
  return `R$ ${Math.round(value)}`;
}

const RevenueBarChart = memo(function RevenueBarChart({
  series,
  range,
}: {
  series: RevenueChartPoint[];
  range: RevenueChartRange;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const hasSales = useMemo(
    () => series.some((pt) => pt.total > 0),
    [series]
  );
  const maxVal = useMemo(() => {
    const raw = series.reduce((m, pt) => (pt.total > m ? pt.total : m), 0);
    if (raw <= 0) return 100;
    const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
    const niceStep = magnitude / 2;
    return Math.ceil(raw / niceStep) * niceStep;
  }, [series]);

  useEffect(() => {
    setActiveIndex(null);
  }, [range, series.length]);

  const activePoint =
    activeIndex !== null && series[activeIndex] ? series[activeIndex] : null;

  if (!hasSales) {
    return (
      <div className="h-60 sm:h-72 w-full min-w-0 rounded-xl border border-dashed border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B1220] flex flex-col items-center justify-center px-4 text-center">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
          Nenhuma venda registrada neste período
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs">
          Assim que pedidos confirmados ou finalizados entrarem, o gráfico será atualizado em tempo real.
        </p>
      </div>
    );
  }

  const svgWidth = 640;
  const svgHeight = 230;
  const padLeft = 56;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 34;
  const chartW = svgWidth - padLeft - padRight;
  const chartH = svgHeight - padTop - padBottom;
  const stepX = chartW / Math.max(1, series.length);
  const barWidth = Math.max(
    6,
    Math.min(34, stepX * (series.length > 16 ? 0.62 : 0.56))
  );
  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div
      className="relative h-60 sm:h-72 w-full min-w-0 flex flex-col"
      onMouseLeave={() => setActiveIndex(null)}
    >
      {/* Floating Readable Dark Tooltip */}
      {activePoint && (
        <div
          role="status"
          className="pointer-events-none absolute top-1.5 right-2 z-10 rounded-xl border border-white/15 bg-[#090E1A]/95 px-3 py-2 text-xs shadow-xl"
        >
          <p className="font-semibold text-slate-300">{activePoint.fullLabel}</p>
          <p className="mt-0.5 text-sm font-extrabold text-[#FF5A00] tabular-nums">
            {formatBRL(activePoint.total)}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            {activePoint.orderCount === 1
              ? '1 pedido'
              : `${activePoint.orderCount} pedidos`}
          </p>
        </div>
      )}

      <svg
        key={`${range}-${series.length}`}
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="Gráfico de faturamento por período"
        className="w-full h-full overflow-visible select-none"
      >
        <defs>
          <linearGradient id="arconBrasaBar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF7A2F" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>
        </defs>

        {/* Horizontal dashed gridlines & Y-axis labels */}
        {yTicks.map((ratio) => {
          const y = padTop + chartH * (1 - ratio);
          const tickVal = maxVal * ratio;
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                y1={y}
                x2={svgWidth - padRight}
                y2={y}
                stroke="currentColor"
                strokeOpacity={ratio === 0 ? 0.2 : 0.1}
                strokeDasharray={ratio === 0 ? undefined : '4 4'}
                className="text-slate-400 dark:text-slate-500"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10.5"
                fill="currentColor"
                className="text-slate-500 dark:text-slate-400 tabular-nums"
              >
                {formatCompactAxisBRL(tickVal)}
              </text>
            </g>
          );
        })}

        {/* Bars & X-axis labels */}
        {series.map((pt, idx) => {
          const xCenter = padLeft + idx * stepX + stepX / 2;
          const barH =
            pt.total > 0 ? Math.max(4, (pt.total / maxVal) * chartH) : 0;
          const y = padTop + chartH - barH;
          const isHovered = activeIndex === idx;
          const showXLabel =
            series.length <= 12 ||
            idx === 0 ||
            idx === series.length - 1 ||
            idx % 5 === 0;

          return (
            <g
              key={pt.key}
              className="cursor-pointer"
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => setActiveIndex((prev) => (prev === idx ? null : idx))}
            >
              {/* Invisible full-column hit target */}
              <rect
                x={padLeft + idx * stepX}
                y={padTop}
                width={stepX}
                height={chartH + padBottom}
                fill="transparent"
              />

              {isHovered && (
                <rect
                  x={padLeft + idx * stepX + 1}
                  y={padTop}
                  width={Math.max(2, stepX - 2)}
                  height={chartH}
                  rx="4"
                  fill="currentColor"
                  fillOpacity="0.06"
                  className="text-slate-900 dark:text-white"
                />
              )}

              {barH > 0 ? (
                <rect
                  x={xCenter - barWidth / 2}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx={Math.min(6, barWidth / 2)}
                  fill="url(#arconBrasaBar)"
                  fillOpacity={activeIndex === null || isHovered ? 1 : 0.45}
                  className="metrics-bar-grow-y"
                />
              ) : (
                <rect
                  x={xCenter - barWidth / 2}
                  y={padTop + chartH - 2}
                  width={barWidth}
                  height={2}
                  rx="1"
                  fill="currentColor"
                  fillOpacity="0.16"
                  className="text-slate-400 dark:text-slate-600"
                />
              )}

              {showXLabel && (
                <text
                  x={xCenter}
                  y={svgHeight - 10}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight={isHovered ? '700' : '500'}
                  fill="currentColor"
                  className={
                    isHovered
                      ? 'text-[#FF5A00]'
                      : 'text-slate-500 dark:text-slate-400'
                  }
                >
                  {pt.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
});

export const AdminMetricsManager = memo(function AdminMetricsManager({
  pedidos,
  loadingPedidos,
  onOpenConfigPin,
  onLock,
  onDeleteOrder,
  onNotify,
}: AdminMetricsManagerProps) {
  // Dashboard Filters & Chart Range
  const [periodFilter, setPeriodFilter] = useState<MetricsPeriodFilter>('mes');
  const [originFilter, setOriginFilter] = useState<MetricsOriginFilter>('todos');
  const [chartRange, setChartRange] = useState<RevenueChartRange>('7d');

  // Portal 3-dot Action Menu & Delete Order Confirmation State
  const [orderMenuTarget, setOrderMenuTarget] = useState<{
    order: PedidoDoc;
    anchorRect: DOMRect;
  } | null>(null);
  const orderMenuRef = useRef<HTMLDivElement | null>(null);
  const [orderMenuCoords, setOrderMenuCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const [deleteOrderTarget, setDeleteOrderTarget] = useState<PedidoDoc | null>(null);
  const [deletingOrder, setDeletingOrder] = useState(false);
  const [deleteOrderError, setDeleteOrderError] = useState<string | null>(null);

  const nowMs = Date.now();
  const currentMonthKey = useMemo(() => getBrasiliaDateParts(nowMs).monthKey, [nowMs]);
  const [specificMonthKey, setSpecificMonthKey] = useState<string>(currentMonthKey);

  const monthOptions = useMemo<CustomSelectOption<string>[]>(
    () => buildAvailableMonthOptions(pedidos, nowMs),
    [pedidos, nowMs]
  );

  // Position 3-dot Portal menu inside viewport without clipping
  useLayoutEffect(() => {
    if (!orderMenuTarget) return;
    const { anchorRect } = orderMenuTarget;
    const menuWidth = 186;
    const menuHeight = 58;
    const margin = 12;

    const left = Math.max(
      margin,
      Math.min(anchorRect.right - menuWidth, window.innerWidth - menuWidth - margin)
    );
    const fitsBelow = anchorRect.bottom + 6 + menuHeight <= window.innerHeight - margin;
    const top = fitsBelow
      ? anchorRect.bottom + 6
      : Math.max(margin, anchorRect.top - menuHeight - 6);

    setOrderMenuCoords({ top, left });
  }, [orderMenuTarget]);

  // Close 3-dot Portal menu on outside click / Escape / scroll / resize
  useEffect(() => {
    if (!orderMenuTarget) return;
    const onPointerDown = (e: MouseEvent) => {
      if (orderMenuRef.current && orderMenuRef.current.contains(e.target as Node)) return;
      setOrderMenuTarget(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOrderMenuTarget(null);
    };
    const onScrollOrResize = () => setOrderMenuTarget(null);

    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [orderMenuTarget]);

  // Escape closes delete confirmation modal
  useEffect(() => {
    if (!deleteOrderTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingOrder) {
        setDeleteOrderTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteOrderTarget, deletingOrder]);

  const handleConfirmDeleteOrder = useCallback(async () => {
    if (!deleteOrderTarget) return;
    setDeletingOrder(true);
    setDeleteOrderError(null);
    try {
      await onDeleteOrder(deleteOrderTarget.id);
      const removedCode = deleteOrderTarget.codigo;
      setDeleteOrderTarget(null);
      onNotify(`Pedido ${removedCode} excluído e faturamento recalculado.`);
    } catch {
      setDeleteOrderError(
        'Não foi possível excluir o pedido agora. Verifique sua conexão e tente novamente.'
      );
    } finally {
      setDeletingOrder(false);
    }
  }, [deleteOrderTarget, onDeleteOrder, onNotify]);

  // Metrics Computations (always excluding canceled & pending-unconfirmed orders)
  const filteredOrders = useMemo(
    () =>
      filterHistoryOrders(pedidos, {
        period: periodFilter,
        origin: originFilter,
        specificMonthKey,
        nowMs,
      }),
    [pedidos, periodFilter, originFilter, specificMonthKey, nowMs]
  );

  const kpis = useMemo(
    () => computeRevenueKPIs(pedidos, filteredOrders, nowMs),
    [pedidos, filteredOrders, nowMs]
  );

  // Split metrics reflect active period filter (regardless of origin filter so comparison is always meaningful)
  const periodOrdersAllOrigins = useMemo(
    () =>
      filterHistoryOrders(pedidos, {
        period: periodFilter,
        origin: 'todos',
        specificMonthKey,
        nowMs,
      }),
    [pedidos, periodFilter, specificMonthKey, nowMs]
  );

  const originSplit = useMemo(
    () => computeOriginSplit(periodOrdersAllOrigins),
    [periodOrdersAllOrigins]
  );

  const chartSeries = useMemo(
    () =>
      buildRevenueChartSeries(
        pedidos,
        chartRange,
        nowMs,
        originFilter,
        periodFilter === 'mes_especifico' ? specificMonthKey : undefined
      ),
    [pedidos, chartRange, nowMs, originFilter, periodFilter, specificMonthKey]
  );

  const getHistoryStatusBadge = (order: PedidoDoc) => {
    if (order.statusCozinha === 'entregue') {
      return {
        label: 'Finalizado',
        cls: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
      };
    }
    if (order.statusCozinha === 'pronto') {
      return {
        label: 'Pronto',
        cls: 'border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#0284C7] dark:text-[#38BDF8]',
      };
    }
    const meta = getKitchenStatusMeta(order.statusCozinha);
    return {
      label: meta.label,
      cls: 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300',
    };
  };

  // --- UNLOCKED DASHBOARD VIEW ---
  return (
    <div
      key="metrics-unlocked"
      data-testid="admin-metrics-dashboard"
      className="admin-tab-panel-enter flex flex-col gap-6 min-w-0"
    >
      {/* Top Bar: Title + Security Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
            Histórico & Métricas
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Faturamento em tempo real e histórico completo de pedidos confirmados e finalizados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="admin-metrics-config-pin-btn"
            onClick={onOpenConfigPin}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] hover:border-[#38BDF8] text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <PinKeyIcon className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
            <span>Configurar PIN</span>
          </button>

          <button
            type="button"
            data-testid="admin-metrics-lock-btn"
            onClick={onLock}
            className="min-h-[42px] px-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <PinLockIcon className="w-4 h-4 shrink-0" />
            <span>Bloquear</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards (grid-cols-2 lg:grid-cols-4, tabular-nums, min-w-0) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* KPI 1: Faturamento Hoje */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-4 min-w-0 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
              Faturamento Hoje
            </span>
            {kpis.hojeVsOntemPct !== null && (
              <span
                className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums shrink-0 ${
                  kpis.hojeVsOntemPct >= 0
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                }`}
              >
                {kpis.hojeVsOntemPct >= 0 ? `+${kpis.hojeVsOntemPct}%` : `${kpis.hojeVsOntemPct}%`}
              </span>
            )}
          </div>
          <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums leading-none truncate">
            {formatBRL(kpis.hojeTotal)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
            {kpis.hojePedidos === 1 ? '1 pedido' : `${kpis.hojePedidos} pedidos`}
            {kpis.hojeVsOntemPct !== null ? ' • vs. ontem' : ''}
          </p>
        </div>

        {/* KPI 2: Faturamento Ontem */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-4 min-w-0 flex flex-col justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
            Faturamento Ontem
          </span>
          <p className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums leading-none truncate">
            {formatBRL(kpis.ontemTotal)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
            {kpis.ontemPedidos === 1 ? '1 pedido' : `${kpis.ontemPedidos} pedidos`}
          </p>
        </div>

        {/* KPI 3: Esta Semana */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-4 min-w-0 flex flex-col justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
            Esta Semana
          </span>
          <p className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums leading-none truncate">
            {formatBRL(kpis.semanaTotal)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
            {kpis.semanaPedidos === 1 ? '1 pedido' : `${kpis.semanaPedidos} pedidos`}
          </p>
        </div>

        {/* KPI 4: Este Mês (+ Acumulado no Ano + Ticket Médio) */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-4 min-w-0 flex flex-col justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
            Este Mês
          </span>
          <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0284C7] dark:text-[#38BDF8] tabular-nums leading-none truncate">
            {formatBRL(kpis.mesTotal)}
          </p>
          <div className="flex flex-col gap-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="truncate">
              Ano: <strong className="text-slate-700 dark:text-slate-200">{formatBRL(kpis.anoTotal)}</strong> ({kpis.anoPedidos})
            </span>
            <span className="truncate">
              Ticket médio: <strong className="text-slate-700 dark:text-slate-200">{formatBRL(kpis.ticketMedioMes)}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Charts Section: 1. Faturamento por Período + 2. Divisão Local vs. Delivery */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Chart 1: Revenue by Period */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-4 sm:p-5 flex flex-col gap-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
                Faturamento por Período
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Toque ou passe o mouse nas barras para ver os detalhes.
              </p>
            </div>

            <div
              role="group"
              aria-label="Intervalo do gráfico de faturamento"
              className="inline-flex rounded-xl border border-slate-200 dark:border-white/12 bg-slate-100/90 dark:bg-[#0B1220] p-1 gap-1"
            >
              {(
                [
                  { id: '7d', label: '7 dias' },
                  { id: 'mes', label: 'Dias do mês' },
                  { id: 'ano', label: 'Meses do ano' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setChartRange(opt.id)}
                  className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    chartRange === opt.id
                      ? 'bg-[#FF5A00] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <RevenueBarChart series={chartSeries} range={chartRange} />
        </div>

        {/* Chart 2: Local vs. Delivery Split */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
          <div>
            <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Local vs. Delivery
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Participação no período selecionado abaixo.
            </p>
          </div>

          <div className="h-60 sm:h-72 w-full min-w-0 flex flex-col justify-center">
            {originSplit.grandTotal <= 0 ? (
              <div className="h-full rounded-xl border border-dashed border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B1220] flex flex-col items-center justify-center px-4 text-center">
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Sem divisão no período
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Pedidos de Mesas e Delivery aparecerão comparados aqui.
                </p>
              </div>
            ) : (
              <div
                key={`split-${periodFilter}-${specificMonthKey}-${originSplit.grandTotal}`}
                className="flex flex-col gap-5"
              >
                {/* Combined Stacked Ratio Bar */}
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-2">
                    <span className="text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                      Mesas {originSplit.localPct}%
                    </span>
                    <span className="text-[#0284C7] dark:text-[#38BDF8] tabular-nums">
                      Delivery {originSplit.deliveryPct}%
                    </span>
                  </div>
                  <div className="w-full h-3.5 rounded-full bg-slate-100 dark:bg-[#1B2436] overflow-hidden flex">
                    {originSplit.localPct > 0 && (
                      <div
                        style={{ width: `${originSplit.localPct}%` }}
                        className="h-full bg-[#FF5A00] metrics-bar-grow-x"
                      />
                    )}
                    {originSplit.deliveryPct > 0 && (
                      <div
                        style={{ width: `${originSplit.deliveryPct}%` }}
                        className="h-full bg-[#38BDF8] metrics-bar-grow-x"
                      />
                    )}
                  </div>
                </div>

                {/* Local (Mesas) Breakdown */}
                <div className="rounded-xl border border-slate-100 dark:border-white/[0.07] bg-slate-50/70 dark:bg-[#0B1220] p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#FF5A00] shrink-0" />
                      Local (Mesas)
                    </span>
                    <span className="text-sm font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                      {formatBRL(originSplit.localTotal)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                    <div
                      style={{ width: `${originSplit.localPct}%` }}
                      className="h-full rounded-full bg-[#FF5A00] metrics-bar-grow-x"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {originSplit.localCount === 1
                      ? '1 pedido'
                      : `${originSplit.localCount} pedidos`}{' '}
                    • {originSplit.localPct}% do faturamento
                  </p>
                </div>

                {/* Delivery Breakdown */}
                <div className="rounded-xl border border-slate-100 dark:border-white/[0.07] bg-slate-50/70 dark:bg-[#0B1220] p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] shrink-0" />
                      Delivery
                    </span>
                    <span className="text-sm font-extrabold text-[#0284C7] dark:text-[#38BDF8] tabular-nums">
                      {formatBRL(originSplit.deliveryTotal)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                    <div
                      style={{ width: `${originSplit.deliveryPct}%` }}
                      className="h-full rounded-full bg-[#38BDF8] metrics-bar-grow-x"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {originSplit.deliveryCount === 1
                      ? '1 pedido'
                      : `${originSplit.deliveryCount} pedidos`}{' '}
                    • {originSplit.deliveryPct}% do faturamento
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full Order History Section */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-4 sm:p-5 flex flex-col gap-4 min-w-0">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Histórico Completo de Pedidos
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {kpis.totalPedidosPeriodo === 1
                ? '1 pedido no filtro'
                : `${kpis.totalPedidosPeriodo} pedidos no filtro`}{' '}
              • Total: <strong className="text-slate-800 dark:text-slate-100">{formatBRL(kpis.faturamentoPeriodo)}</strong>
              {kpis.totalPedidosPeriodo > 0 && (
                <>
                  {' '}
                  • Ticket médio:{' '}
                  <strong className="text-slate-800 dark:text-slate-100">
                    {formatBRL(kpis.ticketMedioPeriodo)}
                  </strong>
                </>
              )}
            </p>
          </div>

          {/* CustomSelect Filters (Portal z-[80], zero native <select>) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-end gap-2.5">
            <div className="w-full lg:w-48">
              <CustomSelect
                id="metrics-period-filter"
                label="Período"
                value={periodFilter}
                options={PERIOD_OPTIONS}
                onChange={setPeriodFilter}
              />
            </div>

            {periodFilter === 'mes_especifico' && (
              <div className="w-full lg:w-52">
                <CustomSelect
                  id="metrics-month-filter"
                  label="Mês / Ano"
                  value={specificMonthKey}
                  options={monthOptions}
                  onChange={setSpecificMonthKey}
                />
              </div>
            )}

            <div className="w-full lg:w-44">
              <CustomSelect
                id="metrics-origin-filter"
                label="Origem"
                value={originFilter}
                options={ORIGIN_OPTIONS}
                onChange={setOriginFilter}
              />
            </div>
          </div>
        </div>

        {/* History List */}
        {loadingPedidos ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Carregando histórico de pedidos...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B1220] py-10 px-4 text-center">
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              Nenhum pedido encontrado neste filtro
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Pedidos cancelados não entram no histórico financeiro. Tente selecionar outro período ou origem.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (< 640px, zero horizontal scroll) */}
            <div className="flex flex-col gap-2.5 sm:hidden">
              {filteredOrders.map((order) => {
                const badge = getHistoryStatusBadge(order);
                const isLocal = order.tipo === 'local';
                return (
                  <article
                    key={order.id}
                    className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B1220] p-3.5 flex flex-col gap-2 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatOrderHistoryDateTimeBR(order.createdAtMs)}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {order.codigo}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                              isLocal
                                ? 'border-[#FF5A00]/40 bg-[#FF5A00]/12 text-[#EA580C] dark:text-[#FF5A00]'
                                : 'border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#0284C7] dark:text-[#38BDF8]'
                            }`}
                          >
                            {getOriginLabel(order)}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 -mr-1 -mt-1">
                        <span className="text-base font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                          {formatBRL(order.total)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Ações do pedido ${order.codigo}`}
                          aria-haspopup="menu"
                          aria-expanded={orderMenuTarget?.order.id === order.id}
                          onClick={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            setOrderMenuTarget((prev) =>
                              prev?.order.id === order.id
                                ? null
                                : { order, anchorRect: rect }
                            );
                          }}
                          className="w-11 h-11 rounded-xl inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
                        >
                          <MoreVertical className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {order.clienteNome && order.clienteNome !== order.mesaNome && (
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                        Cliente: {order.clienteNome}
                      </p>
                    )}

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug break-words">
                      {order.itens
                        .map(
                          (it) =>
                            `${it.quantity}x ${it.name}${it.variantLabel ? ` (${it.variantLabel})` : ''}`
                        )
                        .join(' • ')}
                    </p>
                  </article>
                );
              })}
            </div>

            {/* Desktop / Tablet Clean Rows (>= 640px) */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3">Data / Hora</th>
                    <th className="py-2.5 px-3">Origem</th>
                    <th className="py-2.5 px-3">Itens & Cliente</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Valor</th>
                    <th className="py-2.5 pl-2 text-right w-12">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-sm">
                  {filteredOrders.map((order) => {
                    const badge = getHistoryStatusBadge(order);
                    const isLocal = order.tipo === 'local';
                    return (
                      <tr
                        key={order.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <td className="py-3 pr-3 whitespace-nowrap align-top">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums block">
                            {formatOrderHistoryDateTimeBR(order.createdAtMs)}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                            {order.codigo}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap align-top">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold ${
                              isLocal
                                ? 'border-[#FF5A00]/40 bg-[#FF5A00]/12 text-[#EA580C] dark:text-[#FF5A00]'
                                : 'border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#0284C7] dark:text-[#38BDF8]'
                            }`}
                          >
                            {getOriginLabel(order)}
                          </span>
                        </td>
                        <td className="py-3 px-3 align-top max-w-md">
                          {order.clienteNome && order.clienteNome !== order.mesaNome && (
                            <p className="text-xs font-bold text-slate-900 dark:text-white mb-0.5">
                              {order.clienteNome}
                            </p>
                          )}
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                            {order.itens
                              .map(
                                (it) =>
                                  `${it.quantity}x ${it.name}${it.variantLabel ? ` (${it.variantLabel})` : ''}`
                              )
                              .join(' • ')}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap align-top">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap align-top">
                          <span className="font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                            {formatBRL(order.total)}
                          </span>
                        </td>
                        <td className="py-2 pl-2 text-right whitespace-nowrap align-top">
                          <button
                            type="button"
                            aria-label={`Ações do pedido ${order.codigo}`}
                            aria-haspopup="menu"
                            aria-expanded={orderMenuTarget?.order.id === order.id}
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              setOrderMenuTarget((prev) =>
                                prev?.order.id === order.id
                                  ? null
                                  : { order, anchorRect: rect }
                              );
                            }}
                            className="min-h-[40px] min-w-[40px] rounded-xl inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Floating 3-Dot Action Menu via React Portal (z-[80], never clipped) */}
      {orderMenuTarget &&
        createPortal(
          <div
            ref={orderMenuRef}
            role="menu"
            aria-label={`Menu do pedido ${orderMenuTarget.order.codigo}`}
            style={{ top: orderMenuCoords.top, left: orderMenuCoords.left }}
            className="fixed z-[80] w-[186px] rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] shadow-2xl p-1.5"
          >
            <button
              type="button"
              role="menuitem"
              data-testid="history-menu-delete-order"
              onClick={() => {
                const target = orderMenuTarget.order;
                setOrderMenuTarget(null);
                setDeleteOrderError(null);
                setDeleteOrderTarget(target);
              }}
              className="w-full min-h-[42px] px-3 rounded-xl text-left text-xs sm:text-sm font-bold text-red-500 dark:text-red-400 hover:bg-red-500/15 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Excluir pedido</span>
            </button>
          </div>,
          document.body
        )}

      {/* Lightweight Delete Order Confirmation Modal */}
      {deleteOrderTarget &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar exclusão do pedido"
            data-testid="history-delete-order-modal"
            className="fixed inset-0 z-[82] flex items-center justify-center p-4"
          >
            <div
              onClick={() => !deletingOrder && setDeleteOrderTarget(null)}
              aria-hidden="true"
              className="fixed inset-0 bg-slate-950/80"
            />
            <div className="sheet-panel-enter relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] shadow-2xl flex flex-col overflow-hidden duration-150 sm:duration-[110ms]">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white">
                  Excluir pedido?
                </h3>
                <button
                  type="button"
                  disabled={deletingOrder}
                  onClick={() => setDeleteOrderTarget(null)}
                  aria-label="Fechar"
                  className="w-10 h-10 rounded-xl border border-slate-200 dark:border-white/12 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0 disabled:opacity-60"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 flex flex-col gap-4">
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Deseja excluir permanentemente o pedido{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {deleteOrderTarget.codigo}
                  </strong>{' '}
                  ({getOriginLabel(deleteOrderTarget)} •{' '}
                  <strong className="text-[#EA580C] dark:text-[#FF5A00]">
                    {formatBRL(deleteOrderTarget.total)}
                  </strong>
                  )?
                </p>

                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-red-700 dark:text-red-300 leading-relaxed">
                  Esta ação não pode ser desfeita e removerá automaticamente este valor do faturamento e dos gráficos.
                </div>

                {deleteOrderError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
                  >
                    {deleteOrderError}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={deletingOrder}
                    onClick={() => setDeleteOrderTarget(null)}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-60"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={deletingOrder}
                    data-testid="history-confirm-delete-order-btn"
                    onClick={() => void handleConfirmDeleteOrder()}
                    className="min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-md shadow-red-600/25 transition-colors cursor-pointer"
                  >
                    {deletingOrder ? 'Excluindo...' : 'Sim, excluir'}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
});
