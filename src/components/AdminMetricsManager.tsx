import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  User,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useAdminPin } from '../hooks/useAdminPin';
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
  DEFAULT_ADMIN_PIN,
  filterHistoryOrders,
  formatOrderHistoryDateTimeBR,
  getBrasiliaDateParts,
  isValidPinFormat,
  MetricsOriginFilter,
  MetricsPeriodFilter,
  OWNER_RECOVERY_EMAIL,
  RevenueChartPoint,
  RevenueChartRange,
  sanitizePinInput,
} from '../utils/metricsLogic';
import { translateAuthError } from '../utils/promotionsLogic';
import { CloseIcon } from './BrandGraphics';
import { CustomSelect, CustomSelectOption } from './CustomSelect';

interface AdminMetricsManagerProps {
  user: User;
  pedidos: PedidoDoc[];
  loadingPedidos: boolean;
  isUnlocked: boolean;
  onUnlock: () => void;
  onLock: () => void;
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

function LockIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function KeyIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="7.5" cy="15.5" r="5.5" />
      <path d="m21 2-9.6 9.6" />
      <path d="m15.5 7.5 3 3L22 7l-3-3" />
    </svg>
  );
}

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
  user,
  pedidos,
  loadingPedidos,
  isUnlocked,
  onUnlock,
  onLock,
  onNotify,
}: AdminMetricsManagerProps) {
  const {
    loadingPin,
    checkPin,
    saveNewPin,
    resetPinToDefault,
    requestEmailRecoveryCode,
    verifyRecoveryCodeAndResetPin,
    hasActiveRecoveryCode,
  } = useAdminPin(Boolean(user));

  // PIN Lock Form State
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  // Recovery Modal / View State ("Esqueci meu PIN")
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [masterPassword, setMasterPassword] = useState('');
  const [recoveryNewPin, setRecoveryNewPin] = useState('');
  const [recoveryConfirmPin, setRecoveryConfirmPin] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoveryInfo, setRecoveryInfo] = useState<string | null>(null);

  const [emailCodeBusy, setEmailCodeBusy] = useState(false);
  const [emailCodeSentInfo, setEmailCodeSentInfo] = useState<string | null>(null);
  const [emailCodeInput, setEmailCodeInput] = useState('');
  const [codeNewPin, setCodeNewPin] = useState('');
  const [codeConfirmPin, setCodeConfirmPin] = useState('');
  const [resetEmailSending, setResetEmailSending] = useState(false);

  // Configure PIN Modal (inside unlocked tab)
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmNewPinInput, setConfirmNewPinInput] = useState('');
  const [configBusy, setConfigBusy] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [confirmRestoreDefault, setConfirmRestoreDefault] = useState(false);

  // Dashboard Filters & Chart Range
  const [periodFilter, setPeriodFilter] = useState<MetricsPeriodFilter>('mes');
  const [originFilter, setOriginFilter] = useState<MetricsOriginFilter>('todos');
  const [chartRange, setChartRange] = useState<RevenueChartRange>('7d');

  const nowMs = Date.now();
  const currentMonthKey = useMemo(() => getBrasiliaDateParts(nowMs).monthKey, [nowMs]);
  const [specificMonthKey, setSpecificMonthKey] = useState<string>(currentMonthKey);

  const monthOptions = useMemo<CustomSelectOption<string>[]>(
    () => buildAvailableMonthOptions(pedidos, nowMs),
    [pedidos, nowMs]
  );

  // Escape closes modals
  useEffect(() => {
    if (!configModalOpen && !recoveryOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (configModalOpen && !configBusy) setConfigModalOpen(false);
      else if (recoveryOpen && !recoveryBusy && !emailCodeBusy) setRecoveryOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [configModalOpen, configBusy, recoveryOpen, recoveryBusy, emailCodeBusy]);

  const handleUnlockSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!isValidPinFormat(pinInput)) {
        setPinError('Digite os 4 números do seu PIN.');
        return;
      }
      if (!checkPin(pinInput)) {
        setPinError('PIN incorreto. Tente novamente ou clique em "Esqueci meu PIN".');
        setPinInput('');
        return;
      }
      setPinError(null);
      setPinInput('');
      onUnlock();
    },
    [pinInput, checkPin, onUnlock]
  );

  const openRecovery = useCallback(() => {
    setRecoveryError(null);
    setRecoveryInfo(null);
    setEmailCodeSentInfo(null);
    setMasterPassword('');
    setRecoveryNewPin('');
    setRecoveryConfirmPin('');
    setEmailCodeInput('');
    setCodeNewPin('');
    setCodeConfirmPin('');
    setRecoveryOpen(true);
  }, []);

  const handleReauthAndResetPin = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setRecoveryError(null);
      setRecoveryInfo(null);

      const accountEmail = user.email || OWNER_RECOVERY_EMAIL;
      if (!masterPassword.trim()) {
        setRecoveryError('Digite a senha mestre da conta para confirmar sua identidade.');
        return;
      }
      if (!isValidPinFormat(recoveryNewPin)) {
        setRecoveryError('O novo PIN precisa ter exatamente 4 números.');
        return;
      }
      if (recoveryNewPin !== recoveryConfirmPin) {
        setRecoveryError('A confirmação do novo PIN não confere.');
        return;
      }

      setRecoveryBusy(true);
      try {
        const credential = EmailAuthProvider.credential(
          accountEmail,
          masterPassword
        );
        await reauthenticateWithCredential(user, credential);
        await saveNewPin(recoveryNewPin);
        setRecoveryOpen(false);
        setMasterPassword('');
        setRecoveryNewPin('');
        setRecoveryConfirmPin('');
        onUnlock();
        onNotify('PIN redefinido com sucesso e aba desbloqueada!');
      } catch (err) {
        setRecoveryError(translateAuthError(err));
      } finally {
        setRecoveryBusy(false);
      }
    },
    [
      user,
      masterPassword,
      recoveryNewPin,
      recoveryConfirmPin,
      saveNewPin,
      onUnlock,
      onNotify,
    ]
  );

  const handleSendFirebasePasswordReset = useCallback(async () => {
    setResetEmailSending(true);
    setRecoveryError(null);
    setRecoveryInfo(null);
    try {
      await sendPasswordResetEmail(auth, OWNER_RECOVERY_EMAIL);
      setRecoveryInfo(
        `E-mail oficial de redefinição de senha enviado para ${OWNER_RECOVERY_EMAIL}.`
      );
    } catch (err) {
      setRecoveryError(translateAuthError(err));
    } finally {
      setResetEmailSending(false);
    }
  }, []);

  const handleRequestEmailCode = useCallback(async () => {
    setEmailCodeBusy(true);
    setRecoveryError(null);
    setEmailCodeSentInfo(null);
    try {
      const result = await requestEmailRecoveryCode();
      setEmailCodeSentInfo(result.message);
    } catch {
      setRecoveryError(
        'Não foi possível gerar o código agora. Use a confirmação pela senha da conta acima.'
      );
    } finally {
      setEmailCodeBusy(false);
    }
  }, [requestEmailRecoveryCode]);

  const handleVerifyEmailCodeSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setRecoveryError(null);
      if (!isValidPinFormat(codeNewPin)) {
        setRecoveryError('O novo PIN precisa ter exatamente 4 números.');
        return;
      }
      if (codeNewPin !== codeConfirmPin) {
        setRecoveryError('A confirmação do novo PIN não confere.');
        return;
      }
      setRecoveryBusy(true);
      try {
        await verifyRecoveryCodeAndResetPin(emailCodeInput, codeNewPin);
        setRecoveryOpen(false);
        onUnlock();
        onNotify('PIN redefinido pelo código temporário!');
      } catch (err) {
        setRecoveryError(
          err instanceof Error
            ? err.message
            : 'Não foi possível validar o código agora.'
        );
      } finally {
        setRecoveryBusy(false);
      }
    },
    [
      codeNewPin,
      codeConfirmPin,
      emailCodeInput,
      verifyRecoveryCodeAndResetPin,
      onUnlock,
      onNotify,
    ]
  );

  const openConfigModal = useCallback(() => {
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmNewPinInput('');
    setConfigError(null);
    setConfirmRestoreDefault(false);
    setConfigModalOpen(true);
  }, []);

  const handleChangePinSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setConfigError(null);
      if (!checkPin(currentPinInput)) {
        setConfigError('O PIN atual informado está incorreto.');
        return;
      }
      if (!isValidPinFormat(newPinInput)) {
        setConfigError('O novo PIN precisa ter exatamente 4 números.');
        return;
      }
      if (newPinInput !== confirmNewPinInput) {
        setConfigError('A confirmação do novo PIN não confere.');
        return;
      }

      setConfigBusy(true);
      try {
        await saveNewPin(newPinInput);
        setConfigModalOpen(false);
        onNotify('PIN de segurança alterado com sucesso.');
      } catch {
        setConfigError('Não foi possível salvar o novo PIN no Firestore agora.');
      } finally {
        setConfigBusy(false);
      }
    },
    [currentPinInput, newPinInput, confirmNewPinInput, checkPin, saveNewPin, onNotify]
  );

  const handleRestoreDefaultPin = useCallback(async () => {
    setConfigBusy(true);
    setConfigError(null);
    try {
      await resetPinToDefault();
      setConfirmRestoreDefault(false);
      setConfigModalOpen(false);
      onNotify(`PIN restaurado para o padrão (${DEFAULT_ADMIN_PIN}).`);
    } catch {
      setConfigError('Não foi possível restaurar o PIN padrão agora.');
    } finally {
      setConfigBusy(false);
    }
  }, [resetPinToDefault, onNotify]);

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

  // --- LOCKED VIEW (PIN GATE) ---
  if (!isUnlocked) {
    return (
      <div
        key="metrics-locked"
        data-testid="admin-metrics-pin-gate"
        className="admin-tab-panel-enter py-4 sm:py-8 flex items-center justify-center"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-6 sm:p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            <span className="w-12 h-12 rounded-2xl border border-[#FF5A00]/35 bg-[#FF5A00]/12 text-[#EA580C] dark:text-[#FF5A00] inline-flex items-center justify-center">
              <LockIcon className="w-5 h-5" />
            </span>
            <h2 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Histórico & Métricas
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Acesso exclusivo do dono. Informe o PIN de 4 dígitos para visualizar o faturamento.
            </p>
          </div>

          <form onSubmit={handleUnlockSubmit} className="mt-6 flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="admin-metrics-pin-input"
                className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
              >
                PIN de 4 dígitos
              </label>
              <input
                id="admin-metrics-pin-input"
                data-testid="admin-metrics-pin-input"
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoComplete="off"
                autoFocus
                value={pinInput}
                onChange={(e) => {
                  setPinInput(sanitizePinInput(e.target.value));
                  if (pinError) setPinError(null);
                }}
                placeholder="••••"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.5em] font-bold text-base sm:text-sm text-slate-900 dark:text-white placeholder:tracking-widest placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
              />
            </div>

            {pinError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
              >
                {pinError}
              </div>
            )}

            <button
              type="submit"
              disabled={loadingPin}
              data-testid="admin-metrics-unlock-btn"
              className="w-full min-h-[48px] rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold tracking-wide shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
            >
              {loadingPin ? 'Verificando...' : 'Desbloquear'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-white/[0.06] flex justify-center">
            <button
              type="button"
              data-testid="admin-metrics-forgot-pin-btn"
              onClick={openRecovery}
              className="min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              Esqueci meu PIN
            </button>
          </div>
        </div>

        {/* Recovery Modal ("Esqueci meu PIN" linked to arconburguer@gmail.com) */}
        {recoveryOpen &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Recuperar PIN de acesso"
              className="fixed inset-0 z-[76] flex items-center justify-center p-4"
            >
              <div
                onClick={() => !recoveryBusy && !emailCodeBusy && setRecoveryOpen(false)}
                aria-hidden="true"
                className="fixed inset-0 bg-slate-950/80"
              />
              <div className="sheet-panel-enter relative z-10 w-full max-w-md max-h-[90dvh] rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] shadow-2xl flex flex-col overflow-hidden">
                <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white">
                      Recuperar PIN
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Vinculado a {OWNER_RECOVERY_EMAIL}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={recoveryBusy || emailCodeBusy}
                    onClick={() => setRecoveryOpen(false)}
                    aria-label="Fechar"
                    className="w-10 h-10 rounded-xl border border-slate-200 dark:border-white/12 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 flex flex-col gap-5">
                  {recoveryError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
                    >
                      {recoveryError}
                    </div>
                  )}

                  {recoveryInfo && (
                    <div
                      role="status"
                      className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300"
                    >
                      {recoveryInfo}
                    </div>
                  )}

                  {/* Option 1: Instant Reset via Firebase Auth Master Password */}
                  <form
                    onSubmit={handleReauthAndResetPin}
                    className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B1220] p-4 flex flex-col gap-3"
                    noValidate
                  >
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        1. Redefinir agora com a senha da conta
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Confirme a senha mestre de <strong>{user.email || OWNER_RECOVERY_EMAIL}</strong> para criar um novo PIN imediatamente.
                      </p>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="recovery-master-pass"
                        className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                      >
                        Senha da conta admin
                      </label>
                      <input
                        id="recovery-master-pass"
                        type="password"
                        autoComplete="current-password"
                        value={masterPassword}
                        onChange={(e) => setMasterPassword(e.target.value)}
                        placeholder="Digite a senha do login"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="recovery-new-pin"
                          className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                        >
                          Novo PIN
                        </label>
                        <input
                          id="recovery-new-pin"
                          type="password"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={4}
                          value={recoveryNewPin}
                          onChange={(e) => setRecoveryNewPin(sanitizePinInput(e.target.value))}
                          placeholder="4 dígitos"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-widest text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="recovery-confirm-pin"
                          className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                        >
                          Confirmar
                        </label>
                        <input
                          id="recovery-confirm-pin"
                          type="password"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={4}
                          value={recoveryConfirmPin}
                          onChange={(e) =>
                            setRecoveryConfirmPin(sanitizePinInput(e.target.value))
                          }
                          placeholder="Repita"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-widest text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={recoveryBusy}
                      className="min-h-[44px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                    >
                      {recoveryBusy ? 'Validando...' : 'Confirmar senha e salvar novo PIN'}
                    </button>

                    <button
                      type="button"
                      disabled={resetEmailSending}
                      onClick={() => void handleSendFirebasePasswordReset()}
                      className="text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:underline text-left cursor-pointer disabled:opacity-60"
                    >
                      {resetEmailSending
                        ? 'Enviando e-mail do Firebase...'
                        : `Esqueceu também a senha? Enviar link oficial do Firebase para ${OWNER_RECOVERY_EMAIL}`}
                    </button>
                  </form>

                  {/* Option 2: Temporary 6-digit recovery code via /api/recuperar-pin */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B1220] p-4 flex flex-col gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        2. Código temporário por e-mail
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Gera um código de 6 dígitos (válido por 15 min) e solicita o envio para{' '}
                        <strong>{OWNER_RECOVERY_EMAIL}</strong>.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={emailCodeBusy}
                      onClick={() => void handleRequestEmailCode()}
                      className="min-h-[42px] px-4 rounded-xl border border-[#38BDF8]/45 bg-[#38BDF8]/12 hover:bg-[#38BDF8]/20 text-xs sm:text-sm font-bold text-[#0284C7] dark:text-[#38BDF8] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {emailCodeBusy
                        ? 'Enviando código...'
                        : `Enviar código para ${OWNER_RECOVERY_EMAIL}`}
                    </button>

                    {emailCodeSentInfo && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {emailCodeSentInfo}
                      </p>
                    )}

                    {(hasActiveRecoveryCode || emailCodeSentInfo) && (
                      <form
                        onSubmit={handleVerifyEmailCodeSubmit}
                        className="pt-2 border-t border-slate-200 dark:border-white/10 flex flex-col gap-2.5"
                        noValidate
                      >
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={6}
                          value={emailCodeInput}
                          onChange={(e) =>
                            setEmailCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          placeholder="Código de 6 dígitos"
                          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.35em] text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="password"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={4}
                            value={codeNewPin}
                            onChange={(e) =>
                              setCodeNewPin(sanitizePinInput(e.target.value))
                            }
                            placeholder="Novo PIN"
                            className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-widest text-base sm:text-sm text-slate-900 dark:text-white"
                          />
                          <input
                            type="password"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={4}
                            value={codeConfirmPin}
                            onChange={(e) =>
                              setCodeConfirmPin(sanitizePinInput(e.target.value))
                            }
                            placeholder="Confirmar"
                            className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-widest text-base sm:text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={recoveryBusy}
                          className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          Validar código e salvar PIN
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )}
      </div>
    );
  }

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
            onClick={openConfigModal}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] hover:border-[#38BDF8] text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <KeyIcon className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
            <span>Configurar PIN</span>
          </button>

          <button
            type="button"
            data-testid="admin-metrics-lock-btn"
            onClick={onLock}
            className="min-h-[42px] px-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LockIcon className="w-4 h-4 shrink-0" />
            <span>Bloquear aba</span>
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
                      <span className="text-base font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums shrink-0">
                        {formatBRL(order.total)}
                      </span>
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
                    <th className="py-2.5 pl-3 text-right">Valor</th>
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
                        <td className="py-3 pl-3 text-right whitespace-nowrap align-top">
                          <span className="font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                            {formatBRL(order.total)}
                          </span>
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

      {/* Modal: Configurar PIN (Alterar ou Restaurar para 8787) */}
      {configModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Configurar PIN de segurança"
            className="fixed inset-0 z-[76] flex items-center justify-center p-4"
          >
            <div
              onClick={() => !configBusy && setConfigModalOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 bg-slate-950/80"
            />
            <div className="sheet-panel-enter relative z-10 w-full max-w-md max-h-[90dvh] rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] shadow-2xl flex flex-col overflow-hidden duration-150 sm:duration-[110ms]">
              <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white">
                    Configurar PIN
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Altere seu código de 4 dígitos ou restaure para o padrão.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={configBusy}
                  onClick={() => setConfigModalOpen(false)}
                  aria-label="Fechar"
                  className="w-10 h-10 rounded-xl border border-slate-200 dark:border-white/12 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 flex flex-col gap-5">
                {configError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
                  >
                    {configError}
                  </div>
                )}

                {/* 1. Change PIN Form */}
                <form
                  onSubmit={handleChangePinSubmit}
                  className="flex flex-col gap-3"
                  noValidate
                >
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Alterar PIN atual
                  </h4>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="config-current-pin"
                      className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      PIN atual
                    </label>
                    <input
                      id="config-current-pin"
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={4}
                      value={currentPinInput}
                      onChange={(e) =>
                        setCurrentPinInput(sanitizePinInput(e.target.value))
                      }
                      placeholder="••••"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.45em] font-bold text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="config-new-pin"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Novo PIN (4 dígitos)
                      </label>
                      <input
                        id="config-new-pin"
                        type="password"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={4}
                        value={newPinInput}
                        onChange={(e) =>
                          setNewPinInput(sanitizePinInput(e.target.value))
                        }
                        placeholder="••••"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.4em] font-bold text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="config-confirm-pin"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Confirmar novo PIN
                      </label>
                      <input
                        id="config-confirm-pin"
                        type="password"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={4}
                        value={confirmNewPinInput}
                        onChange={(e) =>
                          setConfirmNewPinInput(sanitizePinInput(e.target.value))
                        }
                        placeholder="••••"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.4em] font-bold text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={configBusy}
                    className="mt-1 min-h-[44px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
                  >
                    {configBusy ? 'Salvando...' : 'Salvar novo PIN'}
                  </button>
                </form>

                {/* 2. Restore Default PIN (8787) */}
                <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex flex-col gap-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Restaurar PIN padrão
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Redefine o código de desbloqueio da aba no Firestore para o padrão inicial{' '}
                    <strong>{DEFAULT_ADMIN_PIN}</strong>.
                  </p>

                  {!confirmRestoreDefault ? (
                    <button
                      type="button"
                      disabled={configBusy}
                      onClick={() => setConfirmRestoreDefault(true)}
                      className="min-h-[42px] px-4 rounded-xl border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                    >
                      Restaurar para o padrão ({DEFAULT_ADMIN_PIN})
                    </button>
                  ) : (
                    <div className="rounded-xl border border-amber-500/45 bg-amber-500/10 p-3 flex flex-col gap-2.5">
                      <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                        Confirmar restauração do PIN para {DEFAULT_ADMIN_PIN}?
                      </p>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={configBusy}
                          onClick={() => setConfirmRestoreDefault(false)}
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={configBusy}
                          onClick={() => void handleRestoreDefaultPin()}
                          className="min-h-[38px] px-3.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          {configBusy ? 'Restaurando...' : 'Sim, restaurar'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
});
