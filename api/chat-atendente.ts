import { GoogleGenAI } from '@google/genai';
import {
  buildAtendenteSystemInstruction,
  buildChatConversationInput,
  CHAT_MODELS,
  cleanAssistantReplyText,
  SERVER_CHAT_TIMEOUT_MS,
  shouldShowWhatsAppCta,
  validateChatRequestBody,
} from '../src/utils/chatAtendente.ts';

interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
  setHeader(name: string, value: string): void;
}

async function callGeminiChatWithTimeout(
  ai: GoogleGenAI,
  model: (typeof CHAT_MODELS)[number],
  systemInstruction: string,
  inputText: string,
  timeoutMs: number
): Promise<string> {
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
        system_instruction: systemInstruction,
        input: inputText,
        store: false,
      },
      {
        timeout_ms: timeoutMs,
        fetch_options: { signal: controller.signal },
      }
    );

    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    const reply = cleanAssistantReplyText(interaction.output_text ?? '');
    if (!reply) {
      throw new Error(`Resposta vazia do modelo ${model}`);
    }
    return reply;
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
      error: 'Atendente IA temporariamente indisponível.',
      code: 'GEMINI_KEY_UNAVAILABLE',
    });
    return;
  }

  const parsedBody = parseBodyIfNeeded(req.body);
  const validation = validateChatRequestBody(parsedBody);
  if (!validation.valid) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const { messages, status, promocoesAtivas } = validation.data;
  const systemInstruction = buildAtendenteSystemInstruction(status, promocoesAtivas);
  const inputText = buildChatConversationInput(messages);
  const lastUserMessage =
    [...messages].reverse().find((m) => m.role === 'user')?.text ?? '';

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  let lastError: unknown = null;

  for (const model of CHAT_MODELS) {
    try {
      const reply = await callGeminiChatWithTimeout(
        ai,
        model,
        systemInstruction,
        inputText,
        SERVER_CHAT_TIMEOUT_MS
      );
      res.status(200).json({
        reply,
        showWhatsAppCta: shouldShowWhatsAppCta(lastUserMessage, reply),
      });
      return;
    } catch (err) {
      lastError = err;
      // Automatically falls through to fallback model (gemini-3.8-flash)
    }
  }

  const statusCode = isQuotaError(lastError) ? 429 : 502;
  res.status(statusCode).json({
    error: 'Não foi possível obter resposta do atendente agora.',
  });
}
