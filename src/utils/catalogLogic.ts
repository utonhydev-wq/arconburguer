import {
  ADICIONAIS,
  ALL_BURGERS,
  BEBIDAS,
  BRAND,
  BurgerItem,
  MOLHO_EXTRA,
  MOLHOS,
  PORCOES,
  SimpleMenuItem,
} from '../data/menuData';

export interface SelectedAddon {
  id: string;
  name: string;
  price: number;
  kind: 'molho-extra' | 'adicional';
}

export interface CartItem {
  cartKey: string;
  itemId: string;
  name: string;
  category: 'burger' | 'porcoes' | 'bebidas' | 'molhos' | 'promocao';
  unitBasePrice: number;
  variantLabel?: string;
  includedSauce?: string;
  extras: SelectedAddon[];
  notes?: string;
  quantity: number;
}

export type FulfillmentType = 'delivery' | 'retirada';
export type PaymentMethod =
  | 'Pix'
  | 'Dinheiro'
  | 'Cartão de Crédito'
  | 'Cartão de Débito';

export interface CheckoutFormData {
  fulfillment: FulfillmentType;
  customerName: string;
  customerWhatsapp?: string;
  address: string;
  paymentMethod: PaymentMethod;
  needsChange: boolean;
  changeFor: string;
}

export interface SearchResultEntry {
  kind: 'burger' | 'simple';
  categoryGroup: string;
  id: string;
  name: string;
  price: number;
  description?: string;
  burger?: BurgerItem;
  simple?: SimpleMenuItem;
  searchHaystack: string;
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function getCartItemUnitPrice(item: CartItem): number {
  const extrasTotal = item.extras.reduce((sum, extra) => sum + extra.price, 0);
  return item.unitBasePrice + extrasTotal;
}

export function getCartItemLineTotal(item: CartItem): number {
  return getCartItemUnitPrice(item) * item.quantity;
}

export function getCartSubtotal(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + getCartItemLineTotal(item), 0);
}

export function getCartCount(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function buildCartKey(params: {
  itemId: string;
  variantLabel?: string;
  includedSauce?: string;
  extras?: SelectedAddon[];
  notes?: string;
}): string {
  const extraIds = (params.extras ?? [])
    .map((e) => e.id)
    .sort()
    .join(',');
  const cleanNotes = (params.notes ?? '').trim().toLowerCase();
  return [
    params.itemId,
    params.variantLabel ?? '',
    params.includedSauce ?? '',
    extraIds,
    cleanNotes,
  ].join('|');
}

export interface PromotionCartInput {
  id: string;
  titulo: string;
  descricao?: string;
  precoPromocional: number;
}

export function summarizePromotionDescription(
  descricao?: string,
  maxLength = 140
): string | undefined {
  const collapsed = (descricao ?? '').replace(/\s+/g, ' ').trim();
  if (!collapsed) return undefined;
  if (collapsed.length <= maxLength) return collapsed;
  return `${collapsed.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

export function buildPromotionCartItem(promo: PromotionCartInput): CartItem {
  const cleanTitle = promo.titulo.trim() || 'Promoção Arcon';
  const itemId = `promo-${promo.id}`;
  const variantLabel = normalizeText(cleanTitle).includes('promocao')
    ? undefined
    : 'Promoção';
  const notes = summarizePromotionDescription(promo.descricao);
  const price =
    Number.isFinite(promo.precoPromocional) && promo.precoPromocional > 0
      ? Math.round(promo.precoPromocional * 100) / 100
      : 0;

  return {
    cartKey: buildCartKey({ itemId, variantLabel, notes }),
    itemId,
    name: cleanTitle,
    category: 'promocao',
    unitBasePrice: price,
    variantLabel,
    extras: [],
    notes,
    quantity: 1,
  };
}

export function getAllSearchableItems(): SearchResultEntry[] {
  const entries: SearchResultEntry[] = [];

  for (const burger of ALL_BURGERS) {
    const lineTag = burger.line === '150g' ? '150g premium' : '100g';
    entries.push({
      kind: 'burger',
      categoryGroup: 'Hambúrgueres',
      id: burger.id,
      name: burger.name,
      price: burger.price,
      description: burger.description,
      burger,
      searchHaystack: normalizeText(
        `${burger.name} hamburguer burger ${lineTag} pressao ${burger.pressure} ${burger.description} ${burger.sauceHighlight ?? ''}`
      ),
    });
  }

  for (const item of PORCOES) {
    const variantText = item.variants ? 'p m pequena media' : '';
    entries.push({
      kind: 'simple',
      categoryGroup: 'Porções',
      id: item.id,
      name: item.name,
      price: item.price,
      simple: item,
      searchHaystack: normalizeText(`${item.name} porcoes porcao acompanhamento ${variantText}`),
    });
  }

  for (const item of BEBIDAS) {
    entries.push({
      kind: 'simple',
      categoryGroup: 'Bebidas',
      id: item.id,
      name: item.name,
      price: item.price,
      simple: item,
      searchHaystack: normalizeText(`${item.name} bebidas bebida gelado`),
    });
  }

  for (const item of [...MOLHOS, ...MOLHO_EXTRA, ...ADICIONAIS]) {
    entries.push({
      kind: 'simple',
      categoryGroup: 'Molhos & Adicionais',
      id: item.id,
      name: item.name,
      price: item.price,
      simple: item,
      searchHaystack: normalizeText(`${item.name} molhos adicionais extra`),
    });
  }

  return entries;
}

export function filterCatalogItems(
  query: string,
  customEntries?: ReadonlyArray<SearchResultEntry>
): SearchResultEntry[] {
  const all = customEntries ? [...customEntries] : getAllSearchableItems();
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return all;

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  return all.filter((entry) =>
    tokens.every((token) => entry.searchHaystack.includes(token))
  );
}

export function validateCheckoutForm(
  form: CheckoutFormData,
  subtotal: number,
  options?: { requireWhatsapp?: boolean }
): { valid: boolean; errors: Partial<Record<keyof CheckoutFormData, string>> } {
  const errors: Partial<Record<keyof CheckoutFormData, string>> = {};

  if (!form.customerName.trim()) {
    errors.customerName = 'Informe seu nome para identificar o pedido.';
  }

  const shouldCheckWhatsapp =
    options?.requireWhatsapp === true || form.customerWhatsapp !== undefined;
  if (shouldCheckWhatsapp) {
    const rawDigits = (form.customerWhatsapp ?? '').replace(/\D/g, '');
    const normalized =
      (rawDigits.length === 12 || rawDigits.length === 13) &&
      rawDigits.startsWith('55')
        ? rawDigits.slice(2)
        : rawDigits;
    const ddd = Number(normalized.slice(0, 2));
    const isRepeated = /^(\d)\1+$/.test(normalized);
    const validPhone =
      (normalized.length === 10 || normalized.length === 11) &&
      !isRepeated &&
      Number.isInteger(ddd) &&
      ddd >= 11 &&
      ddd <= 99 &&
      (normalized.length !== 11 || normalized[2] === '9');

    if (!validPhone) {
      errors.customerWhatsapp =
        'Informe seu WhatsApp com DDD (ex.: (81) 99999-9999).';
    }
  }

  if (form.fulfillment === 'delivery' && !form.address.trim()) {
    errors.address = 'Informe o endereço completo para entrega.';
  }

  if (form.paymentMethod === 'Dinheiro' && form.needsChange) {
    const cleaned = form.changeFor.replace(/[^\d]/g, '');
    const numeric = Number(cleaned);
    if (!cleaned || Number.isNaN(numeric) || numeric <= 0) {
      errors.changeFor = 'Informe para quanto precisa de troco (ex: 50).';
    } else if (numeric < subtotal) {
      errors.changeFor = `O valor do troco deve ser maior ou igual ao subtotal (${formatBRL(subtotal)}).`;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function buildWhatsAppOrderMessage(
  items: CartItem[],
  form: CheckoutFormData,
  orderCode?: string
): string {
  const subtotal = getCartSubtotal(items);
  const lines: string[] = [];

  lines.push(
    orderCode
      ? `*NOVO PEDIDO ${orderCode} — ${BRAND.fullName}*`
      : `*NOVO PEDIDO — ${BRAND.fullName}*`
  );
  lines.push('');
  lines.push('*Itens do pedido:*');

  items.forEach((item, index) => {
    const variantSuffix = item.variantLabel ? ` (${item.variantLabel})` : '';
    const lineTotal = formatBRL(getCartItemLineTotal(item));
    lines.push(`${index + 1}. *${item.quantity}x ${item.name}${variantSuffix}* — ${lineTotal}`);

    if (item.includedSauce) {
      lines.push(`   • Molho incluso: ${item.includedSauce}`);
    }
    if (item.extras.length > 0) {
      const extrasList = item.extras
        .map((e) => `${e.name} (+${formatBRL(e.price)})`)
        .join(', ');
      lines.push(`   • Adicionais/Extras: ${extrasList}`);
    }
    if (item.notes && item.notes.trim()) {
      const label = item.category === 'promocao' ? 'Detalhes' : 'Obs.';
      lines.push(`   • ${label}: ${item.notes.trim()}`);
    }
  });

  lines.push('');
  lines.push(`*Subtotal:* ${formatBRL(subtotal)}`);
  if (form.fulfillment === 'delivery') {
    lines.push('_(Taxa de entrega a confirmar conforme o endereço)_');
  }

  lines.push('');
  lines.push(
    `*Tipo de pedido:* ${
      form.fulfillment === 'delivery' ? 'Delivery (Entrega)' : 'Retirada no Local'
    }`
  );
  lines.push(`*Cliente:* ${form.customerName.trim()}`);
  if (form.customerWhatsapp && form.customerWhatsapp.trim()) {
    lines.push(`*WhatsApp:* ${form.customerWhatsapp.trim()}`);
  }

  if (form.fulfillment === 'delivery') {
    lines.push(`*Endereço:* ${form.address.trim()}`);
  } else {
    lines.push(`*Retirada em:* ${BRAND.locationLabel}`);
  }

  lines.push(`*Pagamento:* ${form.paymentMethod}`);
  if (form.paymentMethod === 'Dinheiro') {
    if (form.needsChange && form.changeFor.trim()) {
      const amount = Number(form.changeFor.replace(/[^\d]/g, ''));
      lines.push(`*Troco para:* ${Number.isFinite(amount) && amount > 0 ? formatBRL(amount) : form.changeFor}`);
    } else {
      lines.push('*Troco:* Não precisa');
    }
  }

  lines.push('');
  lines.push('Enviado pelo Cardápio Digital Arcon Burguer');

  return lines.join('\n');
}

export function buildWhatsAppUrl(message: string): string {
  return `${BRAND.whatsappBaseUrl}?text=${encodeURIComponent(message)}`;
}
