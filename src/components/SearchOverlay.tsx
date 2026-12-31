import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BurgerItem, POPULAR_SEARCHES, SimpleMenuItem } from '../data/menuData';
import {
  filterCatalogItems,
  formatBRL,
  normalizeText,
  SearchResultEntry,
} from '../utils/catalogLogic';
import {
  MenuCategoryDoc,
  MenuItemDoc,
  menuItemToBurgerItem,
} from '../utils/menuAdminLogic';
import { CloseIcon, PlusIcon, SearchIcon } from './BrandGraphics';

interface SearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectBurger: (burger: BurgerItem) => void;
  onQuickAddSimple: (item: SimpleMenuItem, variantLabel?: string, priceOverride?: number) => void;
  categories?: MenuCategoryDoc[];
  items?: MenuItemDoc[];
  isUsingDefaultCatalog?: boolean;
}

const DEFAULT_GROUP_ORDER = [
  'Hambúrgueres',
  'Porções',
  'Bebidas',
  'Molhos & Adicionais',
];

function toSimpleCategory(catId: string): SimpleMenuItem['category'] {
  if (catId === 'bebidas') return 'bebidas';
  if (catId === 'molhos') return 'molhos';
  return 'porcoes';
}

export const SearchOverlay = memo(function SearchOverlay({
  isOpen,
  onClose,
  onSelectBurger,
  onQuickAddSimple,
  categories,
  items,
  isUsingDefaultCatalog = true,
}: SearchOverlayProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const prevDocOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.documentElement.style.overflow = prevDocOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const liveSearchEntries = useMemo<SearchResultEntry[] | undefined>(() => {
    if (isUsingDefaultCatalog || !items || items.length === 0) return undefined;

    const catNameMap = new Map<string, string>();
    for (const cat of categories ?? []) {
      catNameMap.set(cat.id, cat.nome);
    }

    return items.map((item) => {
      const groupName =
        catNameMap.get(item.categoriaId) || item.categoriaNome || 'Cardápio';
      const isBurger =
        item.categoriaId === 'hamburgueres' ||
        item.subgrupo === '100g' ||
        item.subgrupo === '150g';

      if (isBurger) {
        const burger = menuItemToBurgerItem(item);
        return {
          kind: 'burger',
          categoryGroup: groupName,
          id: item.id,
          name: item.nome,
          price: item.preco,
          description: item.descricao || undefined,
          burger,
          searchHaystack: normalizeText(
            `${item.nome} ${groupName} hamburguer burger ${burger.line} ${item.descricao}`
          ),
        };
      }

      const simple: SimpleMenuItem = {
        id: item.id,
        name: item.nome,
        price: item.preco,
        category: toSimpleCategory(item.categoriaId),
        variants: item.variantes ?? undefined,
      };

      return {
        kind: 'simple',
        categoryGroup: groupName,
        id: item.id,
        name: item.nome,
        price: item.preco,
        description: item.descricao || undefined,
        simple,
        searchHaystack: normalizeText(`${item.nome} ${groupName} ${item.descricao}`),
      };
    });
  }, [isUsingDefaultCatalog, categories, items]);

  const filtered = useMemo(
    () => filterCatalogItems(query, liveSearchEntries),
    [query, liveSearchEntries]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, SearchResultEntry[]>();
    const orderedGroups =
      !isUsingDefaultCatalog && categories && categories.length > 0
        ? categories.map((c) => c.nome)
        : DEFAULT_GROUP_ORDER;

    for (const group of orderedGroups) {
      const groupItems = filtered.filter((entry) => entry.categoryGroup === group);
      if (groupItems.length > 0) {
        map.set(group, groupItems);
      }
    }

    for (const entry of filtered) {
      if (!map.has(entry.categoryGroup)) {
        const list = filtered.filter((e) => e.categoryGroup === entry.categoryGroup);
        map.set(entry.categoryGroup, list);
      }
    }
    return map;
  }, [filtered, isUsingDefaultCatalog, categories]);

  if (!isOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pesquisar no cardápio"
      className="fixed inset-0 z-[70] flex items-start md:items-center justify-center md:p-6"
    >
      {/* Solid translucent sibling backdrop (NO backdrop-blur) */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 bg-slate-950/75"
      />

      {/* Sibling Panel: 100dvh on mobile, max-w-2xl max-h-[82dvh] rounded-2xl on desktop */}
      <div className="relative z-10 w-full h-[100dvh] md:h-auto md:max-w-2xl md:max-h-[82dvh] md:rounded-2xl bg-[#FAF8F5] dark:bg-[#111827] border-0 md:border md:border-white/10 shadow-2xl flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        {/* Sticky Header */}
        <div className="shrink-0 p-4 border-b border-slate-200 dark:border-white/10 flex items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
              <SearchIcon className="w-4 h-4" />
            </span>
            <input
              ref={inputRef}
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar burger, ingrediente, batata, bebida..."
              aria-label="Buscar item no cardápio"
              className="w-full min-h-[44px] pl-10 pr-9 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Limpar busca"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="relative z-20 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF5A00] hover:text-[#FF5A00] transition-colors cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 flex flex-col gap-5">
          {/* Popular Searches Pills */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Buscas populares
            </p>
            <div className="flex flex-wrap gap-2">
              {POPULAR_SEARCHES.map((term) => {
                const isSelected = query.toLowerCase() === term.toLowerCase();
                return (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(isSelected ? '' : term)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#FF5A00] bg-[#FF5A00] text-white'
                        : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] text-slate-700 dark:text-slate-200 hover:border-[#38BDF8]'
                    }`}
                  >
                    {term}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Results */}
          {grouped.size === 0 ? (
            <div className="py-12 text-center">
              <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
                Nenhum item encontrado para “{query}”
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Tente buscar por cheddar, bacon, 150g, batata ou milk-shake.
              </p>
            </div>
          ) : (
            Array.from(grouped.entries()).map(([groupName, entries]) => (
              <div key={groupName}>
                <h3 className="font-display text-lg font-extrabold uppercase tracking-wider text-slate-900 dark:text-[#F8FAFC] mb-2.5 flex items-center justify-between">
                  <span>{groupName}</span>
                  <span className="text-xs font-sans font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {entries.length}
                  </span>
                </h3>

                <div className="flex flex-col gap-2">
                  {entries.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090E1A]/60 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                            {entry.name}
                          </span>
                          {entry.burger && (
                            <span className="text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8] shrink-0">
                              {entry.burger.line}
                            </span>
                          )}
                        </div>
                        {entry.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                            {entry.description}
                          </p>
                        )}
                        <p className="mt-1 text-sm font-bold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                          {entry.simple?.variants
                            ? `P ${formatBRL(entry.simple.variants[0].price)} / M ${formatBRL(
                                entry.simple.variants[1].price
                              )}`
                            : formatBRL(entry.price)}
                        </p>
                      </div>

                      {entry.kind === 'burger' && entry.burger ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectBurger(entry.burger!);
                          }}
                          className="min-h-[44px] px-3.5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                        >
                          Montar
                        </button>
                      ) : entry.simple?.variants ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {entry.simple.variants.map((v) => (
                            <button
                              key={v.label}
                              type="button"
                              onClick={() => onQuickAddSimple(entry.simple!, v.label, v.price)}
                              className="min-h-[44px] px-3 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                            >
                              + {v.label}
                            </button>
                          ))}
                        </div>
                      ) : entry.simple ? (
                        <button
                          type="button"
                          onClick={() => onQuickAddSimple(entry.simple!)}
                          className={`min-h-[44px] px-3.5 rounded-xl text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            entry.categoryGroup === 'Bebidas'
                              ? 'bg-[#0EA5E9] hover:bg-[#0284C7]'
                              : 'bg-[#FF5A00] hover:bg-[#EA580C]'
                          }`}
                        >
                          <PlusIcon className="w-3.5 h-3.5" />
                          <span>Adicionar</span>
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
});
