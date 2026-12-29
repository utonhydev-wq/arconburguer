import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, ChevronDownIcon } from './BrandGraphics';

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
  hint?: string;
}

interface CustomSelectProps<T extends string> {
  id: string;
  label: string;
  value: T;
  options: CustomSelectOption<T>[];
  onChange: (value: T) => void;
}

export function CustomSelect<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuStyle, setMenuStyle] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  }>({ top: 0, left: 0, width: 240, maxHeight: 240 });

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const gap = 6;
    const viewportMargin = 12;
    const spaceBelow = window.innerHeight - rect.bottom - gap - viewportMargin;
    const spaceAbove = rect.top - gap - viewportMargin;
    const estimatedMenuHeight = Math.min(260, options.length * 48 + 12);

    const openUpward = spaceBelow < Math.min(180, estimatedMenuHeight) && spaceAbove > spaceBelow;
    const availableSpace = Math.max(120, openUpward ? spaceAbove : spaceBelow);
    const maxHeight = Math.min(260, availableSpace);

    const top = openUpward
      ? Math.max(viewportMargin, rect.top - gap - Math.min(estimatedMenuHeight, maxHeight))
      : rect.bottom + gap;

    setMenuStyle({
      top,
      left: rect.left,
      width: rect.width,
      maxHeight,
    });
  }, [options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    computePosition();
  }, [open, computePosition]);

  useEffect(() => {
    if (!open) return;

    const handleCloseOnScrollOrResize = (event: Event) => {
      // Allow scrolling inside the dropdown menu itself
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) {
        return;
      }
      setOpen(false);
    };

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('scroll', handleCloseOnScrollOrResize, true);
    window.addEventListener('resize', handleCloseOnScrollOrResize);
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('scroll', handleCloseOnScrollOrResize, true);
      window.removeEventListener('resize', handleCloseOnScrollOrResize);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selectedOption = options.find((o) => o.value === value) ?? options[0];

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
      >
        {label}
      </label>

      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={`${id}-listbox`}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-left text-base sm:text-sm font-medium text-slate-900 dark:text-[#F8FAFC] flex items-center justify-between gap-2 hover:border-[#38BDF8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00] transition-colors cursor-pointer"
      >
        <span className="truncate">{selectedOption?.label}</span>
        <span
          className="inline-flex text-slate-500 dark:text-slate-400 transition-transform duration-150 shrink-0"
          style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
        >
          <ChevronDownIcon className="w-4 h-4" />
        </span>
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={`${id}-listbox`}
            role="listbox"
            aria-label={label}
            style={{
              position: 'fixed',
              top: `${menuStyle.top}px`,
              left: `${menuStyle.left}px`,
              width: `${menuStyle.width}px`,
              maxHeight: `${menuStyle.maxHeight}px`,
            }}
            className="z-[80] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] shadow-2xl p-1.5"
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-lg text-left text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#FF5A00]/15 text-[#EA580C] dark:text-[#FF5A00] font-semibold'
                      : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="block truncate">{opt.label}</span>
                    {opt.hint && (
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {opt.hint}
                      </span>
                    )}
                  </div>
                  {isSelected && <CheckIcon className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
