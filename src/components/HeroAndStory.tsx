import React, { memo, useEffect, useRef, useState } from 'react';
import { BRAND, HOW_TO_ORDER_STEPS } from '../data/menuData';
import { StoreStatus } from '../utils/storeHours';
import {
  ClockIcon,
  InstagramIcon,
  MapPinIcon,
  OfficialLogo,
  PlusIcon,
  SnowflakeIcon,
  StarIcon,
  WhatsAppIcon,
} from './BrandGraphics';

interface HeroAndStoryProps {
  status: StoreStatus;
}

export const HeroAndStory = memo(function HeroAndStory({
  status,
}: HeroAndStoryProps) {
  // Both accordions start strictly closed (null)
  const [whyOpen, setWhyOpen] = useState<string | null>(null);
  const [openStepId, setOpenStepId] = useState<string | null>(null);
  const timelineBarRef = useRef<HTMLDivElement | null>(null);
  const timelineSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const section = timelineSectionRef.current;
    const bar = timelineBarRef.current;
    if (!section || !bar) return;

    let rafId = 0;
    const updateBar = () => {
      rafId = 0;
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const progress = Math.min(1, Math.max(0.18, (vh - rect.top) / (vh * 0.72)));
      bar.style.transform = `scaleX(${progress})`;
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateBar);
    };

    updateBar();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const statusPillClasses = status.isOpen
    ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
    : 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300';

  const statusDotClasses = status.isOpen ? 'bg-emerald-500' : 'bg-rose-500';

  return (
    <div id="topo" className="relative z-10 pt-24 sm:pt-28 pb-6 sm:pb-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        {/* HERO SECTION */}
        <section aria-label="Apresentação Arcon Burguer" className="flex flex-col items-center text-center">
          {/* Synchronized Live Detailed Status Pill */}
          <div
            data-testid="hero-status-pill"
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium tabular-nums ${statusPillClasses}`}
          >
            <span
              className={`w-2 h-2 rounded-full animate-status-dot shrink-0 ${statusDotClasses}`}
              aria-hidden="true"
            />
            <span>{status.detailedLabel}</span>
          </div>

          {/* Circular Floating Brand Emblem (visible on mobile & desktop) */}
          <div
            data-testid="hero-floating-logo"
            className="flex items-center justify-center my-4 md:mt-6 md:mb-3"
          >
            <div className="relative animate-hero-float">
              <div
                aria-hidden="true"
                className="absolute -inset-2.5 md:-inset-3 rounded-full bg-gradient-to-tr from-[#38BDF8]/25 via-transparent to-[#FF5A00]/25 blur-xl"
              />
              <OfficialLogo
                sizeClass="w-24 h-24 sm:w-28 sm:h-28 md:w-36 md:h-36 lg:w-40 lg:h-40"
                className="relative shadow-2xl shadow-black/40 ring-1 ring-white/15"
              />
            </div>
          </div>

          {/* Title & Cursive Slogan */}
          <h1 className="mt-1 md:mt-2 font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-[#F8FAFC] text-balance leading-[1.05]">
            <span className="text-[#0284C7] dark:text-[#38BDF8]">ARCON</span>{' '}
            <span className="text-[#EA580C] dark:text-[#FF5A00]">BURGUER</span>{' '}
            <span className="text-slate-700 dark:text-slate-300 font-bold">— NA BRASA</span>
          </h1>

          <p className="mt-2 font-slogan italic text-2xl sm:text-3xl text-slate-700 dark:text-sky-200/95 tracking-wide">
            “{BRAND.slogan}”
          </p>

          {/* 2 Highlight Medals */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
            {BRAND.medals.map((medal) => (
              <span
                key={medal}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#111827]/90 px-3.5 py-1.5"
              >
                {medal}
              </span>
            ))}
          </div>

          {/* Compact Info Row: Maps + Instagram + Hours Summary */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            <a
              href={BRAND.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-[#38BDF8] transition-colors"
            >
              <MapPinIcon className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <span>{BRAND.locationShort}</span>
            </a>
            <span aria-hidden="true" className="hidden sm:inline text-slate-400/60">
              •
            </span>
            <a
              href={BRAND.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-[#FF5A00] transition-colors"
            >
              <InstagramIcon className="w-4 h-4 text-[#FF5A00] shrink-0" />
              <span>{BRAND.instagramHandle}</span>
            </a>
            <span aria-hidden="true" className="hidden sm:inline text-slate-400/60">
              •
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <ClockIcon className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{BRAND.hoursShortSummary}</span>
            </span>
          </div>

          {/* Action Stack: Max 2 levels — 1 wide Primary CTA + 2 compact side-by-side Secondary Buttons */}
          <div className="mt-6 w-full max-w-md flex flex-col gap-2.5">
            <a
              href="#catalogo"
              className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] active:scale-[0.99] text-white font-bold text-base tracking-wide shadow-lg shadow-[#FF5A00]/25 transition-colors cursor-pointer"
            >
              <span>Ver Cardápio</span>
              <span aria-hidden="true">↓</span>
            </a>

            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={BRAND.googleReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] hover:border-amber-400/70 text-slate-800 dark:text-slate-100 font-semibold text-xs sm:text-sm px-3 transition-colors whitespace-nowrap"
              >
                <StarIcon className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Avaliar no Google</span>
              </a>

              <a
                href={BRAND.whatsappBaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-xs sm:text-sm px-3 transition-colors whitespace-nowrap"
              >
                <WhatsAppIcon className="w-4 h-4 shrink-0" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </section>

        {/* ACCORDION: "❄️ POR QUE ESSES NOMES?" (Starts closed: null) */}
        <section className="mt-8 sm:mt-10 max-w-2xl mx-auto">
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo overflow-hidden">
            <button
              type="button"
              onClick={() => setWhyOpen((prev) => (prev === 'why' ? null : 'why'))}
              aria-expanded={whyOpen === 'why'}
              aria-controls="por-que-nomes-panel"
              className="w-full min-h-[56px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
            >
              <span className="flex items-center gap-2.5 font-display text-lg sm:text-xl font-extrabold tracking-wide text-slate-900 dark:text-[#F8FAFC]">
                <SnowflakeIcon className="w-5 h-5 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                <span>POR QUE ESSES NOMES?</span>
              </span>

              <span
                aria-hidden="true"
                className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                  whyOpen === 'why'
                    ? 'border-[#FF5A00]/60 bg-[#FF5A00]/15 text-[#FF5A00]'
                    : 'border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
                }`}
              >
                <span
                  className="inline-flex transition-transform duration-150"
                  style={{
                    transform: whyOpen === 'why' ? 'rotate(45deg)' : 'rotate(0deg)',
                  }}
                >
                  <PlusIcon className="w-4 h-4" />
                </span>
              </span>
            </button>

            {whyOpen === 'why' && (
              <div
                id="por-que-nomes-panel"
                className="px-4 sm:px-5 pb-5 pt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-white/5"
              >
                <p>
                  Cada hambúrguer da <strong className="text-slate-900 dark:text-white">Arcon Burguer</strong> homenageia fluidos refrigerantes e termos técnicos do universo da refrigeração — como{' '}
                  <span className="font-semibold text-[#0284C7] dark:text-[#38BDF8]">R-22</span>,{' '}
                  <span className="font-semibold text-[#0284C7] dark:text-[#38BDF8]">R-410a</span>,{' '}
                  <span className="font-semibold text-[#EA580C] dark:text-[#FF5A00]">500 psi</span> e{' '}
                  <span className="font-semibold text-[#0284C7] dark:text-[#38BDF8]">Vácuo</span>.
                </p>
                <p className="mt-2.5">
                  É a nossa forma autêntica de honrar o título de{' '}
                  <strong className="text-slate-900 dark:text-white">
                    1ª Hamburgueria para refrigerista do Brasil
                  </strong>
                  : o calor da brasa na carne artesanal encontrando a precisão gelada da refrigeração. Até o manômetro em cada card mostra a pressão da sua fome — de 1/5 a 5/5!
                </p>
              </div>
            )}
          </div>
        </section>

        {/* VERTICAL TIMELINE: "Como Pedir" (All 3 steps start closed: null) */}
        <section
          id="como-pedir"
          ref={timelineSectionRef}
          aria-labelledby="como-pedir-heading"
          className="mt-10 sm:mt-12 max-w-2xl mx-auto scroll-mt-24"
        >
          <div className="flex items-center justify-between gap-3 mb-2.5">
            <h2
              id="como-pedir-heading"
              className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide uppercase text-slate-900 dark:text-[#F8FAFC]"
            >
              Como Pedir
            </h2>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              3 passos rápidos
            </span>
          </div>

          {/* Animated horizontal gradient progress bar (GPU scaleX only) */}
          <div
            aria-hidden="true"
            className="h-1 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden mb-5"
          >
            <div
              ref={timelineBarRef}
              className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#38BDF8] via-[#0EA5E9] to-[#FF5A00]"
              style={{ transform: 'scaleX(0.35)', willChange: 'transform' }}
            />
          </div>

          {/* 3 vertical steps connected by thin vertical line */}
          <div className="relative pl-6 sm:pl-7">
            <div
              aria-hidden="true"
              className="absolute left-[11px] top-4 bottom-4 w-[1.5px] bg-gradient-to-b from-[#38BDF8]/70 via-slate-400/35 to-[#FF5A00]/70"
            />

            <div className="flex flex-col gap-3">
              {HOW_TO_ORDER_STEPS.map((step) => {
                const isOpen = openStepId === step.id;
                return (
                  <div key={step.id} className="relative">
                    {/* Timeline node marker */}
                    <span
                      aria-hidden="true"
                      className={`absolute -left-6 sm:-left-7 top-4 w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center text-[10px] font-bold tabular-nums transition-colors ${
                        isOpen
                          ? 'border-[#FF5A00] bg-[#FF5A00] text-white'
                          : 'border-[#38BDF8] bg-[#FAF8F5] dark:bg-[#090E1A] text-[#0284C7] dark:text-[#38BDF8]'
                      }`}
                    >
                      {step.number.slice(1)}
                    </span>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenStepId((prev) => (prev === step.id ? null : step.id))
                        }
                        aria-expanded={isOpen}
                        aria-controls={`how-${step.id}`}
                        className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xs font-bold text-[#0284C7] dark:text-[#38BDF8] tabular-nums shrink-0">
                            {step.number}
                          </span>
                          <span className="text-sm sm:text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                            {step.title}
                          </span>
                        </div>

                        <span
                          aria-hidden="true"
                          className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            isOpen
                              ? 'border-[#FF5A00]/60 bg-[#FF5A00]/15 text-[#FF5A00]'
                              : 'border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span
                            className="inline-flex transition-transform duration-150"
                            style={{
                              transform: isOpen ? 'rotate(45deg)' : 'rotate(0deg)',
                            }}
                          >
                            <PlusIcon className="w-4 h-4" />
                          </span>
                        </span>
                      </button>

                      {isOpen && (
                        <div
                          id={`how-${step.id}`}
                          className="px-4 pb-4 pt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-white/5"
                        >
                          {step.description}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
});
