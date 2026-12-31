import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CategoryAccentColor } from '../utils/menuAdminLogic';

export interface HorizontalCategoryItem {
  id: string;
  label: string;
  count?: number;
  color?: CategoryAccentColor;
}

interface HorizontalCategoryBarProps {
  items: HorizontalCategoryItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel: string;
  testId?: string;
  className?: string;
}

export const HorizontalCategoryBar = memo(function HorizontalCategoryBar({
  items,
  activeId,
  onSelect,
  ariaLabel,
  testId,
  className = '',
}: HorizontalCategoryBarProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollArrows = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScrollLeft = el.scrollWidth - el.clientWidth;
    // Small 4px tolerance avoids flicker on fractional DPI screens
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScrollLeft - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    updateScrollArrows();

    const onScroll = () => updateScrollArrows();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateScrollArrows);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateScrollArrows();
      });
      resizeObserver.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateScrollArrows);
      resizeObserver?.disconnect();
    };
  }, [items, updateScrollArrows]);

  const scrollByStep = useCallback((direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * 240,
      behavior: 'smooth',
    });
  }, []);

  return (
    <div
      data-testid={testId}
      className={`relative flex items-center min-w-0 ${className}`}
    >
      {/* Desktop-only ultra-discreet left arrow (visible only when overflow exists to the left) */}
      {canScrollLeft && (
        <div className="hidden md:flex items-center absolute left-0 top-0 bottom-0 z-10 pr-4 bg-gradient-to-r from-[#FAF8F5] via-[#FAF8F5]/85 to-transparent dark:from-[#090E1A] dark:via-[#090E1A]/85 dark:to-transparent pointer-events-none">
          <button
            type="button"
            data-testid={testId ? `${testId}-arrow-left` : undefined}
            aria-label="Ver categorias anteriores"
            onClick={() => scrollByStep(-1)}
            className="pointer-events-auto w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#FF5A00] dark:hover:text-[#FF5A00] hover:bg-slate-200/60 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Horizontal scroll track: fluid touch drag on mobile, smooth wheel/arrow scroll on desktop */}
      <div
        ref={scrollerRef}
        role="tablist"
        aria-label={ariaLabel}
        className="w-full flex items-center gap-2 overflow-x-auto scroll-smooth no-scrollbar py-1 touch-pan-x"
      >
        {items.map((item) => {
          const isActive = item.id === activeId;
          const activeClasses =
            item.color === 'blue'
              ? 'border-[#38BDF8] bg-[#38BDF8]/18 text-[#0284C7] dark:text-[#38BDF8]'
              : 'border-[#FF5A00] bg-[#FF5A00] text-white shadow-sm shadow-[#FF5A00]/25';

          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelect(item.id)}
              className={`shrink-0 min-h-[40px] px-4 rounded-full border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                isActive
                  ? activeClasses
                  : 'border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-[#FF5A00]/60 dark:hover:border-[#FF5A00]/60'
              }`}
            >
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span
                  className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                    isActive
                      ? item.color === 'blue'
                        ? 'bg-[#38BDF8]/20 text-[#0284C7] dark:text-[#38BDF8]'
                        : 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-white/[0.08] text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Desktop-only ultra-discreet right arrow (visible only when overflow exists to the right) */}
      {canScrollRight && (
        <div className="hidden md:flex items-center absolute right-0 top-0 bottom-0 z-10 pl-4 bg-gradient-to-l from-[#FAF8F5] via-[#FAF8F5]/85 to-transparent dark:from-[#090E1A] dark:via-[#090E1A]/85 dark:to-transparent pointer-events-none">
          <button
            type="button"
            data-testid={testId ? `${testId}-arrow-right` : undefined}
            aria-label="Ver mais categorias"
            onClick={() => scrollByStep(1)}
            className="pointer-events-auto w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#FF5A00] dark:hover:text-[#FF5A00] hover:bg-slate-200/60 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
});
