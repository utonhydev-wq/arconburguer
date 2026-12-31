import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES } from '../data/menuData';
import { MenuCategoryDoc } from '../utils/menuAdminLogic';

interface CategoryRailProps {
  categories?: MenuCategoryDoc[];
}

interface RailCategory {
  id: string;
  label: string;
  shortLabel: string;
  color: 'orange' | 'blue' | 'slate';
}

function toShortLabel(name: string): string {
  if (/hamb[uú]rguer/i.test(name)) return 'Burgers';
  const trimmed = name.trim();
  return trimmed.length > 9 ? `${trimmed.slice(0, 8)}…` : trimmed;
}

/**
 * Isolated vertical ScrollSpy CategoryRail.
 * Uses a single passive scroll/resize rAF loop for deterministic visibility
 * and active section tracking without re-rendering catalog cards.
 */
export const CategoryRail = memo(function CategoryRail({
  categories,
}: CategoryRailProps) {
  const railCategories = useMemo<RailCategory[]>(() => {
    if (categories && categories.length > 0) {
      return categories.map((cat) => ({
        id: cat.id,
        label: cat.nome,
        shortLabel: toShortLabel(cat.nome),
        color: cat.cor,
      }));
    }
    return CATEGORIES.map((c) => ({
      id: c.id,
      label: c.label,
      shortLabel: c.shortLabel,
      color: c.color,
    }));
  }, [categories]);

  const [activeCategory, setActiveCategory] = useState<string>(
    railCategories[0]?.id ?? 'hamburgueres'
  );
  const [isVisible, setIsVisible] = useState(false);
  const isProgrammaticScrollRef = useRef(false);
  const scrollLockTimerRef = useRef<number | null>(null);
  const scrollCorrectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const container = document.getElementById('catalogo-categorias');
    if (!container) return;

    const orderedIds = railCategories.map((c) => c.id);
    const sections = orderedIds
      .map((id) => ({
        id,
        el: document.getElementById(`cat-${id}`),
      }))
      .filter((item): item is { id: string; el: HTMLElement } => item.el !== null);

    if (sections.length === 0) return;

    const lastSection = sections[sections.length - 1];
    const prevSection = sections.length > 1 ? sections[sections.length - 2] : null;

    let rafId = 0;

    const updateFromScroll = () => {
      rafId = 0;
      const vh = window.innerHeight;
      const containerRect = container.getBoundingClientRect();

      // Visibility strictly inside #catalogo-categorias
      const shouldShow = containerRect.top <= vh * 0.35 && containerRect.bottom >= vh * 0.45;
      setIsVisible((prev) => (prev !== shouldShow ? shouldShow : prev));

      // Skip automatic activeCategory updates while programmatic smooth scroll is running
      if (isProgrammaticScrollRef.current) return;

      const probeY = vh * 0.35;
      let nextActive: string = sections[0].id;

      for (let i = 0; i < sections.length; i++) {
        if (sections[i].el.getBoundingClientRect().top <= probeY) {
          nextActive = sections[i].id;
        }
      }

      // Specific rule so the last category never stays stuck on the previous one
      if (lastSection && prevSection) {
        const lastRect = lastSection.el.getBoundingClientRect();
        const prevRect = prevSection.el.getBoundingClientRect();
        const nearCatalogEnd = containerRect.bottom <= vh * 1.05 && lastRect.top <= vh * 0.7;

        if (
          (lastRect.top <= vh * 0.55 && prevRect.bottom <= vh * 0.55) ||
          nearCatalogEnd
        ) {
          nextActive = lastSection.id;
        }
      }

      setActiveCategory((prev) => (prev === nextActive ? prev : nextActive));
    };

    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateFromScroll);
      }
    };

    // Initial check on mount + passive scroll/resize listeners
    updateFromScroll();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    // Re-sync whenever offscreen content-visibility rows settle height without firing scroll
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(scheduleUpdate);
      resizeObserver.observe(container);
    }

    return () => {
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      resizeObserver?.disconnect();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      if (scrollLockTimerRef.current) {
        window.clearTimeout(scrollLockTimerRef.current);
      }
      if (scrollCorrectTimerRef.current) {
        window.clearTimeout(scrollCorrectTimerRef.current);
      }
    };
  }, [railCategories]);

  const handleSelect = useCallback((id: string) => {
    setActiveCategory(id);
    if (scrollLockTimerRef.current) {
      window.clearTimeout(scrollLockTimerRef.current);
    }
    if (scrollCorrectTimerRef.current) {
      window.clearTimeout(scrollCorrectTimerRef.current);
    }
    isProgrammaticScrollRef.current = true;
    scrollLockTimerRef.current = window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
      scrollLockTimerRef.current = null;
    }, 650);

    const target = document.getElementById(`cat-${id}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // Gentle re-alignment if content-visibility height settled mid-scroll
      scrollCorrectTimerRef.current = window.setTimeout(() => {
        scrollCorrectTimerRef.current = null;
        const el = document.getElementById(`cat-${id}`);
        if (el && Math.abs(el.getBoundingClientRect().top - 96) > 80) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 280);
    }
  }, []);

  return (
    <nav
      aria-label="Navegação rápida por categoria"
      data-testid="category-rail"
      aria-hidden={!isVisible}
      style={{ contain: 'layout paint style' }}
      className="fixed right-1.5 sm:right-3 md:right-4 top-1/2 -translate-y-1/2 z-30 pointer-events-none"
    >
      <div
        className={`transform-gpu transition-[opacity,transform] duration-150 ease-out ${
          isVisible
            ? 'opacity-100 translate-x-0 pointer-events-auto'
            : 'opacity-0 translate-x-2 pointer-events-none'
        }`}
      >
        {/* Mobile (< md): exact 26px slim capsule with 20px Title Case active pill & 20x20 dot buttons */}
        <div
          data-testid="category-rail-mobile"
          className="md:hidden w-[26px] py-1.5 px-[3px] rounded-full bg-[#0F172A]/90 border border-white/10 flex flex-col items-center gap-2.5 transform-gpu shadow-md"
        >
          {railCategories.map((cat) => {
            const isActive = activeCategory === cat.id;
            return isActive ? (
              <button
                key={cat.id}
                type="button"
                tabIndex={isVisible ? 0 : -1}
                onClick={() => handleSelect(cat.id)}
                aria-label={`Ir para ${cat.label}`}
                aria-current="true"
                className="w-[20px] shrink-0 py-2.5 px-0 rounded-full bg-[#FF5A00] text-white flex items-center justify-center cursor-pointer transform-gpu transition-[opacity,transform] duration-150 ease-out"
              >
                <span className="font-sans text-[10px] font-semibold tracking-tight leading-none [writing-mode:vertical-rl] rotate-180">
                  {cat.shortLabel}
                </span>
              </button>
            ) : (
              <button
                key={cat.id}
                type="button"
                tabIndex={isVisible ? 0 : -1}
                onClick={() => handleSelect(cat.id)}
                aria-label={`Ir para ${cat.label}`}
                className="w-[20px] h-[20px] shrink-0 flex items-center justify-center cursor-pointer transform-gpu transition-[opacity,transform] duration-150 ease-out"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-slate-500/50" />
              </button>
            );
          })}
        </div>

        {/* Desktop (md+): readable vertical list with strictly exclusive active styling */}
        <div
          data-testid="category-rail-desktop"
          className="hidden md:flex flex-col gap-1.5 p-2 rounded-2xl bg-white/95 dark:bg-[#0F172A]/95 border border-slate-200 dark:border-white/10 shadow-xl min-w-[144px]"
        >
          {railCategories.map((cat) => {
            const isActive = activeCategory === cat.id;
            const activeDot =
              cat.color === 'blue'
                ? 'bg-[#38BDF8]'
                : cat.color === 'slate'
                ? 'bg-slate-900 dark:bg-white'
                : 'bg-[#FF5A00]';
            return (
              <button
                key={cat.id}
                type="button"
                tabIndex={isVisible ? 0 : -1}
                onClick={() => handleSelect(cat.id)}
                aria-current={isActive ? 'true' : undefined}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-left transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900/10 dark:bg-white/10 text-slate-950 dark:text-white font-semibold'
                    : 'bg-transparent text-slate-500 dark:text-slate-400 font-medium hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 transform-gpu transition-[opacity,transform] duration-150 ease-out ${
                    isActive ? `${activeDot} scale-110` : 'bg-slate-500/50'
                  }`}
                />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
});
