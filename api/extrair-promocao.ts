import { GoogleGenAI } from '@google/genai';
import {
  AllowedExtractionMime,
  EXTRACTION_MODELS,
  ExtractedPromotionData,
  parseAndNormalizeExtractedPromo,
  PROMO_EXTRACTION_ERROR_MESSAGE,
  SERVER_EXTRACTION_TIMEOUT_MS,
  validateExtractionRequestBody,
} from '../src/utils/promoExtraction.ts';

interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
  setHeader(name: string, value: string): void;
}

const EXTRACTION_SYSTEM_INSTRUCTION =
  'Você é um extrator preciso de dados de artes promocionais de hamburgueria brasileira. ' +
  'Leia apenas os textos e preços visíveis na imagem e responda estritamente em JSON válido, em português do Brasil, sem inventar informações que não apareçam na arte.';

const EXTRACTION_PROMPT =
  'Analise a imagem da promoção e extraia estritamente em JSON os seguintes campos:\n' +
  '- "titulo": string curta e chamativa com o título principal da promoção (ex.: "PROMOÇÃO DE FIM DE ANO").\n' +
  '- "descricao": string objetiva listando os lanches, itens, molhos e condições visíveis na arte.\n' +
  '- "precoDe": string numérica formatada com vírgula do preço antigo/original (ex.: "32,00"), ou "" se não houver preço antigo.\n' +
  '- "precoPor": string numérica formatada com vírgula do preço promocional atual (ex.: "20,00"), ou "" se não houver preço.';

const EXTRACTION_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    titulo: {
      type: 'string',
      description: 'Título curto e chamativo da promoção (ex.: "PROMOÇÃO DE FIM DE ANO").',
    },
    descricao: {
      type: 'string',
      description: 'Descrição objetiva com os itens e condições lidos na arte.',
    },
    precoDe: {
      type: 'string',
      description: 'Preço antigo formatado com vírgula (ex.: "32,00") ou "" se ausente.',
    },
    precoPor: {
      type: 'string',
      description: 'Preço promocional formatado com vírgula (ex.: "20,00") ou "" se ausente.',
    },
  },
  required: ['titulo', 'descricao', 'precoDe', 'precoPor'],
} as const;

async function callGeminiModelWithTimeout(
  ai: GoogleGenAI,
  model: (typeof EXTRACTION_MODELS)[number],
  imageBase64: string,
  mimeType: AllowedExtractionMime,
  timeoutMs: number
): Promise<ExtractedPromotionData> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`Timeout ao consultar ${model}`));
    }, timeoutMs);
  });

  try {
    const requestPromise = ai.interactions.create(
      {
        model,
        system_instruction: EXTRACTION_SYSTEM_INSTRUCTION,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: imageBase64,
          },
          {
            type: 'text',
            text: EXTRACTION_PROMPT,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: EXTRACTION_RESPONSE_SCHEMA,
        },
        store: false,
      },
      {
        timeout_ms: timeoutMs,
        fetch_options: { signal: controller.signal },
      }
    );

    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    const rawText = interaction.output_text ?? '';
    const normalized = parseAndNormalizeExtractedPromo(rawText);
    if (!normalized) {
      throw new Error(`Resposta JSON inválida do modelo ${model}`);
    }
    return normalized;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

function parseBodyIfNeeded(rawBody: unknown): unknown {
  if (typeof rawBody === 'string') {
    try {
      return JSON.parse(rawBody);
    } catch {
      return null;
    }
  }
  return rawBody;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Método não permitido.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({
      error: PROMO_EXTRACTION_ERROR_MESSAGE,
      code: 'GEMINI_KEY_UNAVAILABLE',
    });
    return;
  }

  const parsedBody = parseBodyIfNeeded(req.body);
  const validation = validateExtractionRequestBody(parsedBody);
  if (!validation.valid) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  let lastError: unknown = null;

  for (const model of EXTRACTION_MODELS) {
    try {
      const extracted = await callGeminiModelWithTimeout(
        ai,
        model,
        validation.imageBase64,
        validation.mimeType,
        SERVER_EXTRACTION_TIMEOUT_MS
      );
      res.status(200).json(extracted);
      return;
    } catch (err) {
      lastError = err;
      // Automatically falls through to fallback model (gemini-3.8-flash)
    }
  }

  const statusCode = isQuotaError(lastError) ? 429 : 502;
  res.status(statusCode).json({
    error: PROMO_EXTRACTION_ERROR_MESSAGE,
  });
}
