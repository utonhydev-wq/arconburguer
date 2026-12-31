import React, { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShoppingBag } from 'lucide-react';
import { formatBRL } from '../utils/catalogLogic';
import {
  getPromotionValidityBadge,
  Promotion,
} from '../utils/promotionsLogic';
import { CloseIcon } from './BrandGraphics';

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
  const [zoomedPromo, setZoomedPromo] = useState<Promotion | null>(null);
  const [lightboxVisible, setLightboxVisible] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (!zoomedPromo) {
      setLightboxVisible(false);
      return;
    }

    const raf = window.requestAnimationFrame(() => setLightboxVisible(true));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomedPromo(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [zoomedPromo]);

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
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-[#94A3B8]">
            Ofertas especiais na brasa por tempo limitado. Toque na imagem para ampliar ou adicione direto à sacola.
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
            data-testid="promotions-compact-grid"
            className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4 max-w-5xl mx-auto"
          >
            {promotions.map((promo) => {
              const validity = getPromotionValidityBadge(promo);
              const hasOriginalPrice =
                promo.precoOriginal !== null &&
                promo.precoOriginal > promo.precoPromocional;

              return (
                <article
                  key={promo.id}
                  data-testid={`promo-compact-card-${promo.id}`}
                  className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-3.5 sm:p-4 flex items-stretch gap-3 sm:gap-4 shadow-md shadow-slate-900/5 dark:shadow-black/25 min-w-0"
                >
                  {/* Thumbnail (non-cropped, click to zoom) */}
                  <button
                    type="button"
                    onClick={() => setZoomedPromo(promo)}
                    aria-label={`Ampliar imagem da promoção ${promo.titulo}`}
                    className="group relative w-24 h-24 sm:w-32 sm:h-32 shrink-0 rounded-xl overflow-hidden bg-slate-950/85 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                  >
                    <img
                      src={promo.imagemUrl}
                      alt={promo.titulo}
                      className="w-full h-full object-contain transition-transform duration-150 ease-out group-hover:scale-[1.03]"
                      loading="lazy"
                      decoding="async"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-1.5 right-1.5 w-6 h-6 rounded-md bg-slate-950/75 border border-white/15 text-white/90 inline-flex items-center justify-center"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-3.5 h-3.5"
                      >
                        <circle cx="11" cy="11" r="7" />
                        <path d="m21 21-4.3-4.3" />
                        <path d="M11 8v6" />
                        <path d="M8 11h6" />
                      </svg>
                    </span>
                  </button>

                  {/* Info + Price + WhatsApp CTA */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
                    <div className="min-w-0">
                      {validity && (
                        <p className="mb-1 inline-flex items-center rounded-md border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8] leading-tight">
                          {validity}
                        </p>
                      )}

                      <h2 className="text-base sm:text-lg font-bold leading-tight text-slate-900 dark:text-[#F8FAFC] break-words">
                        {promo.titulo}
                      </h2>

                      {promo.descricao && (
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2 mt-1 leading-snug">
                          {promo.descricao}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-end justify-between gap-2">
                      <div className="flex flex-col min-w-0">
                        {hasOriginalPrice && promo.precoOriginal !== null && (
                          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 line-through tabular-nums leading-tight">
                            De {formatBRL(promo.precoOriginal)}
                          </span>
                        )}
                        <div className="flex items-baseline gap-1">
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Por
                          </span>
                          <span className="text-base sm:text-lg font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums leading-none">
                            {formatBRL(promo.precoPromocional)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        data-testid={`promo-page-add-${promo.id}`}
                        onClick={() => onAddPromotion(promo)}
                        className="min-h-[40px] px-3.5 py-2 text-xs sm:text-sm rounded-xl shrink-0 bg-[#FF5A00] hover:bg-[#EA580C] active:scale-[0.98] text-white font-bold inline-flex items-center justify-center gap-1.5 shadow-sm shadow-[#FF5A00]/25 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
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

      {/* Lightweight Enlarged Image Lightbox Modal (150ms, no heavy backdrop-blur) */}
      {zoomedPromo &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Arte ampliada: ${zoomedPromo.titulo}`}
            data-testid="promo-image-lightbox"
            className={`fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-950/85 transition-opacity duration-150 ease-out ${
              lightboxVisible ? 'opacity-100' : 'opacity-0'
            }`}
            onClick={() => setZoomedPromo(null)}
          >
            <div
              className={`relative max-w-[94vw] flex flex-col items-center gap-3 transform-gpu transition-[opacity,transform] duration-150 ease-out ${
                lightboxVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                data-testid="close-promo-lightbox-btn"
                onClick={() => setZoomedPromo(null)}
                aria-label="Fechar visualização ampliada"
                className="absolute -top-3 -right-3 z-10 w-10 h-10 rounded-full border border-white/20 bg-slate-900/95 hover:bg-[#FF5A00] text-white inline-flex items-center justify-center shadow-xl transition-colors cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>

              <img
                src={zoomedPromo.imagemUrl}
                alt={zoomedPromo.titulo}
                className="max-h-[82dvh] max-w-full w-auto object-contain rounded-2xl border border-white/10 bg-[#090E1A] shadow-2xl"
              />

              <p className="text-center text-xs sm:text-sm font-semibold text-white/90 max-w-md px-2">
                {zoomedPromo.titulo}
              </p>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
});
