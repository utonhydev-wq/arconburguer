import { BRAND } from '../data/menuData';
import { formatBRL } from './catalogLogic';

export interface Promotion {
  id: string;
  titulo: string;
  descricao: string;
  precoOriginal: number | null;
  precoPromocional: number;
  imagemUrl: string;
  ativa: boolean;
  agendada: boolean;
  dataInicio: string | null;
  dataFim: string | null;
  ordem: number;
  criadoEm?: number;
  isFallback?: boolean;
}

export interface PromotionDraft {
  titulo: string;
  descricao: string;
  precoOriginalText: string;
  precoPromocionalText: string;
  imagemUrl: string;
  ativa: boolean;
  agendada: boolean;
  dataInicio: string;
  dataFim: string;
  ordemText: string;
}

export interface ValidatedPromotionPayload {
  titulo: string;
  descricao: string;
  precoOriginal: number | null;
  precoPromocional: number;
  imagemUrl: string;
  ativa: boolean;
  agendada: boolean;
  dataInicio: string | null;
  dataFim: string | null;
  ordem: number;
}

/**
 * Schema boundaries synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const PROMOCAO_LIMITS = {
  TITULO_MIN: 2,
  TITULO_MAX: 120,
  DESCRICAO_MAX: 500,
  IMAGEM_URL_MAX: 350000,
  DATE_MAX: 40,
  PRICE_MAX: 10000,
  ORDEM_MAX: 10000,
} as const;

export const OFFICIAL_PROMO_PRESETS = [
  {
    label: 'Arte — Promoção de Fim de Ano (R$ 20,00)',
    url: '/assets/aistudio/image_c97aea4e.png',
  },
  {
    label: 'Arte — Promoção R$ 15,00 (R-410 / R-134b / R-32)',
    url: '/assets/aistudio/image_1c962098.png',
  },
] as const;

export const DEFAULT_PROMOTIONS: Promotion[] = [
  {
    id: 'promo-fim-de-ano',
    titulo: 'Promoção de Fim de Ano',
    descricao:
      'Rei das Curvas e Vácuo — De R$ 32,00 por apenas R$ 20,00 cada.',
    precoOriginal: 32,
    precoPromocional: 20,
    imagemUrl: '/assets/aistudio/image_c97aea4e.png',
    ativa: true,
    agendada: false,
    dataInicio: null,
    dataFim: null,
    ordem: 1,
    isFallback: true,
  },
  {
    id: 'promo-15-reais',
    titulo: 'Promoção R$ 15,00',
    descricao:
      'R-410 com Bacon, R-134b com Ovo e R-32 com Calabresa (Molho padrão: Maionese Caseira e Barbecue • Não possui adicional) — R$ 15,00 cada.',
    precoOriginal: null,
    precoPromocional: 15,
    imagemUrl: '/assets/aistudio/image_1c962098.png',
    ativa: true,
    agendada: false,
    dataInicio: null,
    dataFim: null,
    ordem: 2,
    isFallback: true,
  },
];

/**
 * Returns current wall-clock key in America/Sao_Paulo as "YYYY-MM-DDTHH:mm"
 * for deterministic comparison against Brasilia scheduled promotion windows.
 */
export function getBrasiliaNowKey(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`;
}

/**
 * Normalizes a schedule date string to comparable "YYYY-MM-DDTHH:mm" in Brasilia time.
 */
export function normalizeScheduleKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Already local YYYY-MM-DDTHH:mm
  const localMatch = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(trimmed);
  if (localMatch && !trimmed.endsWith('Z') && !/[+-]\d{2}:\d{2}$/.test(trimmed)) {
    return `${localMatch[1]}T${localMatch[2]}`;
  }

  // Date only YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00`;
  }

  // Full ISO timestamp with offset/Z -> convert to Brasilia wall clock
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return getBrasiliaNowKey(parsed);
  }
  return null;
}

export type PromotionScheduleState =
  | 'active'
  | 'paused'
  | 'scheduled-upcoming'
  | 'scheduled-expired';

export function getPromotionScheduleState(
  promo: Promotion,
  now: Date = new Date()
): PromotionScheduleState {
  if (!promo.ativa) return 'paused';
  if (!promo.agendada) return 'active';

  const nowKey = getBrasiliaNowKey(now);
  const startKey = normalizeScheduleKey(promo.dataInicio);
  const endKey = normalizeScheduleKey(promo.dataFim);

  if (startKey && nowKey < startKey) return 'scheduled-upcoming';
  if (endKey && nowKey > endKey) return 'scheduled-expired';
  return 'active';
}

export function isPromotionActiveNow(
  promo: Promotion,
  now: Date = new Date()
): boolean {
  return getPromotionScheduleState(promo, now) === 'active';
}

export function getVisiblePromotions(
  promotions: Promotion[],
  now: Date = new Date()
): Promotion[] {
  return promotions
    .filter((promo) => isPromotionActiveNow(promo, now))
    .sort((a, b) => {
      if (a.ordem !== b.ordem) return a.ordem - b.ordem;
      return (a.criadoEm ?? 0) - (b.criadoEm ?? 0);
    });
}

/**
 * Formats a schedule date string strictly in Brazilian format DD/MM/YYYY (optional time HH:mm).
 */
export function formatBrasiliaDateBR(
  raw: string | null | undefined,
  includeTime = false
): string {
  const key = normalizeScheduleKey(raw);
  if (!key) return '';
  const [datePart, timePart] = key.split('T');
  const [yyyy, mm, dd] = datePart.split('-');
  if (!yyyy || !mm || !dd) return '';
  const brDate = `${dd}/${mm}/${yyyy}`;
  return includeTime && timePart ? `${brDate} às ${timePart}` : brDate;
}

/**
 * Formats schedule badge text for storefront display.
 */
export function getPromotionValidityBadge(promo: Promotion): string | null {
  if (!promo.agendada) return null;
  const start = formatBrasiliaDateBR(promo.dataInicio, false);
  const end = formatBrasiliaDateBR(promo.dataFim, false);
  if (start && end) return `Válida de ${start} até ${end}`;
  if (end) return `Válida até ${end}`;
  if (start) return `A partir de ${start}`;
  return null;
}

/**
 * Parses Brazilian monetary/decimal string inputs ("20,00", "20.00", "15", "") without locking typing.
 */
export function parseBRLInput(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/^R\$\s*/i, '')
    .replace(/\s+/g, '');
  if (!cleaned) return null;

  // Support both "1.234,56" and "20,00" and "20.00"
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100) / 100;
}

export function formatNumberToBRLInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return value.toFixed(2).replace('.', ',');
}

export function validatePromotionDraft(draft: PromotionDraft): {
  valid: boolean;
  error?: string;
  payload?: ValidatedPromotionPayload;
} {
  const titulo = draft.titulo.trim();
  const descricao = draft.descricao.trim();
  const imagemUrl = draft.imagemUrl.trim();

  if (titulo.length < PROMOCAO_LIMITS.TITULO_MIN) {
    return { valid: false, error: 'Informe um título com pelo menos 2 caracteres.' };
  }
  if (titulo.length > PROMOCAO_LIMITS.TITULO_MAX) {
    return {
      valid: false,
      error: `O título pode ter no máximo ${PROMOCAO_LIMITS.TITULO_MAX} caracteres.`,
    };
  }
  if (descricao.length > PROMOCAO_LIMITS.DESCRICAO_MAX) {
    return {
      valid: false,
      error: `A descrição pode ter no máximo ${PROMOCAO_LIMITS.DESCRICAO_MAX} caracteres.`,
    };
  }

  const precoPromocional = parseBRLInput(draft.precoPromocionalText);
  if (
    precoPromocional === null ||
    precoPromocional <= 0 ||
    precoPromocional > PROMOCAO_LIMITS.PRICE_MAX
  ) {
    return { valid: false, error: 'Informe um preço promocional válido maior que zero.' };
  }

  let precoOriginal: number | null = null;
  if (draft.precoOriginalText.trim().length > 0) {
    const parsedOrig = parseBRLInput(draft.precoOriginalText);
    if (
      parsedOrig === null ||
      parsedOrig < 0 ||
      parsedOrig > PROMOCAO_LIMITS.PRICE_MAX
    ) {
      return { valid: false, error: 'Informe um preço "De" válido ou deixe em branco.' };
    }
    precoOriginal = parsedOrig > 0 ? parsedOrig : null;
  }

  if (!imagemUrl) {
    return { valid: false, error: 'Envie uma foto ou selecione uma imagem para a promoção.' };
  }
  if (imagemUrl.length > PROMOCAO_LIMITS.IMAGEM_URL_MAX) {
    return {
      valid: false,
      error: 'A imagem ficou muito pesada. Escolha outra foto menor.',
    };
  }

  const parsedOrdem = draft.ordemText.trim() ? Number(draft.ordemText.trim()) : 1;
  const ordem =
    Number.isFinite(parsedOrdem) && parsedOrdem >= 0
      ? Math.min(PROMOCAO_LIMITS.ORDEM_MAX, Math.floor(parsedOrdem))
      : 1;

  let dataInicio: string | null = null;
  let dataFim: string | null = null;

  if (draft.agendada) {
    dataInicio = normalizeScheduleKey(draft.dataInicio);
    dataFim = normalizeScheduleKey(draft.dataFim);

    if (!dataInicio && !dataFim) {
      return {
        valid: false,
        error: 'Informe ao menos a data de início ou a data de término do agendamento.',
      };
    }
    if (dataInicio && dataFim && dataFim <= dataInicio) {
      return {
        valid: false,
        error: 'A data/hora de término deve ser posterior ao início.',
      };
    }
  }

  return {
    valid: true,
    payload: {
      titulo,
      descricao,
      precoOriginal,
      precoPromocional,
      imagemUrl,
      ativa: draft.ativa,
      agendada: draft.agendada,
      dataInicio,
      dataFim,
      ordem,
    },
  };
}

export function buildPromotionWhatsAppUrl(promo: Promotion): string {
  const lines = [
    '*PEDIDO DE PROMOÇÃO — Arcon Burguer — Na Brasa*',
    '',
    `*${promo.titulo}*`,
    promo.descricao ? promo.descricao : '',
    promo.precoOriginal
      ? `De ${formatBRL(promo.precoOriginal)} por *${formatBRL(promo.precoPromocional)}*`
      : `Valor promocional: *${formatBRL(promo.precoPromocional)}*`,
    '',
    'Olá! Gostaria de pedir essa promoção.',
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

  return `${BRAND.whatsappBaseUrl}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function translateAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos. Confira os dados e tente novamente.';
    case 'auth/invalid-email':
      return 'Digite um endereço de e-mail válido.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    case 'auth/user-disabled':
      return 'Esta conta foi desativada. Verifique no painel de acesso.';
    case 'auth/network-request-failed':
      return 'Sem conexão com a internet no momento. Verifique seu sinal e tente novamente.';
    case 'auth/operation-not-allowed':
      return 'O acesso por e-mail e senha ainda precisa ser ativado nas configurações da conta.';
    default:
      return 'Não foi possível entrar agora. Confira seu e-mail e senha e tente novamente.';
  }
}

export const IMAGE_COMPRESSION_CONFIG = {
  MAX_DIMENSION: 900,
  INITIAL_QUALITY: 0.78,
  MAX_BYTES: 220 * 1024, // 220 KB
  QUALITY_STEPS: [0.78, 0.68, 0.58, 0.48, 0.38, 0.3] as readonly number[],
  FALLBACK_SCALES: [1, 0.85, 0.7, 0.55] as readonly number[],
} as const;

export interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: 'WebP' | 'JPEG';
}

const VALID_IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;

/**
 * Validates whether a selected file looks like a supported image (including phone camera files
 * that may omit MIME type on some mobile browsers).
 */
export function isLikelyImageFile(file: {
  type?: string;
  name?: string;
  size?: number;
}): boolean {
  if (!file || (typeof file.size === 'number' && file.size <= 0)) {
    return false;
  }
  const mime = (file.type ?? '').trim().toLowerCase();
  if (mime) {
    return mime.startsWith('image/');
  }
  return VALID_IMAGE_EXT_RE.test((file.name ?? '').trim());
}

/**
 * Proportionally scales width/height so neither side exceeds maxDim (never upscales).
 */
export function computeProportionalSize(
  width: number,
  height: number,
  maxDim: number = IMAGE_COMPRESSION_CONFIG.MAX_DIMENSION
): { width: number; height: number } {
  const safeW = Number.isFinite(width) && width > 0 ? width : 1;
  const safeH = Number.isFinite(height) && height > 0 ? height : 1;
  const longest = Math.max(safeW, safeH);
  const scale = longest > maxDim ? maxDim / longest : 1;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

/**
 * Returns the exact UTF-8 byte length of a data URL string (matching Firestore field storage size).
 */
export function estimateDataUrlBytes(dataUrl: string): number {
  return dataUrl.length;
}

export function formatFileSizeKB(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

async function decodeImageSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  // Prefer createImageBitmap when available (automatically respects EXIF orientation on mobile photos)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall through to HTMLImageElement loader for formats/browsers where createImageBitmap fails
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(
          new Error(
            'Não foi possível ler este arquivo como imagem. Escolha uma foto válida em JPG, PNG ou WebP.'
          )
        );
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Compresses any uploaded image (JPG, PNG, WebP or mobile photo) on the client using <canvas>:
 * - Proportionally resized to at most 900px (width/height)
 * - Exported as WebP (with JPEG fallback) starting at quality 0.78
 * - Progressively reduces quality (and scale if needed) until <= 220 KB
 */
export async function compressPromoImage(file: File): Promise<CompressedImageResult> {
  if (!isLikelyImageFile(file)) {
    throw new Error(
      'Arquivo inválido. Selecione uma imagem válida (JPG, PNG, WebP ou foto do celular).'
    );
  }

  const decoded = await decodeImageSource(file);
  try {
    if (decoded.width <= 0 || decoded.height <= 0) {
      throw new Error(
        'Não foi possível ler este arquivo como imagem. Escolha uma foto válida em JPG, PNG ou WebP.'
      );
    }

    const baseSize = computeProportionalSize(
      decoded.width,
      decoded.height,
      IMAGE_COMPRESSION_CONFIG.MAX_DIMENSION
    );

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Seu navegador não conseguiu processar a imagem selecionada.');
    }

    // Check once if this browser supports canvas WebP encoding
    canvas.width = 2;
    canvas.height = 2;
    const supportsWebP = canvas
      .toDataURL('image/webp', IMAGE_COMPRESSION_CONFIG.INITIAL_QUALITY)
      .startsWith('data:image/webp');

    let bestCandidate: CompressedImageResult | null = null;

    for (const scaleFactor of IMAGE_COMPRESSION_CONFIG.FALLBACK_SCALES) {
      const targetW = Math.max(1, Math.round(baseSize.width * scaleFactor));
      const targetH = Math.max(1, Math.round(baseSize.height * scaleFactor));

      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(decoded.source, 0, 0, targetW, targetH);

      if (supportsWebP) {
        for (const quality of IMAGE_COMPRESSION_CONFIG.QUALITY_STEPS) {
          const webpUrl = canvas.toDataURL('image/webp', quality);
          if (!webpUrl.startsWith('data:image/webp')) break;
          const bytes = estimateDataUrlBytes(webpUrl);
          const candidate: CompressedImageResult = {
            dataUrl: webpUrl,
            width: targetW,
            height: targetH,
            sizeBytes: bytes,
            format: 'WebP',
          };
          if (!bestCandidate || bytes < bestCandidate.sizeBytes) {
            bestCandidate = candidate;
          }
          if (bytes <= IMAGE_COMPRESSION_CONFIG.MAX_BYTES) {
            return candidate;
          }
        }
      }

      // JPEG fallback (fill dark brand canvas behind any transparent pixels)
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#090E1A';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.restore();

      for (const quality of IMAGE_COMPRESSION_CONFIG.QUALITY_STEPS) {
        const jpegUrl = canvas.toDataURL('image/jpeg', quality);
        const bytes = estimateDataUrlBytes(jpegUrl);
        const candidate: CompressedImageResult = {
          dataUrl: jpegUrl,
          width: targetW,
          height: targetH,
          sizeBytes: bytes,
          format: 'JPEG',
        };
        if (!bestCandidate || bytes < bestCandidate.sizeBytes) {
          bestCandidate = candidate;
        }
        if (bytes <= IMAGE_COMPRESSION_CONFIG.MAX_BYTES) {
          return candidate;
        }
      }
    }

    if (bestCandidate && bestCandidate.sizeBytes <= PROMOCAO_LIMITS.IMAGEM_URL_MAX) {
      return bestCandidate;
    }

    throw new Error(
      'A imagem continuou muito pesada mesmo após a compressão. Escolha outra foto menor.'
    );
  } finally {
    decoded.cleanup();
  }
}

export async function compressImageToDataUrl(file: File): Promise<string> {
  const result = await compressPromoImage(file);
  return result.dataUrl;
}

