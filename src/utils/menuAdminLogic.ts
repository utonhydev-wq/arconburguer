import {
  ADICIONAIS,
  BEBIDAS,
  BURGERS_100G,
  BURGERS_150G,
  BurgerItem,
  BurgerLine,
  BurgerNameStyle,
  BurgerSauceMode,
  CATEGORIES,
  MOLHO_EXTRA,
  MOLHOS,
  PORCOES,
} from '../data/menuData.ts';
import { normalizeExtractedPrice } from './promoExtraction.ts';

export const MENU_EXTRACTION_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
] as const;

export const SERVER_MENU_EXTRACTION_TIMEOUT_MS = 30_000;
export const CLIENT_MENU_EXTRACTION_TIMEOUT_MS = 35_000;

export const MENU_EXTRACTION_ERROR_MESSAGE =
  'Não foi possível ler os itens da imagem agora. Preencha os campos manualmente.';

export type CategoryAccentColor = 'orange' | 'blue' | 'slate';

export interface MenuCategoryDoc {
  id: string;
  nome: string;
  slug: string;
  cor: CategoryAccentColor;
  ordem: number;
  criadoEm?: unknown;
  atualizadoEm?: unknown;
}

export interface MenuItemVariant {
  label: string;
  price: number;
}

export interface MenuItemDoc {
  id: string;
  nome: string;
  descricao: string;
  preco: number;
  categoriaId: string;
  categoriaNome: string;
  imagemUrl: string;
  ativo: boolean;
  ordem: number;
  subgrupo?: string | null;
  pressao?: number | null;
  sauceMode?: BurgerSauceMode | null;
  sauceHighlight?: string | null;
  nameStyle?: BurgerNameStyle | null;
  featuredFullWidth?: boolean;
  variantes?: MenuItemVariant[] | null;
  criadoEm?: unknown;
  atualizadoEm?: unknown;
}

export interface MenuCategoryDraft {
  nome: string;
  cor: CategoryAccentColor;
  ordem: number;
}

export interface MenuItemDraft {
  nome: string;
  descricao: string;
  precoText: string;
  categoriaId: string;
  imagemUrl: string;
  ativo: boolean;
  ordem: number;
  subgrupo?: string | null;
  pressao?: number | null;
  sauceMode?: BurgerSauceMode | null;
  sauceHighlight?: string | null;
  nameStyle?: BurgerNameStyle | null;
  featuredFullWidth?: boolean;
  variantes?: MenuItemVariant[] | null;
}

export interface ExtractedMenuItem {
  nome: string;
  descricao: string;
  preco: string;
  categoriaSugerida: string;
}

export interface MenuExtractionResult {
  items: ExtractedMenuItem[];
}

export function slugifyCategory(input: string): string {
  const normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  return normalized || 'categoria';
}

export function parseMenuPriceInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const cleaned = trimmed
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .replace(/\.(?=\d{3}(?:[.,]|$))/g, '')
    .replace(',', '.');
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > 10_000) return null;
  return Math.round(num * 100) / 100;
}

export function formatMenuPriceForInput(price: number | null | undefined): string {
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return '';
  return price.toFixed(2).replace('.', ',');
}

export function createEmptyMenuItemDraft(
  defaultCategoryId = 'hamburgueres',
  nextOrder = 0
): MenuItemDraft {
  return {
    nome: '',
    descricao: '',
    precoText: '',
    categoriaId: defaultCategoryId,
    imagemUrl: '',
    ativo: true,
    ordem: nextOrder,
    subgrupo: null,
    pressao: null,
    sauceMode: null,
    sauceHighlight: null,
    nameStyle: null,
    featuredFullWidth: false,
    variantes: null,
  };
}

export function validateCategoryDraft(draft: MenuCategoryDraft): {
  valid: boolean;
  error?: string;
  nome?: string;
  slug?: string;
} {
  const nome = draft.nome.replace(/\s+/g, ' ').trim();
  if (nome.length < 2) {
    return { valid: false, error: 'Informe um nome de categoria com pelo menos 2 caracteres.' };
  }
  if (nome.length > 80) {
    return { valid: false, error: 'O nome da categoria deve ter no máximo 80 caracteres.' };
  }
  const slug = slugifyCategory(nome);
  return { valid: true, nome, slug };
}

export function validateMenuItemDraft(
  draft: MenuItemDraft,
  categories: MenuCategoryDoc[]
): {
  valid: boolean;
  error?: string;
  preco?: number;
  categoriaNome?: string;
} {
  const nome = draft.nome.replace(/\s+/g, ' ').trim();
  if (nome.length < 2) {
    return { valid: false, error: 'Informe o nome do item (mínimo 2 caracteres).' };
  }
  if (nome.length > 120) {
    return { valid: false, error: 'O nome do item deve ter no máximo 120 caracteres.' };
  }
  if (draft.descricao.trim().length > 500) {
    return { valid: false, error: 'A descrição deve ter no máximo 500 caracteres.' };
  }

  const preco = parseMenuPriceInput(draft.precoText);
  if (preco === null) {
    return { valid: false, error: 'Informe um preço válido maior que zero (ex.: 24,00).' };
  }

  const category = categories.find((c) => c.id === draft.categoriaId);
  if (!category) {
    return { valid: false, error: 'Selecione uma categoria válida para este item.' };
  }

  if (draft.imagemUrl && draft.imagemUrl.length > 350_000) {
    return {
      valid: false,
      error: 'A imagem está muito grande. Envie a foto novamente para comprimir.',
    };
  }

  return { valid: true, preco, categoriaNome: category.nome };
}

/**
 * Builds deterministic seed documents for 1-click migration of the current static menu
 * into Firestore collections (`categorias` and `cardapio`).
 */
export function buildDefaultCatalogSeed(): {
  categories: MenuCategoryDoc[];
  items: MenuItemDoc[];
} {
  const categories: MenuCategoryDoc[] = CATEGORIES.map((cat, index) => ({
    id: cat.id,
    nome: cat.label,
    slug: cat.id,
    cor: cat.color,
    ordem: index,
  }));

  const items: MenuItemDoc[] = [];
  let orderCounter = 0;

  const pushBurger = (b: BurgerItem) => {
    items.push({
      id: b.id,
      nome: b.name,
      descricao: b.description,
      preco: b.price,
      categoriaId: 'hamburgueres',
      categoriaNome: 'Hambúrgueres',
      imagemUrl: '',
      ativo: true,
      ordem: orderCounter++,
      subgrupo: b.line,
      pressao: b.pressure,
      sauceMode: b.sauceMode,
      sauceHighlight: b.sauceHighlight ?? null,
      nameStyle: b.nameStyle,
      featuredFullWidth: Boolean(b.featuredFullWidth),
      variantes: null,
    });
  };

  for (const b of BURGERS_100G) pushBurger(b);
  for (const b of BURGERS_150G) pushBurger(b);

  for (const p of PORCOES) {
    items.push({
      id: p.id,
      nome: p.name,
      descricao: '',
      preco: p.price,
      categoriaId: 'porcoes',
      categoriaNome: 'Porções',
      imagemUrl: '',
      ativo: true,
      ordem: orderCounter++,
      subgrupo: 'porcoes',
      pressao: null,
      sauceMode: null,
      sauceHighlight: null,
      nameStyle: null,
      featuredFullWidth: false,
      variantes: p.variants ?? null,
    });
  }

  for (const d of BEBIDAS) {
    items.push({
      id: d.id,
      nome: d.name,
      descricao: '',
      preco: d.price,
      categoriaId: 'bebidas',
      categoriaNome: 'Bebidas',
      imagemUrl: '',
      ativo: true,
      ordem: orderCounter++,
      subgrupo: 'bebidas',
      pressao: null,
      sauceMode: null,
      sauceHighlight: null,
      nameStyle: null,
      featuredFullWidth: false,
      variantes: null,
    });
  }

  for (const m of MOLHOS) {
    items.push({
      id: m.id,
      nome: m.name,
      descricao: 'Molho artesanal da casa',
      preco: m.price,
      categoriaId: 'molhos',
      categoriaNome: 'Molhos',
      imagemUrl: '',
      ativo: true,
      ordem: orderCounter++,
      subgrupo: 'molhos',
      pressao: null,
      sauceMode: null,
      sauceHighlight: null,
      nameStyle: null,
      featuredFullWidth: false,
      variantes: null,
    });
  }

  for (const extra of MOLHO_EXTRA) {
    items.push({
      id: extra.id,
      nome: extra.name,
      descricao: '',
      preco: extra.price,
      categoriaId: 'molhos',
      categoriaNome: 'Molhos',
      imagemUrl: '',
      ativo: true,
      ordem: orderCounter++,
      subgrupo: 'molho-extra',
      pressao: null,
      sauceMode: null,
      sauceHighlight: null,
      nameStyle: null,
      featuredFullWidth: false,
      variantes: null,
    });
  }

  for (const add of ADICIONAIS) {
    items.push({
      id: add.id,
      nome: add.name,
      descricao: '',
      preco: add.price,
      categoriaId: 'molhos',
      categoriaNome: 'Molhos',
      imagemUrl: '',
      ativo: true,
      ordem: orderCounter++,
      subgrupo: 'adicionais',
      pressao: null,
      sauceMode: null,
      sauceHighlight: null,
      nameStyle: null,
      featuredFullWidth: false,
      variantes: null,
    });
  }

  return { categories, items };
}

/**
 * Converts a Firestore MenuItemDoc that belongs to the burger category into a BurgerItem
 * so BurgerCard & BurgerModal continue working identically for live items.
 */
export function menuItemToBurgerItem(item: MenuItemDoc): BurgerItem {
  const line: BurgerLine = item.subgrupo === '150g' ? '150g' : '100g';
  const rawPressure = typeof item.pressao === 'number' ? Math.round(item.pressao) : 2;
  const pressure = Math.min(5, Math.max(1, rawPressure)) as 1 | 2 | 3 | 4 | 5;
  const sauceMode: BurgerSauceMode =
    item.sauceMode === 'choice' || item.sauceMode === 'cheddar' || item.sauceMode === 'none'
      ? item.sauceMode
      : 'choice';
  const nameStyle: BurgerNameStyle =
    item.nameStyle === 'r-gas' || item.nameStyle === 'psi' || item.nameStyle === 'gradient'
      ? item.nameStyle
      : 'r-gas';

  return {
    id: item.id,
    name: item.nome,
    line,
    price: item.preco,
    pressure,
    description: item.descricao || 'Preparado artesanalmente na brasa.',
    sauceMode,
    sauceHighlight: item.sauceHighlight ?? (sauceMode === 'choice' ? 'Molho à sua escolha' : undefined),
    nameStyle,
    featuredFullWidth: Boolean(item.featuredFullWidth),
  };
}

function cleanShortText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Parses Gemini JSON output for /api/extrair-cardapio into a sanitized list of items.
 * Supports `{ items: [...] }`, a single item object `{ nome, descricao, preco, categoriaSugerida }`,
 * or a bare JSON array `[...]`.
 */
export function parseAndNormalizeExtractedMenu(rawText: string): MenuExtractionResult | null {
  if (typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  let jsonCandidate = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const firstObj = jsonCandidate.indexOf('{');
  const firstArr = jsonCandidate.indexOf('[');
  if (firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)) {
    const lastArr = jsonCandidate.lastIndexOf(']');
    if (lastArr > firstArr) {
      jsonCandidate = jsonCandidate.slice(firstArr, lastArr + 1);
    }
  } else if (firstObj !== -1) {
    const lastObj = jsonCandidate.lastIndexOf('}');
    if (lastObj > firstObj) {
      jsonCandidate = jsonCandidate.slice(firstObj, lastObj + 1);
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonCandidate);
  } catch {
    return null;
  }

  let rawList: unknown[];
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) {
      rawList = obj.items;
    } else if (Array.isArray(obj.itens)) {
      rawList = obj.itens;
    } else if (typeof obj.nome === 'string' || typeof obj.titulo === 'string') {
      rawList = [obj];
    } else {
      return null;
    }
  } else {
    return null;
  }

  const normalized: ExtractedMenuItem[] = [];
  for (const entry of rawList.slice(0, 40)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    const nome = cleanShortText(record.nome ?? record.titulo, 120);
    const descricao = cleanShortText(record.descricao ?? record.ingredientes, 500);
    const preco = normalizeExtractedPrice(record.preco ?? record.valor);
    const categoriaSugerida = cleanShortText(
      record.categoriaSugerida ?? record.categoria,
      60
    );

    if (!nome && !preco) continue;
    normalized.push({
      nome: nome || 'Item do cardápio',
      descricao,
      preco,
      categoriaSugerida,
    });
  }

  if (normalized.length === 0) return null;
  return { items: normalized };
}

/**
 * Matches an AI-suggested category label (e.g. "Hambúrgueres", "Bebida", "Porção")
 * against the existing Firestore categories list, falling back to the first category.
 */
export function matchSuggestedCategoryId(
  suggested: string,
  categories: MenuCategoryDoc[],
  fallbackCategoryId?: string
): string {
  if (categories.length === 0) return fallbackCategoryId || 'hamburgueres';
  const norm = slugifyCategory(suggested || '');

  if (norm && norm !== 'categoria') {
    // 1. Direct slug or substring match against existing categories
    const direct = categories.find((cat) => {
      const catSlug = slugifyCategory(cat.nome);
      return (
        cat.id === norm ||
        cat.slug === norm ||
        catSlug === norm ||
        catSlug.includes(norm) ||
        norm.includes(catSlug)
      );
    });
    if (direct) return direct.id;

    // 2. Semantic keyword matching for Brazilian burger shop categories
    const keywordBuckets: Array<{ keywords: string[]; targets: string[] }> = [
      {
        keywords: ['burger', 'burguer', 'hamburguer', 'lanche', 'sanduiche', 'smash', 'artesanal', 'brasa'],
        targets: ['hamburgueres', 'burgers', 'lanches'],
      },
      {
        keywords: ['porc', 'batata', 'frita', 'coxinha', 'onion', 'petisco', 'acompanhamento', 'combo'],
        targets: ['porcoes', 'acompanhamentos', 'combos'],
      },
      {
        keywords: ['bebida', 'refri', 'coca', 'guarana', 'suco', 'agua', 'shake', 'milk', 'cerveja'],
        targets: ['bebidas'],
      },
      {
        keywords: ['molho', 'maionese', 'cheddar', 'adicional', 'extra', 'acrescimo', 'barbecue'],
        targets: ['molhos', 'adicionais'],
      },
    ];

    for (const bucket of keywordBuckets) {
      if (bucket.keywords.some((kw) => norm.includes(kw))) {
        const matched = categories.find((cat) => {
          const catSlug = slugifyCategory(cat.nome);
          return bucket.targets.some(
            (target) => cat.id.includes(target) || cat.slug.includes(target) || catSlug.includes(target)
          );
        });
        if (matched) return matched.id;
      }
    }
  }

  if (fallbackCategoryId && categories.some((c) => c.id === fallbackCategoryId)) {
    return fallbackCategoryId;
  }
  return categories[0].id;
}

/**
 * Formats active live Firestore categories + items into a concise plain-text menu summary
 * passed to Atendente Arcon so AI responses reflect real-time price and item updates.
 */
export function formatLiveMenuForAI(
  categories: MenuCategoryDoc[],
  items: MenuItemDoc[]
): string {
  const activeItems = items.filter((item) => item.ativo);
  if (activeItems.length === 0) return '';

  const sortedCategories = [...categories].sort((a, b) => a.ordem - b.ordem);
  const grouped = new Map<string, MenuItemDoc[]>();

  for (const item of activeItems) {
    const list = grouped.get(item.categoriaId) ?? [];
    list.push(item);
    grouped.set(item.categoriaId, list);
  }

  const lines: string[] = [];
  const usedCatIds = new Set<string>();

  for (const cat of sortedCategories) {
    const catItems = grouped.get(cat.id);
    if (!catItems || catItems.length === 0) continue;
    usedCatIds.add(cat.id);
    lines.push(`${cat.nome.toUpperCase()}:`);
    const sorted = [...catItems].sort((a, b) => a.ordem - b.ordem);
    for (const item of sorted) {
      const priceText =
        item.variantes && item.variantes.length > 0
          ? item.variantes.map((v) => `${v.label} R$ ${v.price.toFixed(2).replace('.', ',')}`).join(' / ')
          : `R$ ${item.preco.toFixed(2).replace('.', ',')}`;
      const descPart = item.descricao ? ` — ${item.descricao}` : '';
      lines.push(`- ${item.nome} (${priceText})${descPart}`);
    }
  }

  // Include any items whose categoryId isn't in sortedCategories
  for (const [catId, catItems] of grouped.entries()) {
    if (usedCatIds.has(catId) || catItems.length === 0) continue;
    const catTitle = catItems[0].categoriaNome || 'Outros';
    lines.push(`${catTitle.toUpperCase()}:`);
    for (const item of catItems) {
      const priceText = `R$ ${item.preco.toFixed(2).replace('.', ',')}`;
      const descPart = item.descricao ? ` — ${item.descricao}` : '';
      lines.push(`- ${item.nome} (${priceText})${descPart}`);
    }
  }

  return lines.join('\n').slice(0, 6000);
}
