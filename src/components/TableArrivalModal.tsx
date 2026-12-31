import React, { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatBRL } from '../utils/catalogLogic';
import {
  formatCountdownMMSS,
  getRemainingEditSeconds,
  MesaDoc,
} from '../utils/comandasLogic';
import { CheckIcon, CloseIcon } from './BrandGraphics';

export interface RecentTableOrderSession {
  pedidoId: string;
  codigo: string;
  createdAtMs: number;
  mesaId: string;
  mesaNome: string;
  total: number;
  editRequested: boolean;
}

interface TableArrivalModalProps {
  isOpen: boolean;
  loading: boolean;
  mesa: MesaDoc | null;
  onConfirm: (mesa: MesaDoc) => void;
  onDecline: () => void;
}

export const TableArrivalModal = memo(function TableArrivalModal({
  isOpen,
  loading,
  mesa,
  onConfirm,
  onDecline,
}: TableArrivalModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDecline();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onDecline]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirmação de mesa"
      data-testid="table-arrival-modal"
      className="fixed inset-0 z-[78] flex items-center justify-center p-4"
    >
      <div
        onClick={onDecline}
        aria-hidden="true"
        className="fixed inset-0 bg-slate-950/75"
      />

      <div className="sheet-panel-enter relative z-10 w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] card-brasa-gelo p-6 shadow-2xl text-center">
        {loading ? (
          <div className="py-4 flex flex-col items-center gap-3">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Identificando sua mesa...
            </p>
            <button
              type="button"
              onClick={onDecline}
              className="min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        ) : mesa ? (
          <>
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#FF5A00]/15 border border-[#FF5A00]/35 text-[#FF5A00] inline-flex items-center justify-center">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-6 h-6"
                aria-hidden="true"
              >
                <path d="M3 7h18" />
                <path d="M5 7v11" />
                <path d="M19 7v11" />
                <path d="M8 12h8" />
              </svg>
            </div>

            <h2 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white leading-tight">
              Você está na {mesa.nome}?
            </h2>

            {mesa.tipo === 'conjunta' && mesa.mesasOriginaisNomes.length > 0 && (
              <p className="mt-1.5 text-xs font-medium text-[#0284C7] dark:text-[#38BDF8]">
                Mesas conectadas: {mesa.mesasOriginaisNomes.join(' + ')}
              </p>
            )}

            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Confirme para enviar seus pedidos diretamente para a cozinha vinculados à sua mesa.
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                data-testid="table-confirm-yes"
                onClick={() => onConfirm(mesa)}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-sm font-bold shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
              >
                Sim, estou aqui
              </button>
              <button
                type="button"
                data-testid="table-confirm-no"
                onClick={onDecline}
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-slate-700 dark:text-slate-200 text-sm font-semibold hover:border-slate-400 transition-colors cursor-pointer"
              >
                Não
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="font-display text-2xl font-extrabold uppercase text-slate-900 dark:text-white">
              Mesa não encontrada
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Este QR Code ou link de mesa não está mais ativo. Você pode continuar navegando normalmente pelo cardápio.
            </p>
            <button
              type="button"
              onClick={onDecline}
              className="mt-5 w-full min-h-[46px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-sm font-bold transition-colors cursor-pointer"
            >
              Continuar no Cardápio
            </button>
          </>
        )}
      </div>
    </div>,
    document.body
  );
});

interface ActiveTableBarProps {
  activeTable: MesaDoc;
  recentOrder: RecentTableOrderSession | null;
  onExitTable: () => void;
  onRequestOrderEdit: (pedidoId: string) => Promise<void>;
  onDismissRecentOrder: () => void;
}

export const ActiveTableBar = memo(function ActiveTableBar({
  activeTable,
  recentOrder,
  onExitTable,
  onRequestOrderEdit,
  onDismissRecentOrder,
}: ActiveTableBarProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [requestingEdit, setRequestingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const remainingSeconds = recentOrder
    ? getRemainingEditSeconds(recentOrder.createdAtMs, nowMs)
    : 0;

  useEffect(() => {
    if (!recentOrder || recentOrder.editRequested) return;
    if (getRemainingEditSeconds(recentOrder.createdAtMs, Date.now()) <= 0) return;

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recentOrder]);

  const handleRequestEdit = async () => {
    if (!recentOrder || requestingEdit || recentOrder.editRequested) return;
    setRequestingEdit(true);
    setEditError(null);
    try {
      await onRequestOrderEdit(recentOrder.pedidoId);
    } catch {
      setEditError('Não foi possível avisar a equipe agora. Chame o garçom ou tente novamente.');
    } finally {
      setRequestingEdit(false);
    }
  };

  return (
    <div
      data-testid="active-table-bar"
      className="relative z-20 max-w-5xl mx-auto px-4 sm:px-6 pt-[calc(4.75rem+env(safe-area-inset-top))] pb-1 flex flex-col gap-2.5"
    >
      {/* Discreet Active Table Strip */}
      <div className="rounded-2xl border border-[#FF5A00]/40 bg-[#FF5A00]/10 dark:bg-[#111827]/95 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 animate-status-dot" />
          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
            Pedido na <span className="text-[#EA580C] dark:text-[#FF5A00]">{activeTable.nome}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onExitTable}
          className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-white/15 bg-white/80 dark:bg-[#1B2436] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF5A00] transition-colors cursor-pointer"
        >
          Sair da mesa
        </button>
      </div>

      {/* 5-Minute Order Modification Card */}
      {recentOrder && (remainingSeconds > 0 || recentOrder.editRequested) && (
        <div
          data-testid="table-order-edit-card"
          className={`rounded-2xl border px-4 py-3.5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            recentOrder.editRequested
              ? 'border-emerald-500/40 bg-emerald-500/10 dark:bg-emerald-950/35'
              : 'border-amber-500/45 bg-amber-500/10 dark:bg-[#111827]/95'
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                Pedido {recentOrder.codigo} enviado ({formatBRL(recentOrder.total)})
              </span>
              {!recentOrder.editRequested && (
                <span
                  data-testid="table-edit-countdown"
                  className="inline-flex items-center rounded-full border border-amber-500/50 bg-amber-500/15 px-2.5 py-0.5 text-xs font-extrabold text-amber-800 dark:text-amber-300 tabular-nums"
                >
                  {formatCountdownMMSS(remainingSeconds)}
                </span>
              )}
            </div>

            {recentOrder.editRequested ? (
              <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                <CheckIcon className="w-4 h-4 shrink-0" />
                <span>
                  Solicitação enviada! Nossa equipe já foi avisada no painel para ajustar seu pedido.
                </span>
              </p>
            ) : (
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Precisa trocar ou ajustar algo? Você tem até 5 minutos após o envio para solicitar alteração.
              </p>
            )}

            {editError && (
              <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                {editError}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!recentOrder.editRequested ? (
              <button
                type="button"
                data-testid="request-order-edit-btn"
                disabled={requestingEdit}
                onClick={() => void handleRequestEdit()}
                className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                {requestingEdit
                  ? 'Enviando...'
                  : 'Solicitar alteração no pedido'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onDismissRecentOrder}
                aria-label="Fechar aviso do pedido"
                className="w-9 h-9 rounded-lg border border-emerald-500/35 inline-flex items-center justify-center text-emerald-700 dark:text-emerald-300 cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
