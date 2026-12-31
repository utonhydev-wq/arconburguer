import {
  ADICIONAIS,
  BEBIDAS,
  BRAND,
  BURGERS_100G,
  BURGERS_150G,
  MOLHO_EXTRA,
  MOLHOS,
  PORCOES,
  PRESSURE_SCALE_GUIDE,
} from '../data/menuData.ts';
import { getStoreStatus, StoreStatus, WEEKLY_SCHEDULE } from './storeHours.ts';

export const CHAT_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
] as const;

export const SERVER_CHAT_TIMEOUT_MS = 25_000;
export const CLIENT_CHAT_TIMEOUT_MS = 30_000;
export const MAX_HISTORY_MESSAGES = 6;
export const MAX_MESSAGE_CHARS = 600;
export const MAX_PROMO_SUMMARIES = 20;

export interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface ChatPromoSummary {
  titulo: string;
  descricao: string;
  precoOriginal: number | null;
  precoPromocional: number;
  validade?: string | null;
}

export interface ChatStoreStatusContext {
  isOpen: boolean;
  compactLabel: 'Aberto' | 'Fechado';
  detailedLabel: string;
  currentTimeFormatted: string;
  closesAt: string | null;
  nextOpenText: string | null;
  liveMenuContext?: string;
}

export interface ValidatedChatRequest {
  messages: ChatHistoryMessage[];
  status: ChatStoreStatusContext;
  promocoesAtivas: ChatPromoSummary[];
}

export interface ChatPromotionLike {
  titulo: string;
  descricao: string;
  precoOriginal: number | null;
  precoPromocional: number;
  agendada?: boolean;
  dataInicio?: string | null;
  dataFim?: string | null;
}

function formatPriceBR(value: number): string {
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function sanitizePrice(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0 || raw > 10_000) {
    return null;
  }
  return Math.round(raw * 100) / 100;
}

/**
 * Slices strictly the last N messages (default 6) and strips all extra fields.
 */
export function sliceRecentChatHistory(
  messages: ReadonlyArray<{ sender?: string; role?: string; text: string }>,
  max: number = MAX_HISTORY_MESSAGES
): ChatHistoryMessage[] {
  const cleaned: ChatHistoryMessage[] = [];
  for (const item of messages) {
    const rawRole = item.role ?? item.sender;
    const role: 'user' | 'assistant' | null =
      rawRole === 'user' ? 'user' : rawRole === 'assistant' ? 'assistant' : null;
    if (!role) continue;
    const text = sanitizeText(item.text, MAX_MESSAGE_CHARS);
    if (!text) continue;
    cleaned.push({ role, text });
  }
  return cleaned.slice(-Math.max(1, max));
}

/**
 * Converts active Firestore promotions into compact, image-free summaries for the chat payload.
 */
export function buildChatPromoSummaries(
  promotions: ReadonlyArray<ChatPromotionLike>,
  getValidity?: (promo: ChatPromotionLike) => string | null
): ChatPromoSummary[] {
  const summaries: ChatPromoSummary[] = [];
  for (const promo of promotions.slice(0, MAX_PROMO_SUMMARIES)) {
    const titulo = sanitizeText(promo.titulo, 120);
    const precoPromocional = sanitizePrice(promo.precoPromocional);
    if (!titulo || precoPromocional === null) continue;
    const descricao = sanitizeText(promo.descricao, 300);
    const precoOriginal = sanitizePrice(promo.precoOriginal);
    const validade = getValidity ? sanitizeText(getValidity(promo), 80) || null : null;
    summaries.push({
      titulo,
      descricao,
      precoOriginal,
      precoPromocional,
      validade,
    });
  }
  return summaries;
}

export function buildChatStatusContext(status: StoreStatus): ChatStoreStatusContext {
  return {
    isOpen: Boolean(status.isOpen),
    compactLabel: status.isOpen ? 'Aberto' : 'Fechado',
    detailedLabel: sanitizeText(status.detailedLabel, 140),
    currentTimeFormatted: sanitizeText(status.currentTimeFormatted, 16),
    closesAt: status.closesAt ? sanitizeText(status.closesAt, 16) : null,
    nextOpenText: status.nextOpenText ? sanitizeText(status.nextOpenText, 80) : null,
  };
}

/**
 * Strictly validates and sanitizes the incoming /api/chat-atendente request body.
 * Strips all unknown or personal fields so no visitor PII ever reaches Gemini.
 */
export function validateChatRequestBody(
  body: unknown,
  now: Date = new Date()
):
  | { valid: true; data: ValidatedChatRequest }
  | { valid: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Corpo da requisição inválido.' };
  }

  const record = body as Record<string, unknown>;
  if (!Array.isArray(record.messages) || record.messages.length === 0) {
    return { valid: false, error: 'Envie ao menos uma mensagem para o atendente.' };
  }

  const sanitizedMessages: ChatHistoryMessage[] = [];
  for (const rawItem of record.messages) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) continue;
    const msg = rawItem as Record<string, unknown>;
    const role =
      msg.role === 'user' || msg.sender === 'user'
        ? 'user'
        : msg.role === 'assistant' || msg.sender === 'assistant'
        ? 'assistant'
        : null;
    if (!role) continue;
    const text = sanitizeText(msg.text, MAX_MESSAGE_CHARS);
    if (!text) continue;
    sanitizedMessages.push({ role, text });
  }

  const messages = sanitizedMessages.slice(-MAX_HISTORY_MESSAGES);
  if (messages.length === 0 || !messages.some((m) => m.role === 'user')) {
    return { valid: false, error: 'Mensagem inválida.' };
  }

  // Always prefer server-verified Brasilia status, accepting safe display fields from client if valid
  const serverStatus = buildChatStatusContext(getStoreStatus(now));
  let status = serverStatus;
  if (record.status && typeof record.status === 'object' && !Array.isArray(record.status)) {
    const rawStatus = record.status as Record<string, unknown>;
    const detailed = sanitizeText(rawStatus.detailedLabel, 140);
    if (typeof rawStatus.isOpen === 'boolean' && detailed) {
      status = {
        isOpen: rawStatus.isOpen,
        compactLabel: rawStatus.isOpen ? 'Aberto' : 'Fechado',
        detailedLabel: detailed,
        currentTimeFormatted:
          sanitizeText(rawStatus.currentTimeFormatted, 16) ||
          serverStatus.currentTimeFormatted,
        closesAt:
          typeof rawStatus.closesAt === 'string'
            ? sanitizeText(rawStatus.closesAt, 16) || null
            : serverStatus.closesAt,
        nextOpenText:
          typeof rawStatus.nextOpenText === 'string'
            ? sanitizeText(rawStatus.nextOpenText, 80) || null
            : serverStatus.nextOpenText,
      };
    }
  }

  const promocoesAtivas: ChatPromoSummary[] = [];
  if (Array.isArray(record.promocoesAtivas)) {
    for (const rawPromo of record.promocoesAtivas.slice(0, MAX_PROMO_SUMMARIES)) {
      if (!rawPromo || typeof rawPromo !== 'object' || Array.isArray(rawPromo)) continue;
      const p = rawPromo as Record<string, unknown>;
      const titulo = sanitizeText(p.titulo, 120);
      const precoPromocional = sanitizePrice(p.precoPromocional);
      if (!titulo || precoPromocional === null) continue;
      promocoesAtivas.push({
        titulo,
        descricao: sanitizeText(p.descricao, 300),
        precoOriginal: sanitizePrice(p.precoOriginal),
        precoPromocional,
        validade: sanitizeText(p.validade, 80) || null,
      });
    }
  }

  // Optional live menu context from Cloud Firestore (sanitized multiline plain text)
  if (typeof record.cardapio === 'string') {
    const cleanMenu = record.cardapio
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .trim()
      .slice(0, 6000);
    if (cleanMenu.length >= 10) {
      status = { ...status, liveMenuContext: cleanMenu };
    }
  }

  return {
    valid: true,
    data: {
      messages,
      status,
      promocoesAtivas,
    },
  };
}

function buildMenuCatalogContextText(): string {
  const burgers100 = BURGERS_100G.map(
    (b) =>
      `- ${b.name} (${formatPriceBR(b.price)} | Pressão ${b.pressure}/5): ${b.description}${
        b.sauceHighlight ? ` [${b.sauceHighlight}]` : ''
      }`
  ).join('\n');

  const burgers150 = BURGERS_150G.map(
    (b) =>
      `- ${b.name} (${formatPriceBR(b.price)} | Pressão ${b.pressure}/5): ${b.description}`
  ).join('\n');

  const porcoes = PORCOES.map((p) =>
    p.variants
      ? `- ${p.name}: ${p.variants
          .map((v) => `${v.label} ${formatPriceBR(v.price)}`)
          .join(' / ')}`
      : `- ${p.name}: ${formatPriceBR(p.price)}`
  ).join('\n');

  const bebidas = BEBIDAS.map((b) => `- ${b.name}: ${formatPriceBR(b.price)}`).join('\n');
  const molhos = MOLHOS.map((m) => `${m.name} (${formatPriceBR(m.price)})`).join(', ');
  const molhoExtra = MOLHO_EXTRA.map(
    (m) => `${m.name} (${formatPriceBR(m.price)})`
  ).join(', ');
  const adicionais = ADICIONAIS.map(
    (a) => `${a.name} (${formatPriceBR(a.price)})`
  ).join(', ');

  const pressureGuide = Object.values(PRESSURE_SCALE_GUIDE)
    .map((line) => `- ${line}`)
    .join('\n');

  return [
    'LINHA 100g (NA BRASA):',
    burgers100,
    '',
    'LINHA 150g - PREMIUM (NA BRASA):',
    burgers150,
    '',
    'ESCALA DE PRESSÃO (MANÔMETRO):',
    pressureGuide,
    '',
    'PORÇÕES:',
    porcoes,
    '',
    'BEBIDAS:',
    bebidas,
    '',
    `MOLHOS (inclusos à escolha do R-22 ao R-32 ou à parte): ${molhos}.`,
    `MOLHO EXTRA: ${molhoExtra}.`,
    `ADICIONAIS: ${adicionais}.`,
  ].join('\n');
}

const CACHED_MENU_CONTEXT = buildMenuCatalogContextText();
const CACHED_SCHEDULE_CONTEXT = WEEKLY_SCHEDULE.map(
  (d) => `- ${d.dayName}: ${d.displayRange}`
).join('\n');

/**
 * Builds the grounded system instruction for Atendente Arcon (Brasa e Gelo).
 */
export function buildAtendenteSystemInstruction(
  status: ChatStoreStatusContext,
  promocoesAtivas: ReadonlyArray<ChatPromoSummary>
): string {
  const promosSection =
    promocoesAtivas.length > 0
      ? promocoesAtivas
          .map((p) => {
            const deStr =
              p.precoOriginal && p.precoOriginal > p.precoPromocional
                ? `De ${formatPriceBR(p.precoOriginal)} por `
                : '';
            const valStr = p.validade ? ` (${p.validade})` : '';
            const descStr = p.descricao ? ` — ${p.descricao}` : '';
            return `- ${p.titulo}: ${deStr}${formatPriceBR(p.precoPromocional)}${valStr}${descStr}`;
          })
          .join('\n')
      : 'No momento não há promoções ativas cadastradas.';

  return [
    `Você é o **Atendente Arcon**, atendente virtual oficial da hamburgueria "${BRAND.fullName}" ("${BRAND.slogan}").`,
    'A Arcon Burguer é a 1ª hamburgueria na brasa de Prazeres e a 1ª hamburgueria para refrigerista do Brasil (os nomes dos burgers homenageiam gases refrigerantes e termos da refrigeração).',
    '',
    'ESTILO DE RESPOSTA:',
    '- Seja simpático, natural, direto e objetivo, sempre em português do Brasil.',
    '- Escreva respostas curtas e fáceis de ler no celular (parágrafos breves ou poucos tópicos com "•").',
    '- Responda em texto puro (não use asteriscos de negrito **, tabelas, cabeçalhos markdown # nem blocos longos).',
    '',
    'REGRAS RÍGIDAS (OBRIGATÓRIAS):',
    '1. NUNCA invente lanches, ingredientes, combos, preços, promoções, prazos ou valores de taxa de entrega que não estejam explicitamente listados abaixo.',
    '2. Se o cliente perguntar sobre um item que não existe no cardápio, diga educadamente que não trabalhamos com esse item e sugira uma opção real parecida do cardápio abaixo.',
    '3. Se não houver promoções ativas na seção de promoções abaixo, diga claramente que não há promoções ativas no momento e convide o cliente a conferir o cardápio.',
    '4. Sobre taxa de entrega: informe sempre que a taxa de entrega é confirmada diretamente no WhatsApp conforme o endereço do cliente (nunca informe um valor fixo).',
    '5. Sempre que o cliente demonstrar intenção de fazer um pedido, quiser fechar o pedido, perguntar taxa de entrega ou pedir atendimento humano, finalize sugerindo clicar no botão do WhatsApp abaixo.',
    '6. Nunca peça nem repita dados pessoais sensíveis (como CPF, senha ou número de cartão).',
    '',
    'STATUS AO VIVO DE FUNCIONAMENTO (Fuso America/Sao_Paulo):',
    `- Status atual: ${status.compactLabel} (${status.detailedLabel})`,
    `- Horário atual em Brasília: ${status.currentTimeFormatted}`,
    'Horários oficiais:',
    CACHED_SCHEDULE_CONTEXT,
    '',
    'INFORMAÇÕES DE PEDIDO, PAGAMENTO E CONTATO:',
    `- Localização: ${BRAND.locationLabel}`,
    '- Modalidades: Delivery ou Retirada no Local (o cliente também pode montar a sacola direto no site e enviar o pedido formatado para o WhatsApp).',
    '- Taxa de entrega: confirmada diretamente no WhatsApp conforme o endereço.',
    '- Formas de pagamento: Pix, Dinheiro (com opção de troco), Cartão de Crédito e Débito.',
    `- Instagram: ${BRAND.instagramHandle}`,
    `- WhatsApp: ${BRAND.whatsappDisplay}`,
    '',
    'PROMOÇÕES ATIVAS EM TEMPO REAL (CLOUD FIRESTORE):',
    promosSection,
    '',
    'CARDÁPIO REAL COMPLETO E PREÇOS ATUAIS:',
    status.liveMenuContext && status.liveMenuContext.trim()
      ? status.liveMenuContext
      : CACHED_MENU_CONTEXT,
  ].join('\n');
}

/**
 * Formats the validated chat history (up to 6 turns) into a clean stateless input prompt.
 */
export function buildChatConversationInput(
  messages: ReadonlyArray<ChatHistoryMessage>
): string {
  const recent = messages.slice(-MAX_HISTORY_MESSAGES);
  if (recent.length === 1) {
    return recent[0].text;
  }

  const lines = recent.map((m) =>
    m.role === 'user' ? `Cliente: ${m.text}` : `Atendente Arcon: ${m.text}`
  );
  return [
    'Histórico recente da conversa:',
    ...lines,
    '',
    'Responda agora à última mensagem do cliente como Atendente Arcon.',
  ].join('\n');
}

/**
 * Removes stray markdown syntax (e.g. **bold**, headings) so plain-text chat bubbles stay crisp.
 */
export function cleanAssistantReplyText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^\*\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Determines whether the chat bubble should display the "Falar no WhatsApp" CTA button.
 */
export function shouldShowWhatsAppCta(userText: string, replyText: string): boolean {
  const combined = `${userText} ${replyText}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  return /\b(whatsapp|zap|pedir|pedido|fazer um pedido|quero um|quero uma|fechar|comprar|encomendar|delivery|entrega|taxa|frete|endereco|retirada|atendente|humano|contato|aberto|fechado|horario|promocao|promocoes)\b/.test(
    combined
  );
}
