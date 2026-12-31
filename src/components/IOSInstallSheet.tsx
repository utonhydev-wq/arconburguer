import React, { memo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon, OfficialLogo } from './BrandGraphics';

interface IOSInstallSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export const IOSInstallSheet = memo(function IOSInstallSheet({
  isOpen,
  onClose,
}: IOSInstallSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Instalar Arcon Admin no iPhone ou iPad"
      data-testid="ios-install-sheet"
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center sm:p-4"
    >
      {/* Solid overlay — no heavy backdrop-blur */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/75"
        aria-hidden="true"
      />

      {/* Fast 150ms solid #111827 bottom-sheet */}
      <div className="sheet-panel-enter relative z-10 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-white/15 bg-[#111827] text-[#F8FAFC] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
        {/* Grab handle on mobile */}
        <div className="mx-auto mb-3.5 h-1 w-10 rounded-full bg-white/20 sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <OfficialLogo sizeClass="w-9 h-9" />
            <div className="min-w-0">
              <h3 className="font-display text-xl font-extrabold uppercase tracking-wide text-white leading-tight truncate">
                Instalar no iPhone / iPad
              </h3>
              <p className="text-xs text-slate-400 truncate">
                Acesso direto pela Tela de Início
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar guia"
            className="w-10 h-10 rounded-xl border border-white/15 bg-[#1B2436] hover:border-white/30 inline-flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <ol className="mt-4 space-y-2.5">
          {/* Step 1: Share */}
          <li className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#090E1A] px-3.5 py-3">
            <span className="w-9 h-9 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/35 text-[#38BDF8] inline-flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
                aria-hidden="true"
              >
                <path d="M12 3v12" />
                <path d="m8 7 4-4 4 4" />
                <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
              </svg>
            </span>
            <p className="text-sm text-slate-200 leading-snug">
              <span className="font-bold text-[#38BDF8] mr-1">1.</span>
              Toque no botão <strong className="text-white">Compartilhar</strong> na barra inferior do Safari;
            </p>
          </li>

          {/* Step 2: Add to Home Screen */}
          <li className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#090E1A] px-3.5 py-3">
            <span className="w-9 h-9 rounded-lg bg-[#FF5A00]/15 border border-[#FF5A00]/35 text-[#FF5A00] inline-flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="18" height="18" rx="4" />
                <line x1="12" y1="8" x2="12" y2="16" />
                <line x1="8" y1="12" x2="16" y2="12" />
              </svg>
            </span>
            <p className="text-sm text-slate-200 leading-snug">
              <span className="font-bold text-[#FF5A00] mr-1">2.</span>
              Role e toque em <strong className="text-white">Adicionar à Tela de Início</strong>;
            </p>
          </li>

          {/* Step 3: Confirm Add */}
          <li className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#090E1A] px-3.5 py-3">
            <span className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 inline-flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
                aria-hidden="true"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </span>
            <p className="text-sm text-slate-200 leading-snug">
              <span className="font-bold text-emerald-400 mr-1">3.</span>
              Toque em <strong className="text-white">Adicionar</strong> no canto superior direito.
            </p>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[46px] rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-sm font-bold shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
        >
          Entendi
        </button>
      </div>
    </div>,
    document.body
  );
});
