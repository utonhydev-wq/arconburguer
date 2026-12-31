import { GoogleGenAI } from '@google/genai';
import {
  AllowedExtractionMime,
  validateExtractionRequestBody,
} from '../src/utils/promoExtraction.ts';
import {
  MENU_EXTRACTION_ERROR_MESSAGE,
  MENU_EXTRACTION_MODELS,
  MenuExtractionResult,
  parseAndNormalizeExtractedMenu,
  SERVER_MENU_EXTRACTION_TIMEOUT_MS,
} from '../src/utils/menuAdminLogic.ts';

interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
  setHeader(name: string, value: string): void;
}

const MENU_EXTRACTION_SYSTEM_INSTRUCTION =
  'Você é um extrator preciso de cardápios de hamburgueria brasileira (Arcon Burguer). ' +
  'Leia apenas os itens, descrições, ingredientes e preços visíveis na imagem e responda estritamente em JSON válido, em português do Brasil, sem inventar dados que não estejam na imagem.';

const MENU_EXTRACTION_PROMPT =
  'Analise a imagem enviada (pode ser a foto de um único lanche/item ou a página/tabela de um cardápio com vários itens) e extraia todos os itens encontrados estritamente em JSON no formato:\n' +
  '{\n' +
  '  "items": [\n' +
  '    {\n' +
  '      "nome": "Nome curto do item ou lanche",\n' +
  '      "descricao": "Ingredientes ou descrição objetiva lida na imagem (ou string vazia se não houver)",\n' +
  '      "preco": "Preço formatado com vírgula, ex.: 24,00 (ou string vazia se não houver preço visível)",\n' +
  '      "categoriaSugerida": "Categoria mais adequada (ex.: Hambúrgueres, Porções, Bebidas, Molhos, Combos ou Sobremesas)"\n' +
  '    }\n' +
  '  ]\n' +
  '}\n' +
  'Se a imagem mostrar apenas 1 item, retorne um array "items" com 1 objeto. Se mostrar vários itens de cardápio, liste cada um como um objeto separado em "items".';

const MENU_EXTRACTION_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      description: 'Lista de itens do cardápio extraídos da imagem.',
      items: {
        type: 'object',
        properties: {
          nome: {
            type: 'string',
            description: 'Nome do lanche, bebida, porção ou item.',
          },
          descricao: {
            type: 'string',
            description: 'Ingredientes ou descrição visível na imagem (ou "").',
          },
          preco: {
            type: 'string',
            description: 'Preço formatado com vírgula (ex.: "24,00") ou "" se ausente.',
          },
          categoriaSugerida: {
            type: 'string',
            description: 'Categoria sugerida (ex.: "Hambúrgueres", "Porções", "Bebidas", "Molhos").',
          },
        },
        required: ['nome', 'descricao', 'preco', 'categoriaSugerida'],
      },
    },
  },
  required: ['items'],
} as const;

async function callGeminiMenuExtraction(
  ai: GoogleGenAI,
  model: (typeof MENU_EXTRACTION_MODELS)[number],
  imageBase64: string,
  mimeType: AllowedExtractionMime,
  timeoutMs: number
): Promise<MenuExtractionResult> {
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
        system_instruction: MENU_EXTRACTION_SYSTEM_INSTRUCTION,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: imageBase64,
          },
          {
            type: 'text',
            text: MENU_EXTRACTION_PROMPT,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: MENU_EXTRACTION_RESPONSE_SCHEMA,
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
    const normalized = parseAndNormalizeExtractedMenu(rawText);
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
      error: MENU_EXTRACTION_ERROR_MESSAGE,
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

  for (const model of MENU_EXTRACTION_MODELS) {
    try {
      const extracted = await callGeminiMenuExtraction(
        ai,
        model,
        validation.imageBase64,
        validation.mimeType,
        SERVER_MENU_EXTRACTION_TIMEOUT_MS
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
    error: MENU_EXTRACTION_ERROR_MESSAGE,
  });
}
