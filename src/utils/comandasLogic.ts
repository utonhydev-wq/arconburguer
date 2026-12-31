import { CartItem, getCartItemLineTotal } from './catalogLogic';

export type MesaTipo = 'individual' | 'conjunta';

export interface MesaDoc {
  id: string;
  nome: string;
  numero: number | null;
  tipo: MesaTipo;
  mesasOriginaisIds: string[];
  mesasOriginaisNomes: string[];
  ativa: boolean;
  createdAtMs: number;
}

export interface PedidoExtraItem {
  id: string;
  name: string;
  price: number;
}

export interface PedidoItem {
  itemId: string;
  name: string;
  quantity: number;
  unitBasePrice: number;
  variantLabel?: string;
  includedSauce?: string;
  extras: PedidoExtraItem[];
  notes?: string;
  lineTotal: number;
}

export type PedidoTipo = 'local' | 'delivery';

export type PedidoConfirmacaoStatus =
  | 'aguardando_confirmacao'
  | 'confirmado'
  | 'cancelado';

export type PedidoCozinhaStatus =
  | 'aguardando'
  | 'na_fila'
  | 'preparando'
  | 'pronto'
  | 'entregue';

export interface PedidoDoc {
  id: string;
  codigo: string;
  tipo: PedidoTipo;
  mesaId: string | null;
  mesaNome: string | null;
  mesaTipo: MesaTipo | null;
  clienteNome: string;
  whatsappCliente: string;
  whatsappNormalizado: string;
  modalidadeDelivery: 'delivery' | 'retirada' | null;
  endereco: string;
  formaPagamento: string;
  trocoPara: string;
  itens: PedidoItem[];
  total: number;
  observacoesGerais: string;
  statusConfirmacao: PedidoConfirmacaoStatus;
  statusCozinha: PedidoCozinhaStatus;
  solicitacaoAlteracao: boolean;
  solicitacaoAlteracaoEmMs: number | null;
  createdAtMs: number;
  finalizadoAtMs?: number | null;
}

export interface TableLinkParam {
  kind: MesaTipo;
  id: string;
}

export const ORDER_EDIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutos

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function normalizeBrazilWhatsApp(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return digits.slice(2);
  }
  return digits.slice(0, 11);
}

export function formatBrazilWhatsAppMask(raw: string): string {
  const digits = normalizeBrazilWhatsApp(raw);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function isValidBrazilWhatsApp(raw: string): boolean {
  const digits = normalizeBrazilWhatsApp(raw);
  if (digits.length !== 10 && digits.length !== 11) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  const ddd = Number(digits.slice(0, 2));
  if (!Number.isInteger(ddd) || ddd < 11 || ddd > 99) return false;
  if (digits.length === 11 && digits[2] !== '9') return false;
  return true;
}

export function buildDirectCustomerWhatsAppUrl(
  rawOrNormalized: string,
  text?: string
): string {
  const digits = normalizeBrazilWhatsApp(rawOrNormalized);
  const base = `https://wa.me/55${digits}`;
  if (!text) return base;
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function resolveTableLinkParam(search: string): TableLinkParam | null {
  try {
    const params = new URLSearchParams(search);
    const conjuntaId = params.get('mesaConjunta')?.trim();
    if (conjuntaId && SAFE_ID_REGEX.test(conjuntaId)) {
      return { kind: 'conjunta', id: conjuntaId };
    }
    const mesaId = params.get('mesa')?.trim();
    if (mesaId && SAFE_ID_REGEX.test(mesaId)) {
      return { kind: 'individual', id: mesaId };
    }
  } catch {
    // Ignore malformed query string
  }
  return null;
}

export function buildTableLinkUrl(
  origin: string,
  mesa: Pick<MesaDoc, 'id' | 'tipo'>
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const paramName = mesa.tipo === 'conjunta' ? 'mesaConjunta' : 'mesa';
  return `${cleanOrigin}/?${paramName}=${encodeURIComponent(mesa.id)}`;
}

export function getNextTableNumber(mesas: ReadonlyArray<MesaDoc>): number {
  let maxNum = 0;
  for (const m of mesas) {
    if (m.tipo === 'individual' && typeof m.numero === 'number' && m.numero > maxNum) {
      maxNum = m.numero;
    }
  }
  return maxNum + 1;
}

export function buildCombinedTableName(
  mesas: ReadonlyArray<Pick<MesaDoc, 'nome' | 'numero'>>
): string {
  const sorted = [...mesas].sort((a, b) => {
    const na = typeof a.numero === 'number' ? a.numero : Number.MAX_SAFE_INTEGER;
    const nb = typeof b.numero === 'number' ? b.numero : Number.MAX_SAFE_INTEGER;
    if (na !== nb) return na - nb;
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });

  const parts = sorted.map((m) => {
    if (typeof m.numero === 'number' && Number.isFinite(m.numero)) {
      return String(m.numero);
    }
    return m.nome.replace(/^mesa\s+/i, '').trim() || m.nome;
  });

  return `Mesa Conjunta (${parts.join(' + ')})`;
}

export function getRemainingEditSeconds(
  createdAtMs: number,
  nowMs: number = Date.now()
): number {
  if (!Number.isFinite(createdAtMs) || createdAtMs <= 0) return 0;
  const remainingMs = createdAtMs + ORDER_EDIT_WINDOW_MS - nowMs;
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / 1000);
}

export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function sortOrdersChronologically(
  orders: ReadonlyArray<PedidoDoc>
): PedidoDoc[] {
  return [...orders].sort((a, b) => {
    if (a.createdAtMs !== b.createdAtMs) {
      return a.createdAtMs - b.createdAtMs;
    }
    return a.id.localeCompare(b.id);
  });
}

export function getKitchenQueueOrders(
  orders: ReadonlyArray<PedidoDoc>
): PedidoDoc[] {
  return sortOrdersChronologically(
    orders.filter(
      (o) =>
        o.statusConfirmacao === 'confirmado' && o.statusCozinha !== 'entregue'
    )
  );
}

export function getPendingDeliveryOrders(
  orders: ReadonlyArray<PedidoDoc>
): PedidoDoc[] {
  return sortOrdersChronologically(
    orders.filter(
      (o) =>
        o.tipo === 'delivery' &&
        o.statusConfirmacao === 'aguardando_confirmacao'
    )
  );
}

export function getConfirmedDeliveryOrders(
  orders: ReadonlyArray<PedidoDoc>
): PedidoDoc[] {
  return sortOrdersChronologically(
    orders.filter(
      (o) =>
        o.tipo === 'delivery' &&
        o.statusConfirmacao === 'confirmado' &&
        o.statusCozinha !== 'entregue'
    )
  );
}

export function getActiveLocalOrders(
  orders: ReadonlyArray<PedidoDoc>
): PedidoDoc[] {
  return sortOrdersChronologically(
    orders.filter(
      (o) =>
        o.tipo === 'local' &&
        o.statusConfirmacao === 'confirmado' &&
        o.statusCozinha !== 'entregue'
    )
  );
}

export function getPendingEditAlertOrders(
  orders: ReadonlyArray<PedidoDoc>
): PedidoDoc[] {
  return sortOrdersChronologically(
    orders.filter(
      (o) =>
        o.solicitacaoAlteracao &&
        o.statusConfirmacao === 'confirmado' &&
        o.statusCozinha !== 'entregue'
    )
  );
}

export function findPendingDeliveryDuplicate(
  orders: ReadonlyArray<PedidoDoc>,
  rawPhone: string
): PedidoDoc | null {
  const normalized = normalizeBrazilWhatsApp(rawPhone);
  if (!normalized) return null;
  const matches = sortOrdersChronologically(
    orders.filter(
      (o) =>
        o.tipo === 'delivery' &&
        o.statusConfirmacao === 'aguardando_confirmacao' &&
        o.whatsappNormalizado === normalized
    )
  );
  return matches[0] ?? null;
}

export function countActiveComandasBadge(
  orders: ReadonlyArray<PedidoDoc>
): number {
  let count = 0;
  for (const o of orders) {
    if (o.statusConfirmacao === 'aguardando_confirmacao') {
      count++;
    } else if (
      o.statusConfirmacao === 'confirmado' &&
      o.statusCozinha !== 'entregue'
    ) {
      count++;
    }
  }
  return count;
}

export function recalculatePedidoItemLineTotal(
  item: Pick<PedidoItem, 'unitBasePrice' | 'extras' | 'quantity'>
): number {
  const extrasSum = item.extras.reduce((sum, e) => sum + e.price, 0);
  const unit = Math.max(0, item.unitBasePrice + extrasSum);
  return Math.round(unit * Math.max(1, item.quantity) * 100) / 100;
}

export function computePedidoTotal(
  items: ReadonlyArray<Pick<PedidoItem, 'lineTotal'>>
): number {
  const sum = items.reduce((acc, item) => acc + item.lineTotal, 0);
  return Math.round(sum * 100) / 100;
}

export function cartItemsToPedidoItems(cartItems: ReadonlyArray<CartItem>): PedidoItem[] {
  return cartItems.map((item) => {
    const cleanExtras: PedidoExtraItem[] = item.extras.map((e) => ({
      id: e.id,
      name: e.name,
      price: e.price,
    }));
    const entry: PedidoItem = {
      itemId: item.itemId,
      name: item.name,
      quantity: item.quantity,
      unitBasePrice: item.unitBasePrice,
      extras: cleanExtras,
      lineTotal: Math.round(getCartItemLineTotal(item) * 100) / 100,
    };
    if (item.variantLabel) entry.variantLabel = item.variantLabel;
    if (item.includedSauce) entry.includedSauce = item.includedSauce;
    if (item.notes && item.notes.trim()) entry.notes = item.notes.trim();
    return entry;
  });
}

export function generateShortOrderCode(nowMs: number = Date.now()): string {
  const suffix = String(nowMs % 10000).padStart(4, '0');
  return `#${suffix}`;
}

export function formatOrderTimeHHMM(createdAtMs: number): string {
  try {
    const d = new Date(createdAtMs);
    if (Number.isNaN(d.getTime())) return '--:--';
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return '--:--';
  }
}

export function formatOrderDateTimeBR(createdAtMs: number): string {
  try {
    const d = new Date(createdAtMs);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return '';
  }
}

export function getOriginLabel(order: Pick<PedidoDoc, 'tipo' | 'mesaNome' | 'modalidadeDelivery'>): string {
  if (order.tipo === 'local') {
    return order.mesaNome?.trim() || 'Mesa';
  }
  return order.modalidadeDelivery === 'retirada' ? 'Retirada' : 'Delivery';
}

export function getKitchenStatusMeta(status: PedidoCozinhaStatus): {
  label: string;
  nextStatus: PedidoCozinhaStatus | null;
  nextButtonLabel: string | null;
} {
  switch (status) {
    case 'na_fila':
      return {
        label: 'Na fila',
        nextStatus: 'preparando',
        nextButtonLabel: 'Iniciar preparo',
      };
    case 'preparando':
      return {
        label: 'Preparando',
        nextStatus: 'pronto',
        nextButtonLabel: 'Marcar Pronto',
      };
    case 'pronto':
      return {
        label: 'Pronto',
        nextStatus: 'entregue',
        nextButtonLabel: 'Finalizar / Entregue',
      };
    case 'entregue':
      return {
        label: 'Entregue',
        nextStatus: null,
        nextButtonLabel: null,
      };
    default:
      return {
        label: 'Aguardando',
        nextStatus: 'na_fila',
        nextButtonLabel: 'Enviar para fila',
      };
  }
}
