import { PedidoDoc } from './comandasLogic';

export const OWNER_RECOVERY_EMAIL = 'arconburguer@gmail.com';
export const DEFAULT_ADMIN_PIN = '8787';
export const PIN_HASH_DOMAIN = 'arcon-burguer:pin-v1';
export const RECOVERY_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutos

export type MetricsPeriodFilter =
  | 'hoje'
  | 'ontem'
  | 'semana'
  | 'mes'
  | 'ano'
  | 'mes_especifico';

export type MetricsOriginFilter = 'todos' | 'local' | 'delivery';

export type RevenueChartRange = '7d' | 'mes' | 'ano';

export interface BrasiliaDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number;
  minute: number;
  dayOfWeek: number; // 0 = Sun, 1 = Mon, ... 6 = Sat
  dateKey: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
}

export interface RevenueKPIs {
  hojeTotal: number;
  hojePedidos: number;
  ontemTotal: number;
  ontemPedidos: number;
  hojeVsOntemPct: number | null; // null when ontemTotal === 0 and hojeTotal === 0
  semanaTotal: number;
  semanaPedidos: number;
  mesTotal: number;
  mesPedidos: number;
  anoTotal: number;
  anoPedidos: number;
  ticketMedioMes: number;
  ticketMedioPeriodo: number;
  totalPedidosPeriodo: number;
  faturamentoPeriodo: number;
}

export interface RevenueChartPoint {
  key: string;
  label: string;
  fullLabel: string;
  total: number;
  orderCount: number;
}

export interface OriginSplitMetrics {
  localTotal: number;
  localCount: number;
  localPct: number;
  deliveryTotal: number;
  deliveryCount: number;
  deliveryPct: number;
  grandTotal: number;
  grandCount: number;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function sanitizePinInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 4);
}

export function isValidRecoveryCodeFormat(code: string): boolean {
  return /^\d{6}$/.test(code.trim());
}

/**
 * Pure TypeScript SHA-256 (FIPS 180-4) so PIN hashing works identically in
 * browser, WebViews without HTTPS subtle crypto, and Node unit tests.
 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

export function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export function hashAdminPin(pin: string): string {
  return sha256HexSync(`${PIN_HASH_DOMAIN}:${pin.trim()}`);
}

export function hashRecoveryCode(code: string): string {
  return sha256HexSync(`${PIN_HASH_DOMAIN}:recovery:${code.trim()}`);
}

export const DEFAULT_ADMIN_PIN_HASH = hashAdminPin(DEFAULT_ADMIN_PIN);

export function verifyAdminPin(
  candidatePin: string,
  storedPinHash?: string | null
): boolean {
  if (!isValidPinFormat(candidatePin)) return false;
  const targetHash =
    typeof storedPinHash === 'string' && storedPinHash.trim().length >= 16
      ? storedPinHash.trim()
      : DEFAULT_ADMIN_PIN_HASH;
  return hashAdminPin(candidatePin) === targetHash;
}

export function generateSixDigitRecoveryCode(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(arr[0] % 1_000_000).padStart(6, '0');
  }
  return String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
}

export function verifyRecoveryCode(
  candidateCode: string,
  storedCodeHash: string | null | undefined,
  expiresAtMs: number | null | undefined,
  nowMs: number = Date.now()
): { valid: boolean; reason?: 'invalid_format' | 'expired' | 'mismatch' } {
  const clean = candidateCode.trim();
  if (!isValidRecoveryCodeFormat(clean)) {
    return { valid: false, reason: 'invalid_format' };
  }
  if (!storedCodeHash || !expiresAtMs || nowMs > expiresAtMs) {
    return { valid: false, reason: 'expired' };
  }
  if (hashRecoveryCode(clean) !== storedCodeHash) {
    return { valid: false, reason: 'mismatch' };
  }
  return { valid: true };
}

/**
 * Extracts calendar components in America/Sao_Paulo (Brasília) timezone.
 */
export function getBrasiliaDateParts(ms: number): BrasiliaDateParts {
  const safeMs = Number.isFinite(ms) && ms > 0 ? ms : Date.now();
  const date = new Date(safeMs);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }

  const year = Number(map.year) || date.getUTCFullYear();
  const month = Number(map.month) || date.getUTCMonth() + 1;
  const day = Number(map.day) || date.getUTCDate();
  const rawHour = Number(map.hour);
  const hour = Number.isFinite(rawHour) ? rawHour % 24 : 0;
  const minute = Number(map.minute) || 0;

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dayOfWeek = weekdayMap[map.weekday] ?? 0;
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');

  return {
    year,
    month,
    day,
    hour,
    minute,
    dayOfWeek,
    dateKey: `${year}-${mm}-${dd}`,
    monthKey: `${year}-${mm}`,
  };
}

function addDaysToDateKey(year: number, month: number, day: number, deltaDays: number): {
  year: number;
  month: number;
  day: number;
  dateKey: string;
} {
  const utc = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = utc.getUTCFullYear();
  const m = utc.getUTCMonth() + 1;
  const d = utc.getUTCDate();
  return {
    year: y,
    month: m,
    day: d,
    dateKey: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  };
}

/**
 * Formats timestamp as "DD/MM/YYYY • HH:mm" in Brasília time.
 */
export function formatOrderHistoryDateTimeBR(ms: number): string {
  const p = getBrasiliaDateParts(ms);
  const dd = String(p.day).padStart(2, '0');
  const mm = String(p.month).padStart(2, '0');
  const hh = String(p.hour).padStart(2, '0');
  const min = String(p.minute).padStart(2, '0');
  return `${dd}/${mm}/${p.year} • ${hh}:${min}`;
}

/**
 * Orders that legitimately count toward revenue (excludes canceled and unconfirmed pending delivery).
 */
export function isRevenueEligibleOrder(order: PedidoDoc): boolean {
  return order.statusConfirmacao === 'confirmado';
}

export function getOrderReferenceMs(order: PedidoDoc): number {
  return order.createdAtMs;
}

export function getWeekStartDateKey(nowParts: BrasiliaDateParts): string {
  // Week starts on Monday (ISO / Brazil business week)
  const offsetFromMonday = (nowParts.dayOfWeek + 6) % 7;
  return addDaysToDateKey(
    nowParts.year,
    nowParts.month,
    nowParts.day,
    -offsetFromMonday
  ).dateKey;
}

export function getYesterdayDateKey(nowParts: BrasiliaDateParts): string {
  return addDaysToDateKey(nowParts.year, nowParts.month, nowParts.day, -1).dateKey;
}

export function matchesPeriodFilter(
  orderMs: number,
  period: MetricsPeriodFilter,
  nowMs: number = Date.now(),
  specificMonthKey?: string // YYYY-MM
): boolean {
  const nowParts = getBrasiliaDateParts(nowMs);
  const orderParts = getBrasiliaDateParts(orderMs);

  switch (period) {
    case 'hoje':
      return orderParts.dateKey === nowParts.dateKey;
    case 'ontem':
      return orderParts.dateKey === getYesterdayDateKey(nowParts);
    case 'semana': {
      const startKey = getWeekStartDateKey(nowParts);
      return orderParts.dateKey >= startKey && orderParts.dateKey <= nowParts.dateKey;
    }
    case 'mes':
      return orderParts.monthKey === nowParts.monthKey;
    case 'ano':
      return orderParts.year === nowParts.year;
    case 'mes_especifico':
      return Boolean(specificMonthKey) && orderParts.monthKey === specificMonthKey;
    default:
      return true;
  }
}

export function filterHistoryOrders(
  orders: ReadonlyArray<PedidoDoc>,
  options: {
    period: MetricsPeriodFilter;
    origin: MetricsOriginFilter;
    specificMonthKey?: string;
    nowMs?: number;
  }
): PedidoDoc[] {
  const nowMs = options.nowMs ?? Date.now();
  return [...orders]
    .filter((order) => {
      if (!isRevenueEligibleOrder(order)) return false;
      if (options.origin !== 'todos' && order.tipo !== options.origin) {
        return false;
      }
      return matchesPeriodFilter(
        getOrderReferenceMs(order),
        options.period,
        nowMs,
        options.specificMonthKey
      );
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

export function computeRevenueKPIs(
  orders: ReadonlyArray<PedidoDoc>,
  filteredOrders: ReadonlyArray<PedidoDoc>,
  nowMs: number = Date.now()
): RevenueKPIs {
  const nowParts = getBrasiliaDateParts(nowMs);
  const yesterdayKey = getYesterdayDateKey(nowParts);
  const weekStartKey = getWeekStartDateKey(nowParts);

  let hojeTotal = 0;
  let hojePedidos = 0;
  let ontemTotal = 0;
  let ontemPedidos = 0;
  let semanaTotal = 0;
  let semanaPedidos = 0;
  let mesTotal = 0;
  let mesPedidos = 0;
  let anoTotal = 0;
  let anoPedidos = 0;

  for (const order of orders) {
    if (!isRevenueEligibleOrder(order)) continue;
    const p = getBrasiliaDateParts(getOrderReferenceMs(order));

    if (p.dateKey === nowParts.dateKey) {
      hojeTotal += order.total;
      hojePedidos++;
    }
    if (p.dateKey === yesterdayKey) {
      ontemTotal += order.total;
      ontemPedidos++;
    }
    if (p.dateKey >= weekStartKey && p.dateKey <= nowParts.dateKey) {
      semanaTotal += order.total;
      semanaPedidos++;
    }
    if (p.monthKey === nowParts.monthKey) {
      mesTotal += order.total;
      mesPedidos++;
    }
    if (p.year === nowParts.year) {
      anoTotal += order.total;
      anoPedidos++;
    }
  }

  let faturamentoPeriodo = 0;
  for (const o of filteredOrders) {
    faturamentoPeriodo += o.total;
  }

  let hojeVsOntemPct: number | null = null;
  if (ontemTotal > 0) {
    hojeVsOntemPct = Math.round(((hojeTotal - ontemTotal) / ontemTotal) * 100);
  } else if (hojeTotal > 0) {
    hojeVsOntemPct = 100;
  }

  return {
    hojeTotal: roundCurrency(hojeTotal),
    hojePedidos,
    ontemTotal: roundCurrency(ontemTotal),
    ontemPedidos,
    hojeVsOntemPct,
    semanaTotal: roundCurrency(semanaTotal),
    semanaPedidos,
    mesTotal: roundCurrency(mesTotal),
    mesPedidos,
    anoTotal: roundCurrency(anoTotal),
    anoPedidos,
    ticketMedioMes: mesPedidos > 0 ? roundCurrency(mesTotal / mesPedidos) : 0,
    ticketMedioPeriodo:
      filteredOrders.length > 0
        ? roundCurrency(faturamentoPeriodo / filteredOrders.length)
        : 0,
    totalPedidosPeriodo: filteredOrders.length,
    faturamentoPeriodo: roundCurrency(faturamentoPeriodo),
  };
}

export function computeOriginSplit(
  orders: ReadonlyArray<PedidoDoc>
): OriginSplitMetrics {
  let localTotal = 0;
  let localCount = 0;
  let deliveryTotal = 0;
  let deliveryCount = 0;

  for (const o of orders) {
    if (!isRevenueEligibleOrder(o)) continue;
    if (o.tipo === 'local') {
      localTotal += o.total;
      localCount++;
    } else {
      deliveryTotal += o.total;
      deliveryCount++;
    }
  }

  const grandTotal = roundCurrency(localTotal + deliveryTotal);
  const grandCount = localCount + deliveryCount;

  const localPct =
    grandTotal > 0 ? Math.round((localTotal / grandTotal) * 100) : 0;
  const deliveryPct = grandTotal > 0 ? 100 - localPct : 0;

  return {
    localTotal: roundCurrency(localTotal),
    localCount,
    localPct,
    deliveryTotal: roundCurrency(deliveryTotal),
    deliveryCount,
    deliveryPct,
    grandTotal,
    grandCount,
  };
}

const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const MONTH_FULL_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function buildRevenueChartSeries(
  orders: ReadonlyArray<PedidoDoc>,
  range: RevenueChartRange,
  nowMs: number = Date.now(),
  originFilter: MetricsOriginFilter = 'todos',
  specificMonthKey?: string
): RevenueChartPoint[] {
  const nowParts = getBrasiliaDateParts(nowMs);
  const eligible = orders.filter(
    (o) =>
      isRevenueEligibleOrder(o) &&
      (originFilter === 'todos' || o.tipo === originFilter)
  );

  if (range === '7d') {
    const buckets = new Map<string, RevenueChartPoint>();
    const orderedKeys: string[] = [];

    for (let offset = -6; offset <= 0; offset++) {
      const target = addDaysToDateKey(
        nowParts.year,
        nowParts.month,
        nowParts.day,
        offset
      );
      const utcDay = new Date(
        Date.UTC(target.year, target.month - 1, target.day)
      ).getUTCDay();
      const dd = String(target.day).padStart(2, '0');
      const mm = String(target.month).padStart(2, '0');
      orderedKeys.push(target.dateKey);
      buckets.set(target.dateKey, {
        key: target.dateKey,
        label: `${WEEKDAY_SHORT_PT[utcDay]} ${dd}`,
        fullLabel: `${WEEKDAY_SHORT_PT[utcDay]}, ${dd}/${mm}/${target.year}`,
        total: 0,
        orderCount: 0,
      });
    }

    for (const o of eligible) {
      const p = getBrasiliaDateParts(getOrderReferenceMs(o));
      const b = buckets.get(p.dateKey);
      if (b) {
        b.total = roundCurrency(b.total + o.total);
        b.orderCount++;
      }
    }

    return orderedKeys.map((k) => buckets.get(k)!);
  }

  if (range === 'mes') {
    let targetYear = nowParts.year;
    let targetMonth = nowParts.month;
    if (specificMonthKey && /^\d{4}-\d{2}$/.test(specificMonthKey)) {
      const [yStr, mStr] = specificMonthKey.split('-');
      targetYear = Number(yStr) || nowParts.year;
      targetMonth = Number(mStr) || nowParts.month;
    }
    const daysInMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
    const mm = String(targetMonth).padStart(2, '0');
    const buckets = new Map<string, RevenueChartPoint>();
    const orderedKeys: string[] = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dd = String(d).padStart(2, '0');
      const key = `${targetYear}-${mm}-${dd}`;
      orderedKeys.push(key);
      buckets.set(key, {
        key,
        label: dd,
        fullLabel: `${dd}/${mm}/${targetYear}`,
        total: 0,
        orderCount: 0,
      });
    }

    for (const o of eligible) {
      const p = getBrasiliaDateParts(getOrderReferenceMs(o));
      const b = buckets.get(p.dateKey);
      if (b) {
        b.total = roundCurrency(b.total + o.total);
        b.orderCount++;
      }
    }

    return orderedKeys.map((k) => buckets.get(k)!);
  }

  // range === 'ano'
  const targetYear = nowParts.year;
  const buckets = new Map<string, RevenueChartPoint>();
  const orderedKeys: string[] = [];

  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0');
    const key = `${targetYear}-${mm}`;
    orderedKeys.push(key);
    buckets.set(key, {
      key,
      label: MONTH_SHORT_PT[m - 1],
      fullLabel: `${MONTH_FULL_PT[m - 1]} de ${targetYear}`,
      total: 0,
      orderCount: 0,
    });
  }

  for (const o of eligible) {
    const p = getBrasiliaDateParts(getOrderReferenceMs(o));
    const b = buckets.get(p.monthKey);
    if (b) {
      b.total = roundCurrency(b.total + o.total);
      b.orderCount++;
    }
  }

  return orderedKeys.map((k) => buckets.get(k)!);
}

/**
 * Generates selectable Month/Year options (last 12 months + any older month present in orders).
 */
export function buildAvailableMonthOptions(
  orders: ReadonlyArray<PedidoDoc>,
  nowMs: number = Date.now()
): Array<{ value: string; label: string }> {
  const nowParts = getBrasiliaDateParts(nowMs);
  const keys = new Set<string>();

  for (let i = 0; i < 12; i++) {
    const utc = new Date(Date.UTC(nowParts.year, nowParts.month - 1 - i, 1));
    const y = utc.getUTCFullYear();
    const m = utc.getUTCMonth() + 1;
    keys.add(`${y}-${String(m).padStart(2, '0')}`);
  }

  for (const o of orders) {
    if (!isRevenueEligibleOrder(o)) continue;
    const p = getBrasiliaDateParts(getOrderReferenceMs(o));
    keys.add(p.monthKey);
  }

  return Array.from(keys)
    .sort((a, b) => b.localeCompare(a))
    .map((key) => {
      const [yStr, mStr] = key.split('-');
      const mIdx = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
      return {
        value: key,
        label: `${MONTH_FULL_PT[mIdx]} / ${yStr}`,
      };
    });
}
