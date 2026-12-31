import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { formatBRL } from '../utils/catalogLogic';
import {
  getPromotionValidityBadge,
  Promotion,
} from '../utils/promotionsLogic';

interface PromotionsBannerProps {
  promotions: Promotion[];
  onOpenAllPromotions: () => void;
  onAddPromotion: (promo: Promotion) => void;
}

export const PromotionsBanner = memo(function PromotionsBanner({
  promotions,
  onOpenAllPromotions,
  onAddPromotion,
}: PromotionsBannerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const touchDeltaXRef = useRef<number>(0);

  const count = promotions.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (count <= 1 || isPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [count, isPaused, prefersReducedMotion]);

  const handlePrev = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  const handleNext = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    setIsPaused(true);
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    touchDeltaXRef.current = 0;
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null) return;
    const currentX = e.touches[0]?.clientX ?? touchStartXRef.current;
    touchDeltaXRef.current = currentX - touchStartXRef.current;
  }, []);

  const handleTouchEnd = useCallback(() => {
    const delta = touchDeltaXRef.current;
    if (Math.abs(delta) >= 40 && count > 1) {
      if (delta < 0) {
        setActiveIndex((prev) => (prev + 1) % count);
      } else {
        setActiveIndex((prev) => (prev - 1 + count) % count);
      }
    }
    touchStartXRef.current = null;
    touchDeltaXRef.current = 0;
    setIsPaused(false);
  }, [count]);

  if (count === 0) return null;

  return (
    <section
      id="promocoes"
      data-testid="promotions-banner"
      aria-label="Promoções em destaque"
      className="relative z-10 py-4 sm:py-6"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 min-w-0">
        {/* Floating Promotions Container */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="relative rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo shadow-lg shadow-slate-900/5 dark:shadow-black/35 overflow-hidden"
        >
          {/* Top Accent Strip */}
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-b border-slate-100 dark:border-white/[0.07]">
            <div className="flex items-center gap-2 min-w-0">
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-[#FF5A00] shrink-0"
              />
              <span className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wider text-slate-900 dark:text-[#F8FAFC] truncate">
                Promoções na Brasa
              </span>
            </div>

            {count > 1 && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Promoção anterior"
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] hover:border-[#38BDF8] text-slate-700 dark:text-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                >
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
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Próxima promoção"
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] hover:border-[#38BDF8] text-slate-700 dark:text-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                >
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
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </button>
              </div>
            )}
          </div>

          {/* Horizontal GPU-Only Track */}
          <div className="overflow-hidden">
            <div
              data-testid="promotions-track"
              data-active-index={safeIndex}
              className="flex transform-gpu"
              style={{
                transform: `translate3d(-${safeIndex * 100}%, 0, 0)`,
                transition: prefersReducedMotion
                  ? 'none'
                  : 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)',
                willChange: 'transform',
              }}
            >
              {promotions.map((promo) => {
                const validity = getPromotionValidityBadge(promo);
                return (
                  <article
                    key={promo.id}
                    className="w-full shrink-0 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[240px_1fr] lg:grid-cols-[280px_1fr] gap-4 sm:gap-5 items-center"
                  >
                    {/* Promo Visual */}
                    <div className="w-full max-w-[260px] md:max-w-none mx-auto aspect-[4/5] rounded-xl overflow-hidden bg-[#090E1A] border border-slate-200/80 dark:border-white/10">
                      <img
                        src={promo.imagemUrl}
                        alt={promo.titulo}
                        className="w-full h-full object-cover object-center"
                        loading="eager"
                        decoding="async"
                      />
                    </div>

                    {/* Promo Details */}
                    <div className="flex flex-col justify-between gap-3.5 min-w-0">
                      <div className="min-w-0">
                        {validity && (
                          <p className="mb-1.5 inline-flex items-center rounded-md border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                            {validity}
                          </p>
                        )}

                        <h3 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-[#F8FAFC] leading-tight">
                          {promo.titulo}
                        </h3>

                        {promo.descricao && (
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
                            {promo.descricao}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                        <div className="flex flex-col">
                          {promo.precoOriginal !== null &&
                            promo.precoOriginal > promo.precoPromocional && (
                              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 line-through tabular-nums">
                                De {formatBRL(promo.precoOriginal)}
                              </span>
                            )}
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Por
                            </span>
                            <span className="font-display text-3xl sm:text-4xl font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums leading-none">
                              {formatBRL(promo.precoPromocional)}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          data-testid={`promo-banner-add-${promo.id}`}
                          onClick={() => onAddPromotion(promo)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm shadow-[#FF5A00]/25 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Adicionar à Sacola</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Subtle Indicator Dots */}
          {count > 1 && (
            <div
              role="tablist"
              aria-label="Selecionar promoção"
              className="pb-3.5 pt-0.5 flex items-center justify-center gap-1.5"
            >
              {promotions.map((promo, idx) => {
                const active = idx === safeIndex;
                return (
                  <button
                    key={promo.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Ver promoção ${idx + 1}: ${promo.titulo}`}
                    onClick={() => setActiveIndex(idx)}
                    className="h-6 px-1 inline-flex items-center justify-center cursor-pointer"
                  >
                    <span
                      className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                        active
                          ? 'w-6 bg-[#FF5A00]'
                          : 'w-1.5 bg-slate-300 dark:bg-slate-600'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Centered High-Visibility "Ver todas as promoções" CTA button below floating card */}
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            data-testid="view-all-promotions-btn"
            onClick={onOpenAllPromotions}
            className="group relative overflow-hidden w-full sm:w-auto max-w-xs sm:max-w-none min-h-[48px] px-7 py-2.5 rounded-full bg-orange-600/95 dark:bg-orange-500/20 hover:bg-orange-500 dark:hover:bg-orange-500 border-2 border-orange-500/80 hover:border-orange-400 text-white font-semibold text-sm sm:text-[15px] shadow-[0_0_24px_rgba(249,115,22,0.28)] active:scale-[0.98] inline-flex items-center justify-center gap-2.5 transition-[background-color,border-color,transform,box-shadow] duration-200 cursor-pointer"
          >
            {/* Subtle pure-CSS diagonal GPU shimmer */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-promo-shimmer"
            />

            <span className="relative z-10 whitespace-nowrap">
              Ver todas as promoções
            </span>

            <span
              data-testid="active-promotions-count-badge"
              className="relative z-10 rounded-full bg-[#090E1A]/75 group-hover:bg-[#090E1A]/45 border border-orange-300/45 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-orange-100 group-hover:text-white tabular-nums whitespace-nowrap shrink-0 transition-colors duration-200"
            >
              {count === 1 ? '1 ativa' : `${count} ativas`}
            </span>

            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="relative z-10 w-4 h-4 text-white shrink-0 group-hover:translate-x-1 transition-transform duration-200"
              aria-hidden="true"
            >
              <path d="M5 12h14" />
              <path d="M13 6l6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
});
