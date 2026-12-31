export const EXTRACTION_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
] as const;

export const SERVER_EXTRACTION_TIMEOUT_MS = 30_000;
export const CLIENT_EXTRACTION_TIMEOUT_MS = 35_000;

export const ALLOWED_EXTRACTION_MIMES = [
  'image/webp',
  'image/jpeg',
  'image/png',
] as const;

export type AllowedExtractionMime = (typeof ALLOWED_EXTRACTION_MIMES)[number];

/**
 * Compressed images from <canvas> target <= 220 KB (~295k base64 chars).
 * 450k base64 chars (~337 KB raw) leaves comfortable headroom while blocking oversized payloads.
 */
export const MAX_EXTRACTION_BASE64_CHARS = 450_000;

export const PROMO_EXTRACTION_ERROR_MESSAGE =
  'Não foi possível ler a imagem agora. Preencha os campos manualmente.';

export interface ExtractedPromotionData {
  titulo: string;
  descricao: string;
  precoDe: string;
  precoPor: string;
}

export interface ParsedDataUrlImage {
  imageBase64: string;
  mimeType: AllowedExtractionMime;
}

const DATA_URL_RE = /^data:(image\/(?:webp|jpeg|jpg|png));base64,([A-Za-z0-9+/=\s]+)$/i;
const BASE64_ONLY_RE = /^[A-Za-z0-9+/=]+$/;

export function normalizeAllowedMime(raw: unknown): AllowedExtractionMime | null {
  if (typeof raw !== 'string') return null;
  const lower = raw.trim().toLowerCase();
  if (lower === 'image/jpg' || lower === 'image/jpeg') return 'image/jpeg';
  if (lower === 'image/webp') return 'image/webp';
  if (lower === 'image/png') return 'image/png';
  return null;
}

/**
 * Parses a client-compressed data URL ("data:image/webp;base64,...") into { imageBase64, mimeType }.
 */
export function parseDataUrlImage(dataUrl: string): ParsedDataUrlImage | null {
  if (typeof dataUrl !== 'string') return null;
  const trimmed = dataUrl.trim();
  const match = DATA_URL_RE.exec(trimmed);
  if (!match) return null;

  const mimeType = normalizeAllowedMime(match[1]);
  if (!mimeType) return null;

  const imageBase64 = match[2].replace(/\s+/g, '');
  if (!imageBase64 || imageBase64.length > MAX_EXTRACTION_BASE64_CHARS) {
    return null;
  }
  if (!BASE64_ONLY_RE.test(imageBase64)) {
    return null;
  }
  return { imageBase64, mimeType };
}

/**
 * Strictly validates an incoming request body for /api/extrair-promocao.
 * Strips all extraneous/personal fields and allows only valid compressed image payloads.
 */
export function validateExtractionRequestBody(
  body: unknown
):
  | { valid: true; imageBase64: string; mimeType: AllowedExtractionMime }
  | { valid: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Corpo da requisição inválido.' };
  }

  const record = body as Record<string, unknown>;
  const rawBase64 = typeof record.imageBase64 === 'string' ? record.imageBase64.trim() : '';
  const rawMime = record.mimeType;

  // Allow either full data URL in imageBase64 or separate imageBase64 + mimeType
  if (rawBase64.startsWith('data:')) {
    const parsed = parseDataUrlImage(rawBase64);
    if (!parsed) {
      return { valid: false, error: 'Imagem inválida ou acima do limite permitido.' };
    }
    return { valid: true, ...parsed };
  }

  const mimeType = normalizeAllowedMime(rawMime);
  if (!mimeType) {
    return {
      valid: false,
      error: 'Formato de imagem não suportado. Use WebP, JPEG ou PNG.',
    };
  }

  const cleanBase64 = rawBase64.replace(/\s+/g, '');
  if (!cleanBase64 || !BASE64_ONLY_RE.test(cleanBase64)) {
    return { valid: false, error: 'Conteúdo da imagem inválido.' };
  }

  if (cleanBase64.length > MAX_EXTRACTION_BASE64_CHARS) {
    return {
      valid: false,
      error: 'A imagem enviada está muito grande. Envie a foto comprimida.',
    };
  }

  return { valid: true, imageBase64: cleanBase64, mimeType };
}

/**
 * Normalizes any numeric or currency string ("R$ 32,00", "32.00", 20, "20,00")
 * into Brazilian decimal format ("32,00") or "" when absent/invalid.
 */
export function normalizeExtractedPrice(raw: unknown): string {
  if (raw === null || raw === undefined) return '';

  let num: number;
  if (typeof raw === 'number') {
    num = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    // Extract first numeric price token (e.g. "De R$ 32,00 cada" -> "32,00")
    const tokenMatch = /(\d{1,4}(?:[.,]\d{1,2})?)/.exec(
      trimmed.replace(/\.(?=\d{3}(?:[.,]|$))/g, '')
    );
    if (!tokenMatch) return '';
    num = Number(tokenMatch[1].replace(',', '.'));
  } else {
    return '';
  }

  if (!Number.isFinite(num) || num <= 0 || num > 10_000) {
    return '';
  }
  return num.toFixed(2).replace('.', ',');
}

function cleanTextField(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

/**
 * Safely parses Gemini JSON text output (including optional markdown fence cleanup)
 * and returns strictly typed, length-capped promotion fields.
 */
export function parseAndNormalizeExtractedPromo(
  rawText: string
): ExtractedPromotionData | null {
  if (typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // Strip optional ```json ... ``` wrapper if the model emitted one
  let jsonCandidate = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  // Extract outermost JSON object if surrounded by extra text
  const firstBrace = jsonCandidate.indexOf('{');
  const lastBrace = jsonCandidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    jsonCandidate = jsonCandidate.slice(firstBrace, lastBrace + 1);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonCandidate);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;
  const titulo = cleanTextField(obj.titulo, 120);
  const descricao = cleanTextField(obj.descricao, 500);
  const precoDe = normalizeExtractedPrice(obj.precoDe);
  const precoPor = normalizeExtractedPrice(obj.precoPor);

  if (!titulo && !descricao && !precoDe && !precoPor) {
    return null;
  }

  return { titulo, descricao, precoDe, precoPor };
}
