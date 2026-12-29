import React, { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BRAND } from '../data/menuData';
import { ThemeMode } from '../hooks/useTheme';
import { StoreStatus } from '../utils/storeHours';
import {
  CloseIcon,
  DownloadIcon,
  MenuIcon,
  MoonIcon,
  OfficialLogo,
  SunIcon,
} from './BrandGraphics';

interface HeaderProps {
  status: StoreStatus;
  theme: ThemeMode;
  onToggleTheme: () => void;
  isInstallable: boolean;
  isIOS: boolean;
  isInstalled: boolean;
  onInstallApp: () => void;
  onShowIOSGuide: () => void;
}

const NAV_LINKS = [
  { href: '#catalogo', label: 'Cardápio' },
  { href: '#como-pedir', label: 'Como Pedir' },
  { href: '#horarios', label: 'Horários' },
  { href: '#localizacao', label: 'Localização' },
] as const;

export const Header = memo(function Header({
  status,
  theme,
  onToggleTheme,
  isInstallable,
  isIOS,
  isInstalled,
  onInstallApp,
  onShowIOSGuide,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const el = progressBarRef.current;
      if (!el) return;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / docHeight)) : 0;
      el.style.transform = `scaleX(${ratio})`;
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevDoc = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.documentElement.style.overflow = prevDoc;
      document.body.style.overflow = prevBody;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const statusPillClasses = status.isOpen
    ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
    : 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300';

  const statusDotClasses = status.isOpen ? 'bg-emerald-500' : 'bg-rose-500';

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-40 pt-[env(safe-area-inset-top)] bg-[#FAF8F5]/95 dark:bg-[#090E1A]/95 border-b border-slate-200/80 dark:border-white/10">
        {/* 2px Reading Progress Bar (GPU scaleX only) */}
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 right-0 h-[2px] bg-slate-200/50 dark:bg-white/5 overflow-hidden"
        >
          <div
            ref={progressBarRef}
            className="h-full w-full origin-left bg-gradient-to-r from-[#38BDF8] via-[#0EA5E9] to-[#FF5A00]"
            style={{ transform: 'scaleX(0)', willChange: 'transform' }}
          />
        </div>

        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6 min-w-0">
          {/* Left: Official Logo + Full Brand Name (never truncated) + Live Compact Status Pill */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <a
              href="#topo"
              className="flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00] rounded-full"
            >
              <OfficialLogo sizeClass="w-10 h-10 sm:w-11 sm:h-11" />
              <span className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                {BRAND.shortName}
              </span>
            </a>

            <span
              data-testid="header-status-pill"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${statusPillClasses}`}
            >
              <span
                className={`w-2 h-2 rounded-full animate-status-dot shrink-0 ${statusDotClasses}`}
                aria-hidden="true"
              />
              {status.compactLabel}
            </span>
          </div>

          {/* Center: Desktop Quick Links */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap shrink-0 hover:text-[#FF5A00] dark:hover:text-[#FF5A00] transition-colors py-1"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Right: Desktop Theme Toggle (44x44) + Mobile Menu Button (44x44) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark'
                  ? 'Alternar para modo claro'
                  : 'Alternar para modo escuro'
              }
              title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
              className="hidden md:inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-[#38BDF8] dark:hover:border-[#38BDF8] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <SunIcon className="w-5 h-5 text-amber-400" />
              ) : (
                <MoonIcon className="w-5 h-5 text-slate-700" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-100 hover:border-[#FF5A00] transition-colors cursor-pointer"
            >
              <MenuIcon className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer via Portal (sibling backdrop + panel) */}
      {mobileMenuOpen &&
        createPortal(
          <div className="fixed inset-0 z-[75] md:hidden" role="dialog" aria-modal="true" aria-label="Menu mobile">
            <div
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-slate-950/75"
              aria-hidden="true"
            />
            <div className="fixed top-0 right-0 bottom-0 w-[min(82vw,310px)] bg-[#FAF8F5] dark:bg-[#111827] border-l border-slate-200 dark:border-white/10 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl">
              <div className="flex items-center justify-between px-4 h-16 border-b border-slate-200 dark:border-white/10 shrink-0">
                <div className="flex items-center gap-2.5">
                  <OfficialLogo sizeClass="w-9 h-9" />
                  <span className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    {BRAND.shortName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMobileMenuOpen(false);
                  }}
                  aria-label="Fechar menu"
                  className="relative z-20 inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <CloseIcon className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 flex flex-col gap-2">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between px-4 min-h-[48px] rounded-xl text-base font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-white/5 transition-colors"
                  >
                    <span>{link.label}</span>
                    <span className="text-[#FF5A00]" aria-hidden="true">→</span>
                  </a>
                ))}

                <div className="my-3 h-px bg-slate-200 dark:bg-white/10" />

                {/* Theme Toggle inside Mobile Menu (44x44+ target) */}
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="flex items-center justify-between px-4 min-h-[48px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B2436] text-sm font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <span>{theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}</span>
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-slate-100 dark:bg-white/10">
                    {theme === 'dark' ? (
                      <SunIcon className="w-5 h-5 text-amber-400" />
                    ) : (
                      <MoonIcon className="w-5 h-5 text-slate-700" />
                    )}
                  </span>
                </button>

                {!isInstalled && (isInstallable || isIOS) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      if (isInstallable) {
                        onInstallApp();
                      } else {
                        onShowIOSGuide();
                      }
                    }}
                    className="mt-1 flex items-center justify-between px-4 min-h-[48px] rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-sm font-semibold text-[#0284C7] dark:text-[#38BDF8] cursor-pointer"
                  >
                    <span>Instalar App no Celular</span>
                    <DownloadIcon className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="px-4 py-4 border-t border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400 shrink-0">
                <p className="font-medium text-slate-700 dark:text-slate-200">
                  {status.detailedLabel}
                </p>
                <p className="mt-1">{BRAND.locationLabel}</p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
});
