import React, { memo, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ADICIONAIS,
  BurgerItem,
  INCLUDED_SAUCE_OPTIONS,
  MOLHO_EXTRA,
} from '../data/menuData';
import {
  buildCartKey,
  CartItem,
  formatBRL,
  SelectedAddon,
} from '../utils/catalogLogic';
import {
  BurgerNameDisplay,
  CheckIcon,
  CloseIcon,
  DropletIcon,
  PressureGauge,
} from './BrandGraphics';

interface BurgerModalProps {
  burger: BurgerItem | null;
  onClose: () => void;
  onAddToCart: (item: CartItem) => void;
}

export const BurgerModal = memo(function BurgerModal({
  burger,
  onClose,
  onAddToCart,
}: BurgerModalProps) {
  const [includedSauce, setIncludedSauce] = useState<string>(INCLUDED_SAUCE_OPTIONS[0]);
  const [selectedExtraIds, setSelectedExtraIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (!burger) return;
    setIncludedSauce(INCLUDED_SAUCE_OPTIONS[0]);
    setSelectedExtraIds([]);
    setNotes('');
    setQuantity(1);
  }, [burger]);

  useEffect(() => {
    if (!burger) return;
    const prevDoc = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.documentElement.style.overflow = prevDoc;
      document.body.style.overflow = prevBody;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [burger, onClose]);

  const allExtrasLookup = useMemo(() => {
    const list: SelectedAddon[] = [
      ...MOLHO_EXTRA.map((m) => ({
        id: m.id,
        name: m.name,
        price: m.price,
        kind: 'molho-extra' as const,
      })),
      ...ADICIONAIS.map((a) => ({
        id: a.id,
        name: a.name,
        price: a.price,
        kind: 'adicional' as const,
      })),
    ];
    return list;
  }, []);

  const selectedExtras = useMemo(
    () => allExtrasLookup.filter((e) => selectedExtraIds.includes(e.id)),
    [allExtrasLookup, selectedExtraIds]
  );

  if (!burger) return null;

  const extrasUnitSum = selectedExtras.reduce((sum, e) => sum + e.price, 0);
  const totalPrice = (burger.price + extrasUnitSum) * quantity;

  const toggleExtra = (id: string) => {
    setSelectedExtraIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleConfirm = () => {
    const finalIncludedSauce =
      burger.sauceMode === 'choice'
        ? includedSauce
        : burger.sauceMode === 'cheddar'
        ? 'Molho à base de cheddar (incluso)'
        : undefined;

    const item: CartItem = {
      cartKey: buildCartKey({
        itemId: burger.id,
        includedSauce: finalIncludedSauce,
        extras: selectedExtras,
        notes,
      }),
      itemId: burger.id,
      name: burger.name,
      category: 'burger',
      unitBasePrice: burger.price,
      includedSauce: finalIncludedSauce,
      extras: selectedExtras,
      notes: notes.trim() || undefined,
      quantity,
    };

    onAddToCart(item);
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Personalizar ${burger.name}`}
      className="fixed inset-0 z-[72] flex items-end md:items-center justify-center md:p-4"
    >
      {/* Solid translucent backdrop (no backdrop-blur) */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 bg-slate-950/75"
      />

      {/* Panel: Bottom sheet on mobile, centered modal on desktop */}
      <div className="sheet-panel-enter relative z-10 w-full md:max-w-lg max-h-[90dvh] rounded-t-3xl md:rounded-2xl bg-[#FAF8F5] dark:bg-[#111827] border-t md:border border-slate-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]">
        {/* Header (shrink-0) */}
        <div className="shrink-0 px-5 pt-4 pb-3.5 border-b border-slate-200 dark:border-white/10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7] dark:text-[#38BDF8]">
              Montar Burger • Linha {burger.line}
            </span>
            <div className="mt-1 flex items-center gap-3 flex-wrap">
              <BurgerNameDisplay name={burger.name} styleType={burger.nameStyle} />
              <span className="text-base font-bold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                {formatBRL(burger.price)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Fechar personalização"
            className="relative z-20 w-11 h-11 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] text-slate-700 dark:text-slate-200 hover:border-[#FF5A00] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 flex flex-col gap-5">
          <div>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {burger.description}
            </p>
            <div className="mt-3">
              <PressureGauge pressure={burger.pressure} burgerName={burger.name} />
            </div>
          </div>

          {/* Included Sauce Choice for R-22 .. R-32 */}
          {burger.sauceMode === 'choice' && (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-xs font-bold uppercase tracking-wider text-[#0284C7] dark:text-[#38BDF8] flex items-center gap-1.5 mb-1">
                <DropletIcon className="w-3.5 h-3.5" />
                <span>Escolha o molho incluso (Grátis)</span>
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {INCLUDED_SAUCE_OPTIONS.map((sauce) => {
                  const active = includedSauce === sauce;
                  return (
                    <button
                      key={sauce}
                      type="button"
                      onClick={() => setIncludedSauce(sauce)}
                      aria-pressed={active}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-sm font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-slate-950 dark:text-white font-semibold'
                          : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B2436] text-slate-700 dark:text-slate-300 hover:border-[#38BDF8]/50'
                      }`}
                    >
                      <span>{sauce}</span>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          active
                            ? 'border-[#38BDF8] bg-[#38BDF8] text-slate-950'
                            : 'border-slate-300 dark:border-white/25'
                        }`}
                      >
                        {active && <CheckIcon className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {burger.sauceMode === 'cheddar' && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-2">
              <DropletIcon className="w-4 h-4 shrink-0" />
              <span>Acompanha Molho à base de cheddar incluso!</span>
            </div>
          )}

          {/* Extra Sauces */}
          <fieldset className="flex flex-col gap-2">
            <legend className="text-xs font-bold uppercase tracking-wider text-[#EA580C] dark:text-[#FF5A00] mb-1">
              Molho Extra (opcional)
            </legend>
            <div className="flex flex-col gap-2">
              {MOLHO_EXTRA.map((extra) => {
                const checked = selectedExtraIds.includes(extra.id);
                return (
                  <button
                    key={extra.id}
                    type="button"
                    onClick={() => toggleExtra(extra.id)}
                    aria-pressed={checked}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      checked
                        ? 'border-[#FF5A00] bg-[#FF5A00]/12 text-slate-950 dark:text-white'
                        : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B2436] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span className="font-medium">{extra.name}</span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-xs font-bold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                        + {formatBRL(extra.price)}
                      </span>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                          checked
                            ? 'border-[#FF5A00] bg-[#FF5A00] text-white'
                            : 'border-slate-300 dark:border-white/25'
                        }`}
                      >
                        {checked && <CheckIcon className="w-3 h-3" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 8 Add-ons */}
          <fieldset className="flex flex-col gap-2">
            <legend className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
              Adicionais (opcional)
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ADICIONAIS.map((addon) => {
                const checked = selectedExtraIds.includes(addon.id);
                return (
                  <button
                    key={addon.id}
                    type="button"
                    onClick={() => toggleExtra(addon.id)}
                    aria-pressed={checked}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      checked
                        ? 'border-[#FF5A00] bg-[#FF5A00]/12 text-slate-950 dark:text-white'
                        : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B2436] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span className="font-medium truncate">{addon.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                        +{formatBRL(addon.price)}
                      </span>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                          checked
                            ? 'border-[#FF5A00] bg-[#FF5A00] text-white'
                            : 'border-slate-300 dark:border-white/25'
                        }`}
                      >
                        {checked && <CheckIcon className="w-3 h-3" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Notes */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="burger-notes"
              className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Observações (opcional)
            </label>
            <textarea
              id="burger-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: tirar tomate, ponto da carne, molho separado..."
              className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            />
          </div>
        </div>

        {/* Footer (shrink-0) */}
        <div className="shrink-0 px-5 py-3.5 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#090E1A]/80 flex items-center justify-between gap-3">
          {/* Quantity Stepper (44x44 buttons) */}
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-[#1B2436]">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Diminuir quantidade"
              className="min-h-[44px] min-w-[44px] text-lg font-bold text-slate-700 dark:text-slate-200 hover:text-[#FF5A00] cursor-pointer"
            >
              −
            </button>
            <span
              data-testid="modal-qty"
              className="min-w-[28px] text-center text-sm font-bold text-slate-900 dark:text-white tabular-nums"
            >
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              aria-label="Aumentar quantidade"
              className="min-h-[44px] min-w-[44px] text-lg font-bold text-slate-700 dark:text-slate-200 hover:text-[#FF5A00] cursor-pointer"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white font-bold text-sm sm:text-base flex items-center justify-between gap-2 shadow-lg shadow-[#FF5A00]/20 cursor-pointer transition-colors"
          >
            <span>Adicionar à sacola</span>
            <span className="tabular-nums font-extrabold">
              {formatBRL(totalPrice)}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
});
