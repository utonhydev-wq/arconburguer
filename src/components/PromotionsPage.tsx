import React, { memo, useEffect, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { formatBRL } from '../utils/catalogLogic';
import {
  getPromotionValidityBadge,
  Promotion,
} from '../utils/promotionsLogic';

interface PromotionsPageProps {
  promotions: Promotion[];
  onBackToMenu: () => void;
  onAddPromotion: (promo: Promotion) => void;
}

export const PromotionsPage = memo(function PromotionsPage({
  promotions,
  onBackToMenu,
  onAddPromotion,
}: PromotionsPageProps) {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  return (
    <section
      data-testid="promotions-page"
      aria-label="Todas as Promoções Arcon Burguer"
      className="relative z-10 min-h-[100dvh] pt-24 sm:pt-28 pb-20"
    >
      <div
        className={`max-w-5xl mx-auto px-4 sm:px-6 min-w-0 transform-gpu transition-[opacity,transform] duration-[220ms] ease-out ${
          entered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
        }`}
      >
        {/* Top Navigation Row */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-white/10">
          <button
            type="button"
            data-testid="back-to-menu-btn"
            onClick={onBackToMenu}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] hover:border-[#38BDF8] text-slate-800 dark:text-slate-100 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0"
              aria-hidden="true"
            >
              <path d="M19 12H5" />
              <path d="M11 18l-6-6 6-6" />
            </svg>
            <span>Voltar ao Cardápio</span>
          </button>

          <span className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {promotions.length === 1
              ? '1 promoção ativa'
              : `${promotions.length} promoções ativas`}
          </span>
        </div>

        {/* Heading */}
        <div className="mt-5 sm:mt-7">
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-[#F8FAFC] leading-none">
            Todas as <span className="text-[#EA580C] dark:text-[#FF5A00]">Promoções</span>
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#94A3B8]">
            Ofertas especiais na brasa por tempo limitado. Escolha sua promoção e adicione direto à sacola.
          </p>
        </div>

        {/* Promotions Grid or Clean Empty State */}
        {promotions.length === 0 ? (
          <div className="mt-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-8 text-center">
            <p className="font-display text-2xl font-extrabold uppercase text-slate-900 dark:text-white">
              Nenhuma promoção ativa no momento
            </p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Confira nosso cardápio completo feito na brasa enquanto preparamos novas ofertas!
            </p>
            <button
              type="button"
              onClick={onBackToMenu}
              className="mt-5 min-h-[44px] px-5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-sm font-bold inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              Explorar Cardápio
            </button>
          </div>
        ) : (
          <div
            data-testid="promotions-grid"
            className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-6"
          >
            {promotions.map((promo) => {
              const validity = getPromotionValidityBadge(promo);
              const hasOriginalPrice =
                promo.precoOriginal !== null &&
                promo.precoOriginal > promo.precoPromocional;

              return (
                <article
                  key={promo.id}
                  data-testid={`promo-card-${promo.id}`}
                  className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo overflow-hidden flex flex-col shadow-lg shadow-slate-900/5 dark:shadow-black/30 min-w-0"
                >
                  {/* Large Featured Image on Top */}
                  <div className="w-full aspect-square bg-[#090E1A] overflow-hidden border-b border-slate-200/80 dark:border-white/10">
                    <img
                      src={promo.imagemUrl}
                      alt={promo.titulo}
                      className="w-full h-full object-contain object-center"
                      loading="lazy"
                      decoding="async"
                    />
                  </div>

                  {/* Full Details + Price + Add to Bag CTA */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4 min-w-0">
                    <div className="min-w-0">
                      {validity && (
                        <p className="mb-2 inline-flex items-center rounded-md border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                          {validity}
                        </p>
                      )}

                      <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-[#F8FAFC] leading-tight break-words">
                        {promo.titulo}
                      </h2>

                      {promo.descricao && (
                        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
                          {promo.descricao}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-end justify-between gap-3 pt-4 border-t border-slate-100 dark:border-white/[0.06]">
                      <div className="flex flex-col shrink-0">
                        {hasOriginalPrice && promo.precoOriginal !== null && (
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 line-through tabular-nums whitespace-nowrap">
                            De {formatBRL(promo.precoOriginal)}
                          </span>
                        )}
                        <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Por
                          </span>
                          <span className="font-display text-3xl font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums leading-none">
                            {formatBRL(promo.precoPromocional)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        data-testid={`promo-page-add-${promo.id}`}
                        onClick={() => onAddPromotion(promo)}
                        className="min-h-[44px] px-4 py-2.5 rounded-xl shrink-0 bg-[#FF5A00] hover:bg-[#EA580C] active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm shadow-[#FF5A00]/25 transition-colors whitespace-nowrap cursor-pointer"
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
        )}
      </div>
    </section>
  );
});
