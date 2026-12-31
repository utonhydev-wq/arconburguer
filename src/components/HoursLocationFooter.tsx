import React, { memo } from 'react';
import { BRAND } from '../data/menuData';
import { StoreStatus, WEEKLY_SCHEDULE } from '../utils/storeHours';
import {
  ClockIcon,
  DownloadIcon,
  InstagramIcon,
  MapPinIcon,
  OfficialLogo,
  StarIcon,
  WhatsAppIcon,
} from './BrandGraphics';

interface HoursLocationFooterProps {
  status: StoreStatus;
  isInstallable: boolean;
  isIOS: boolean;
  isInstalled: boolean;
  onInstallApp: () => void;
  onShowIOSGuide: () => void;
  onOpenAdmin: () => void;
}

export const HoursLocationFooter = memo(function HoursLocationFooter({
  status,
  isInstallable,
  isIOS,
  isInstalled,
  onInstallApp,
  onShowIOSGuide,
  onOpenAdmin,
}: HoursLocationFooterProps) {
  return (
    <div className="relative z-10 mt-10 border-t border-slate-200 dark:border-white/10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 flex flex-col gap-10">
        {/* Horários & Localização Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Horário de Funcionamento */}
          <section
            id="horarios"
            aria-labelledby="horarios-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo p-5 sm:p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <ClockIcon className="w-5 h-5 text-[#38BDF8] shrink-0" />
                  <h2
                    id="horarios-heading"
                    className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white"
                  >
                    Horário de Funcionamento
                  </h2>
                </div>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Horário de Brasília
                </span>
              </div>

              <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {WEEKLY_SCHEDULE.map((entry) => {
                  const isToday = entry.dayIndex === status.dayIndex;
                  const isClosedDay = entry.openMinutes === null;
                  return (
                    <li
                      key={entry.dayName}
                      className={`py-2.5 px-2.5 -mx-2.5 rounded-lg flex items-center justify-between gap-3 text-sm ${
                        isToday
                          ? 'bg-[#38BDF8]/10 dark:bg-[#38BDF8]/12 font-semibold text-slate-950 dark:text-white'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span>{entry.dayName}</span>
                        {isToday && (
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7] dark:text-[#38BDF8]">
                            (Hoje)
                          </span>
                        )}
                      </span>
                      <span
                        className={`tabular-nums font-semibold ${
                          isClosedDay
                            ? 'text-rose-600 dark:text-rose-400'
                            : isToday
                            ? 'text-[#EA580C] dark:text-[#FF5A00]'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {entry.displayRange}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <p className="mt-4 pt-3 border-t border-slate-100 dark:border-white/[0.06] text-xs text-slate-500 dark:text-slate-400">
              {BRAND.deliveryFeeNotice}
            </p>
          </section>

          {/* Localização, Avaliação no Google & Contatos */}
          <section
            id="localizacao"
            aria-labelledby="localizacao-heading"
            className="scroll-mt-24 flex flex-col gap-4"
          >
            <h2 id="localizacao-heading" className="sr-only">
              Localização, avaliação e contatos
            </h2>

            {/* Location Card */}
            <a
              href={BRAND.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo p-5 flex items-start justify-between gap-4 hover:border-[#38BDF8] transition-colors"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                  <MapPinIcon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0284C7] dark:text-[#38BDF8]">
                    Localização
                  </p>
                  <p className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                    {BRAND.locationLabel}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Toque para abrir a rota no Google Maps →
                  </p>
                </div>
              </div>
            </a>

            {/* Google Review Card */}
            <a
              href={BRAND.googleReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo p-5 flex items-start justify-between gap-4 hover:border-amber-400/70 transition-colors"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-amber-400/15 text-amber-500 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <StarIcon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-amber-400" aria-hidden="true">
                    <StarIcon className="w-3.5 h-3.5" />
                    <StarIcon className="w-3.5 h-3.5" />
                    <StarIcon className="w-3.5 h-3.5" />
                    <StarIcon className="w-3.5 h-3.5" />
                    <StarIcon className="w-3.5 h-3.5" />
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    Avalie no Google
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Curtiu a brasa? Deixe sua avaliação e ajude a Arcon Burguer!
                  </p>
                </div>
              </div>
            </a>

            {/* Instagram & WhatsApp Direct Contact Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
              <a
                href={BRAND.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] p-4 flex items-center gap-3 hover:border-[#FF5A00]/60 transition-colors"
              >
                <span className="w-10 h-10 rounded-xl bg-[#FF5A00]/15 text-[#EA580C] dark:text-[#FF5A00] flex items-center justify-center shrink-0">
                  <InstagramIcon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Instagram
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {BRAND.instagramHandle}
                  </p>
                </div>
              </a>

              <a
                href={BRAND.whatsappBaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] p-4 flex items-center gap-3 hover:border-emerald-500/60 transition-colors"
              >
                <span className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <WhatsAppIcon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    WhatsApp
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums truncate">
                    {BRAND.whatsappDisplay}
                  </p>
                </div>
              </a>
            </div>
          </section>
        </div>

        {/* Clean Footer */}
        <footer className="pt-8 pb-16 sm:pb-8 border-t border-slate-200 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex items-center gap-3">
            <OfficialLogo sizeClass="w-12 h-12" />
            <div>
              <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white leading-tight">
                {BRAND.fullName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {BRAND.slogan}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isInstalled && (isInstallable || isIOS) && (
              <button
                type="button"
                onClick={isInstallable ? onInstallApp : onShowIOSGuide}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8] inline-flex items-center gap-1.5 hover:bg-[#38BDF8]/20 transition-colors cursor-pointer"
              >
                <DownloadIcon className="w-4 h-4" />
                <span>Instalar Cardápio</span>
              </button>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              © {new Date().getFullYear()} {BRAND.shortName} • Prazeres, Jaboatão dos Guararapes
            </p>
            <button
              type="button"
              data-testid="footer-admin-btn"
              onClick={onOpenAdmin}
              className="min-h-[44px] px-2.5 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-3.5 h-3.5 shrink-0"
                aria-hidden="true"
              >
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
              <span>Área Admin</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
});
