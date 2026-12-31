import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ADICIONAIS,
  BEBIDAS,
  BURGERS_100G,
  BURGERS_150G,
  BurgerItem,
  MOLHO_EXTRA,
  MOLHOS,
  PORCOES,
  SimpleMenuItem,
} from '../data/menuData';
import { formatBRL } from '../utils/catalogLogic';
import {
  MenuCategoryDoc,
  MenuItemDoc,
  menuItemToBurgerItem,
} from '../utils/menuAdminLogic';
import {
  BurgerNameDisplay,
  DropletIcon,
  LineSubheading,
  PlusIcon,
  PressureGauge,
  PriceBrushTag,
  SearchIcon,
  SectionRibbon,
} from './BrandGraphics';
import {
  HorizontalCategoryBar,
  HorizontalCategoryItem,
} from './HorizontalCategoryBar';

interface MenuCatalogProps {
  onOpenSearch: () => void;
  onSelectBurger: (burger: BurgerItem) => void;
  onQuickAddSimple: (item: SimpleMenuItem, variantLabel?: string, priceOverride?: number) => void;
  categories?: MenuCategoryDoc[];
  items?: MenuItemDoc[];
  isUsingDefaultCatalog?: boolean;
}

const BurgerCard = memo(function BurgerCard({
  burger,
  imageUrl,
  onSelect,
}: {
  burger: BurgerItem;
  imageUrl?: string;
  onSelect: (burger: BurgerItem) => void;
}) {
  const handleSelectClick = useCallback(() => {
    onSelect(burger);
  }, [onSelect, burger]);

  return (
    <article
      data-reveal-card="true"
      className={`catalog-reveal-item relative rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[#FF5A00]/40 dark:hover:border-[#FF5A00]/45 transition-[border-color,opacity,transform] duration-200 ease-out ${
        burger.featuredFullWidth ? 'md:col-span-2' : ''
      }`}
    >
      <div className="flex flex-col gap-3">
        {imageUrl ? (
          <div className="w-full h-40 rounded-xl overflow-hidden bg-[#090E1A] border border-slate-200 dark:border-white/10">
            <img
              src={imageUrl}
              alt={burger.name}
              className="w-full h-full object-cover"
              loading="lazy"
              decoding="async"
            />
          </div>
        ) : null}

        {/* Top Row: Bicolor Name + Price Brush Tag */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <BurgerNameDisplay name={burger.name} styleType={burger.nameStyle} />
          </div>
          <PriceBrushTag formattedPrice={formatBRL(burger.price)} />
        </div>

        {/* Ingredients Description */}
        <p className="text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
          {burger.description}
        </p>

        {/* Sauce Highlight (Blue droplet or Amber droplet) */}
        {burger.sauceHighlight && (
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              burger.sauceMode === 'choice'
                ? 'text-[#0284C7] dark:text-[#38BDF8]'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            <DropletIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{burger.sauceHighlight}</span>
          </div>
        )}
      </div>

      {/* Bottom Row: Vector Pressure Gauge + Orange "+ Adicionar" Button */}
      <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
        <PressureGauge pressure={burger.pressure} burgerName={burger.name} />

        <button
          type="button"
          onClick={handleSelectClick}
          aria-label={`Adicionar ${burger.name} ao pedido`}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] active:scale-[0.98] text-white text-sm font-bold inline-flex items-center gap-1.5 shadow-sm shadow-[#FF5A00]/20 transition-[background-color,transform] duration-150 ease-out cursor-pointer whitespace-nowrap"
        >
          <PlusIcon className="w-4 h-4" />
          <span>Adicionar</span>
        </button>
      </div>
    </article>
  );
});

const SimpleListRow = memo(function SimpleListRow({
  item,
  description,
  imageUrl,
  accent,
  onQuickAdd,
}: {
  item: SimpleMenuItem;
  description?: string;
  imageUrl?: string;
  accent: 'orange' | 'blue' | 'silver';
  onQuickAdd: (item: SimpleMenuItem, variantLabel?: string, priceOverride?: number) => void;
}) {
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const activeVariant = item.variants ? item.variants[selectedVariantIdx] : undefined;
  const activePrice = activeVariant ? activeVariant.price : item.price;

  const handleQuickAddClick = useCallback(() => {
    onQuickAdd(item, activeVariant?.label, activePrice);
  }, [onQuickAdd, item, activeVariant?.label, activePrice]);

  const btnClasses =
    accent === 'blue'
      ? 'bg-[#0EA5E9] hover:bg-[#0284C7] text-white shadow-[#0EA5E9]/20'
      : accent === 'silver'
      ? 'bg-slate-800 hover:bg-slate-700 dark:bg-slate-200 dark:hover:bg-white text-white dark:text-slate-950'
      : 'bg-[#FF5A00] hover:bg-[#EA580C] text-white shadow-[#FF5A00]/20';

  return (
    <div className="flex items-center justify-between gap-2.5 py-2.5 sm:py-3 border-b border-slate-200/70 dark:border-white/[0.06] last:border-b-0 min-w-0">
      <div className="flex items-center gap-2.5 flex-1 min-w-0">
        {imageUrl ? (
          <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#090E1A] border border-slate-200 dark:border-white/10 shrink-0">
            <img
              src={imageUrl}
              alt={item.name}
              className="w-full h-full object-cover"
              loading="lazy"
              decoding="async"
            />
          </div>
        ) : null}

        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="text-sm sm:text-base font-medium text-slate-800 dark:text-slate-100 truncate">
              {item.name}
            </span>

            {/* Inline P / M selector for Batata */}
            {item.variants && (
              <div
                role="group"
                aria-label={`Tamanho de ${item.name}`}
                className="inline-flex items-center rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-[#1B2436] p-0.5 shrink-0"
              >
                {item.variants.map((variant, idx) => {
                  const active = idx === selectedVariantIdx;
                  return (
                    <button
                      key={variant.label}
                      type="button"
                      onClick={() => setSelectedVariantIdx(idx)}
                      aria-pressed={active}
                      aria-label={`${item.name} tamanho ${variant.label} (${formatBRL(variant.price)})`}
                      className={`min-w-[32px] h-7 px-2 rounded-md text-xs font-bold transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                        active
                          ? 'bg-[#FF5A00] text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {variant.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Dotted leader line */}
            <span
              aria-hidden="true"
              className="hidden sm:block flex-1 border-b border-dotted border-slate-300 dark:border-white/20 mx-1 translate-y-[2px]"
            />
          </div>

          {description ? (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
              {description}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F8FAFC] tabular-nums whitespace-nowrap">
          {formatBRL(activePrice)}
        </span>

        <button
          type="button"
          onClick={handleQuickAddClick}
          aria-label={`Adicionar ${item.name}${
            activeVariant ? ` tamanho ${activeVariant.label}` : ''
          } à sacola`}
          className={`w-11 h-11 rounded-xl inline-flex items-center justify-center shadow-sm active:scale-95 transition-[background-color,transform] duration-150 ease-out cursor-pointer shrink-0 ${btnClasses}`}
        >
          <PlusIcon className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
});

function toSimpleCategory(catId: string): SimpleMenuItem['category'] {
  if (catId === 'bebidas') return 'bebidas';
  if (catId === 'molhos') return 'molhos';
  return 'porcoes';
}

export const MenuCatalog = memo(function MenuCatalog({
  onOpenSearch,
  onSelectBurger,
  onQuickAddSimple,
  categories,
  items,
  isUsingDefaultCatalog = true,
}: MenuCatalogProps) {
  const catalogRef = useRef<HTMLDivElement | null>(null);
  const [activeBarCategoryId, setActiveBarCategoryId] = useState<string>('hamburgueres');

  const horizontalBarItems = useMemo<HorizontalCategoryItem[]>(() => {
    if (!categories || categories.length === 0) {
      return [
        { id: 'hamburgueres', label: 'Hambúrgueres', color: 'orange' },
        { id: 'porcoes', label: 'Porções', color: 'orange' },
        { id: 'bebidas', label: 'Bebidas', color: 'blue' },
        { id: 'molhos', label: 'Molhos', color: 'slate' },
      ];
    }
    return categories.map((cat) => ({
      id: cat.id,
      label: cat.nome,
      color: cat.cor,
    }));
  }, [categories]);

  const handleSelectHorizontalCategory = useCallback((id: string) => {
    setActiveBarCategoryId(id);
    const target = document.getElementById(`cat-${id}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Live Firestore grouping when admin has imported or added items
  const liveSections = useMemo(() => {
    if (isUsingDefaultCatalog || !items || items.length === 0) return null;

    const cats = categories && categories.length > 0 ? categories : [];
    const byCategory = new Map<string, MenuItemDoc[]>();
    for (const item of items) {
      const list = byCategory.get(item.categoriaId) ?? [];
      list.push(item);
      byCategory.set(item.categoriaId, list);
    }

    return cats
      .map((cat) => ({
        category: cat,
        items: (byCategory.get(cat.id) ?? []).sort((a, b) => a.ordem - b.ordem),
      }))
      .filter((section) => section.items.length > 0);
  }, [isUsingDefaultCatalog, categories, items]);

  // Lightweight IntersectionObserver Scroll Reveal with immediate unobserve (no permanent will-change)
  useEffect(() => {
    const root = catalogRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal-card="true"]'));
    if (cards.length === 0) return;

    const vh = window.innerHeight || 800;
    const toObserve: HTMLElement[] = [];

    for (const card of cards) {
      const rect = card.getBoundingClientRect();
      // Only animate cards strictly below the current viewport fold
      if (rect.top > vh * 0.96) {
        card.classList.add('catalog-reveal-pending');
        toObserve.push(card);
      }
    }

    if (toObserve.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const currentVh = window.innerHeight || 800;
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top <= currentVh) {
            const el = entry.target as HTMLElement;
            el.classList.remove('catalog-reveal-pending');
            el.classList.add('catalog-reveal-visible');
            observer.unobserve(el);
          }
        }
      },
      { rootMargin: '0px 0px 80px 0px', threshold: 0.01 }
    );

    for (const el of toObserve) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [liveSections]);

  return (
    <section
      id="catalogo"
      aria-label="Cardápio Digital Arcon Burguer"
      className="relative z-10 py-6 sm:py-10 scroll-mt-20"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        {/* Compact Catalog Header: Title left + 44x44 Search button right + inline micro-badges */}
        <div className="flex flex-col gap-3 pb-5 border-b border-slate-200 dark:border-white/10 min-w-0">
          <div className="flex items-center justify-between gap-4 min-w-0">
            <div className="min-w-0">
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide uppercase text-slate-900 dark:text-[#F8FAFC] leading-none">
                Cardápio Digital
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Feito na brasa de verdade • Monte e envie direto no WhatsApp
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Buscar no cardápio"
              className="w-11 h-11 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] hover:border-[#38BDF8] text-slate-700 dark:text-slate-100 inline-flex items-center justify-center shrink-0 transition-[border-color,color] duration-150 ease-out cursor-pointer"
            >
              <SearchIcon className="w-5 h-5" />
            </button>
          </div>

          {/* Inline micro-badges */}
          <div className="flex flex-wrap gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <span className="rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#111827] px-2.5 py-1 font-medium">
              🔥 Burgers na Brasa
            </span>
            <span className="rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#111827] px-2.5 py-1 font-medium">
              ❄️ Bebidas Geladas
            </span>
            <span className="rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#111827] px-2.5 py-1 font-medium">
              🍟 Batata P / M &amp; Coxinhas
            </span>
          </div>

          {/* Horizontal Category Bar (Mobile Touch Scroll + Desktop Thin Arrows) */}
          <HorizontalCategoryBar
            items={horizontalBarItems}
            activeId={activeBarCategoryId}
            onSelect={handleSelectHorizontalCategory}
            ariaLabel="Categorias do cardápio"
            testId="public-category-bar"
            className="mt-1"
          />
        </div>

        {/* #catalogo-categorias wraps all category sections */}
        <div
          id="catalogo-categorias"
          ref={catalogRef}
          className="mt-8 flex flex-col gap-12 sm:gap-14 min-w-0 pr-6 sm:pr-7 md:pr-36 xl:pr-0"
        >
          {liveSections ? (
            liveSections.map(({ category, items: sectionItems }, sectionIndex) => {
              const isBurgerCategory = category.id === 'hamburgueres';
              const isMolhosCategory = category.id === 'molhos';
              const ribbonVariant =
                category.cor === 'blue'
                  ? 'blue'
                  : category.cor === 'slate'
                  ? 'silver'
                  : 'orange';
              const lazyClass = sectionIndex > 0 ? 'catalog-section-lazy' : '';

              if (isBurgerCategory) {
                const line100 = sectionItems.filter((i) => i.subgrupo !== '150g');
                const line150 = sectionItems.filter((i) => i.subgrupo === '150g');

                return (
                  <section
                    key={category.id}
                    id={`cat-${category.id}`}
                    className={`w-full scroll-mt-24 ${lazyClass}`}
                  >
                    <div className="mb-6">
                      <SectionRibbon
                        title={category.nome.toUpperCase()}
                        variant={ribbonVariant}
                      />
                    </div>

                    {line100.length > 0 && (
                      <>
                        {line150.length > 0 && <LineSubheading label="LINHA 100g" />}
                        <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4">
                          {line100.map((docItem) => (
                            <BurgerCard
                              key={docItem.id}
                              burger={menuItemToBurgerItem(docItem)}
                              imageUrl={docItem.imagemUrl || undefined}
                              onSelect={onSelectBurger}
                            />
                          ))}
                        </div>
                      </>
                    )}

                    {line150.length > 0 && (
                      <div className={line100.length > 0 ? 'mt-10 w-full' : 'w-full'}>
                        <LineSubheading label="LINHA 150g - PREMIUM" />
                        <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4">
                          {line150.map((docItem) => (
                            <BurgerCard
                              key={docItem.id}
                              burger={menuItemToBurgerItem(docItem)}
                              imageUrl={docItem.imagemUrl || undefined}
                              onSelect={onSelectBurger}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                );
              }

              if (isMolhosCategory) {
                const molhosBase = sectionItems.filter(
                  (i) => i.subgrupo !== 'molho-extra' && i.subgrupo !== 'adicionais'
                );
                const molhoExtra = sectionItems.filter((i) => i.subgrupo === 'molho-extra');
                const adicionais = sectionItems.filter((i) => i.subgrupo === 'adicionais');
                const hasSubgroups = molhoExtra.length > 0 || adicionais.length > 0;

                if (hasSubgroups) {
                  return (
                    <section
                      key={category.id}
                      id={`cat-${category.id}`}
                      className={`w-full scroll-mt-24 ${lazyClass}`}
                    >
                      <div className="mb-3">
                        <SectionRibbon
                          title={`${category.nome.toUpperCase()} & ADICIONAIS`}
                          variant="silver"
                        />
                      </div>
                      <p className="text-sm text-slate-600 dark:text-[#94A3B8] mb-5">
                        Escolha os molhos e adicionais na hora de montar o seu burger.
                      </p>

                      <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="w-full flex flex-col gap-4">
                          {molhosBase.length > 0 && (
                            <div className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo p-4 sm:p-5">
                              <h3 className="font-display text-lg font-extrabold tracking-wider uppercase text-[#0284C7] dark:text-[#38BDF8] mb-2">
                                MOLHOS
                              </h3>
                              <div>
                                {molhosBase.map((docItem) => (
                                  <SimpleListRow
                                    key={docItem.id}
                                    item={{
                                      id: docItem.id,
                                      name: docItem.nome,
                                      price: docItem.preco,
                                      category: 'molhos',
                                      variants: docItem.variantes ?? undefined,
                                    }}
                                    description={docItem.descricao || undefined}
                                    imageUrl={docItem.imagemUrl || undefined}
                                    accent="blue"
                                    onQuickAdd={onQuickAddSimple}
                                  />
                                ))}
                              </div>
                            </div>
                          )}

                          {molhoExtra.length > 0 && (
                            <div className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo p-4 sm:p-5">
                              <h3 className="font-display text-lg font-extrabold tracking-wider uppercase text-[#EA580C] dark:text-[#FF5A00] mb-2">
                                MOLHO EXTRA
                              </h3>
                              <div>
                                {molhoExtra.map((docItem) => (
                                  <SimpleListRow
                                    key={docItem.id}
                                    item={{
                                      id: docItem.id,
                                      name: docItem.nome,
                                      price: docItem.preco,
                                      category: 'molho-extra',
                                      variants: docItem.variantes ?? undefined,
                                    }}
                                    description={docItem.descricao || undefined}
                                    imageUrl={docItem.imagemUrl || undefined}
                                    accent="orange"
                                    onQuickAdd={onQuickAddSimple}
                                  />
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {adicionais.length > 0 && (
                          <div className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo p-4 sm:p-5 h-full">
                            <h3 className="font-display text-lg font-extrabold tracking-wider uppercase text-slate-800 dark:text-slate-200 mb-2">
                              ADICIONAIS
                            </h3>
                            <div>
                              {adicionais.map((docItem) => (
                                <SimpleListRow
                                  key={docItem.id}
                                  item={{
                                    id: docItem.id,
                                    name: docItem.nome,
                                    price: docItem.preco,
                                    category: 'adicionais',
                                    variants: docItem.variantes ?? undefined,
                                  }}
                                  description={docItem.descricao || undefined}
                                  imageUrl={docItem.imagemUrl || undefined}
                                  accent="silver"
                                  onQuickAdd={onQuickAddSimple}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </section>
                  );
                }
              }

              return (
                <section
                  key={category.id}
                  id={`cat-${category.id}`}
                  className={`w-full scroll-mt-24 ${lazyClass}`}
                >
                  <div className="mb-5">
                    <SectionRibbon
                      title={category.nome.toUpperCase()}
                      variant={ribbonVariant}
                    />
                  </div>
                  <div className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo px-4 sm:px-6 py-2">
                    {sectionItems.map((docItem) => (
                      <SimpleListRow
                        key={docItem.id}
                        item={{
                          id: docItem.id,
                          name: docItem.nome,
                          price: docItem.preco,
                          category: toSimpleCategory(category.id),
                          variants: docItem.variantes ?? undefined,
                        }}
                        description={docItem.descricao || undefined}
                        imageUrl={docItem.imagemUrl || undefined}
                        accent={ribbonVariant}
                        onQuickAdd={onQuickAddSimple}
                      />
                    ))}
                  </div>
                </section>
              );
            })
          ) : (
            <>
              {/* 1. HAMBÚRGUERES (eager first catalog block for instant smooth entry) */}
              <section id="cat-hamburgueres" className="w-full scroll-mt-24">
                <div className="mb-6">
                  <SectionRibbon title="HAMBÚRGUERES" variant="orange" />
                </div>

                {/* LINHA 100g */}
                <LineSubheading label="LINHA 100g" />
                <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4">
                  {BURGERS_100G.map((burger) => (
                    <BurgerCard
                      key={burger.id}
                      burger={burger}
                      onSelect={onSelectBurger}
                    />
                  ))}
                </div>

                {/* LINHA 150g - PREMIUM */}
                <div className="mt-10 w-full">
                  <LineSubheading label="LINHA 150g - PREMIUM" />
                  <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4">
                    {BURGERS_150G.map((burger) => (
                      <BurgerCard
                        key={burger.id}
                        burger={burger}
                        onSelect={onSelectBurger}
                      />
                    ))}
                  </div>
                </div>
              </section>

              {/* 2. PORÇÕES (below-the-fold lazy rendering via content-visibility: auto) */}
              <section
                id="cat-porcoes"
                className="w-full scroll-mt-24 catalog-section-lazy"
              >
                <div className="mb-5">
                  <SectionRibbon title="PORÇÕES" variant="orange" />
                </div>
                <div className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo px-4 sm:px-6 py-2">
                  {PORCOES.map((item) => (
                    <SimpleListRow
                      key={item.id}
                      item={item}
                      accent="orange"
                      onQuickAdd={onQuickAddSimple}
                    />
                  ))}
                </div>
              </section>

              {/* 3. BEBIDAS (below-the-fold lazy rendering via content-visibility: auto) */}
              <section
                id="cat-bebidas"
                className="w-full scroll-mt-24 catalog-section-lazy"
              >
                <div className="mb-5">
                  <SectionRibbon title="BEBIDAS" variant="blue" />
                </div>
                <div className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo px-4 sm:px-6 py-2">
                  {BEBIDAS.map((item) => (
                    <SimpleListRow
                      key={item.id}
                      item={item}
                      accent="blue"
                      onQuickAdd={onQuickAddSimple}
                    />
                  ))}
                </div>
              </section>

              {/* 4. MOLHOS & ADICIONAIS (below-the-fold lazy rendering via content-visibility: auto) */}
              <section
                id="cat-molhos"
                className="w-full scroll-mt-24 catalog-section-lazy"
              >
                <div className="mb-3">
                  <SectionRibbon title="MOLHOS & ADICIONAIS" variant="silver" />
                </div>
                <p className="text-sm text-slate-600 dark:text-[#94A3B8] mb-5">
                  Escolha os molhos e adicionais na hora de montar o seu burger.
                </p>

                <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Left Column: MOLHOS + MOLHO EXTRA */}
                  <div className="w-full flex flex-col gap-4">
                    <div className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo p-4 sm:p-5">
                      <h3 className="font-display text-lg font-extrabold tracking-wider uppercase text-[#0284C7] dark:text-[#38BDF8] mb-2">
                        MOLHOS
                      </h3>
                      <div>
                        {MOLHOS.map((item) => (
                          <SimpleListRow
                            key={item.id}
                            item={item}
                            accent="blue"
                            onQuickAdd={onQuickAddSimple}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo p-4 sm:p-5">
                      <h3 className="font-display text-lg font-extrabold tracking-wider uppercase text-[#EA580C] dark:text-[#FF5A00] mb-2">
                        MOLHO EXTRA
                      </h3>
                      <div>
                        {MOLHO_EXTRA.map((item) => (
                          <SimpleListRow
                            key={item.id}
                            item={item}
                            accent="orange"
                            onQuickAdd={onQuickAddSimple}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right Column: ADICIONAIS */}
                  <div className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] card-brasa-gelo p-4 sm:p-5 h-full">
                    <h3 className="font-display text-lg font-extrabold tracking-wider uppercase text-slate-800 dark:text-slate-200 mb-2">
                      ADICIONAIS
                    </h3>
                    <div>
                      {ADICIONAIS.map((item) => (
                        <SimpleListRow
                          key={item.id}
                          item={item}
                          accent="silver"
                          onQuickAdd={onQuickAddSimple}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </section>
  );
});
