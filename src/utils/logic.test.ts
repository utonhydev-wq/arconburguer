import test from 'node:test';
import assert from 'node:assert/strict';
import { getStoreStatus } from './storeHours';
import {
  buildCartKey,
  buildPromotionCartItem,
  buildWhatsAppOrderMessage,
  CartItem,
  CheckoutFormData,
  filterCatalogItems,
  getCartCount,
  getCartSubtotal,
  summarizePromotionDescription,
  validateCheckoutForm,
} from './catalogLogic';
import { generateAssistantReply } from './assistantLogic';
import * as promotionsLogic from './promotionsLogic';
import {
  buildPromotionWhatsAppUrl,
  computeProportionalSize,
  createEmptyPromotionDraft,
  estimateDataUrlBytes,
  formatBrasiliaDateBR,
  formatFileSizeKB,
  getVisiblePromotions,
  IMAGE_COMPRESSION_CONFIG,
  isLikelyImageFile,
  isPromotionActiveNow,
  parseBRLInput,
  Promotion,
  validatePromotionDraft,
} from './promotionsLogic';
import {
  CLIENT_EXTRACTION_TIMEOUT_MS,
  EXTRACTION_MODELS,
  normalizeExtractedPrice,
  parseAndNormalizeExtractedPromo,
  parseDataUrlImage,
  PROMO_EXTRACTION_ERROR_MESSAGE,
  SERVER_EXTRACTION_TIMEOUT_MS,
  validateExtractionRequestBody,
} from './promoExtraction';
import extrairPromocaoHandler from '../../api/extrair-promocao';
import {
  computePWABannerDismissUntil,
  isIOSUserAgent,
  isPWABannerDismissed,
  isStandaloneDisplayMode,
  PWA_BANNER_DELAY_MS,
  PWA_BANNER_DISMISS_DAYS,
  resolveAppViewMode,
} from './pwaLogic';
import {
  buildAtendenteSystemInstruction,
  buildChatConversationInput,
  buildChatPromoSummaries,
  buildChatStatusContext,
  CHAT_MODELS,
  cleanAssistantReplyText,
  CLIENT_CHAT_TIMEOUT_MS,
  MAX_HISTORY_MESSAGES,
  SERVER_CHAT_TIMEOUT_MS,
  shouldShowWhatsAppCta,
  sliceRecentChatHistory,
  validateChatRequestBody,
} from './chatAtendente';
import chatAtendenteHandler from '../../api/chat-atendente';
import extrairCardapioHandler from '../../api/extrair-cardapio';
import recuperarPinHandler, {
  resetRecoveryRateLimitForTests,
} from '../../api/recuperar-pin';
import {
  buildAvailableMonthOptions,
  buildRevenueChartSeries,
  computeOriginSplit,
  computeRevenueKPIs,
  DEFAULT_ADMIN_PIN,
  DEFAULT_ADMIN_PIN_HASH,
  filterHistoryOrders,
  formatOrderHistoryDateTimeBR,
  hashAdminPin,
  hashRecoveryCode,
  isValidPinFormat,
  OWNER_RECOVERY_EMAIL,
  sanitizePinInput,
  verifyAdminPin,
  verifyRecoveryCode,
} from './metricsLogic';
import {
  buildDefaultCatalogSeed,
  createEmptyMenuItemDraft,
  formatLiveMenuForAI,
  matchSuggestedCategoryId,
  MENU_EXTRACTION_ERROR_MESSAGE,
  MENU_EXTRACTION_MODELS,
  parseAndNormalizeExtractedMenu,
  parseMenuPriceInput,
  SERVER_MENU_EXTRACTION_TIMEOUT_MS,
  slugifyCategory,
  validateCategoryDraft,
  validateMenuItemDraft,
} from './menuAdminLogic';
import {
  buildCombinedTableName,
  buildTableLinkUrl,
  cartItemsToPedidoItems,
  countActiveComandasBadge,
  findPendingDeliveryDuplicate,
  formatBrazilWhatsAppMask,
  formatCountdownMMSS,
  getKitchenQueueOrders,
  getNextTableNumber,
  getPendingEditAlertOrders,
  getRemainingEditSeconds,
  isValidBrazilWhatsApp,
  MesaDoc,
  normalizeBrazilWhatsApp,
  ORDER_EDIT_WINDOW_MS,
  PedidoDoc,
  recalculatePedidoItemLineTotal,
  resolveTableLinkParam,
} from './comandasLogic';
import fs from 'node:fs';
import path from 'node:path';

// Helper: create Date from Sao Paulo wall-clock time (UTC-3 year-round since Brazil abolished DST)
function spDate(isoLocal: string): Date {
  return new Date(`${isoLocal}-03:00`);
}

test('storeHours: Monday is always closed and reports opening Terça/amanhã às 18:00', () => {
  // 2026-12-28 is a Monday
  const mondayEvening = getStoreStatus(spDate('2026-12-28T20:00:00'));
  assert.equal(mondayEvening.isOpen, false);
  assert.equal(mondayEvening.compactLabel, 'Fechado');
  assert.equal(mondayEvening.dayName, 'Segunda-feira');
  assert.match(mondayEvening.detailedLabel, /Fechado agora • Abre amanhã às 18:00/);
});

test('storeHours: Tuesday 19:30 is open and closes at 22:30', () => {
  // 2026-12-29 is a Tuesday
  const tueOpen = getStoreStatus(spDate('2026-12-29T19:30:00'));
  assert.equal(tueOpen.isOpen, true);
  assert.equal(tueOpen.compactLabel, 'Aberto');
  assert.equal(tueOpen.detailedLabel, 'Aberto agora • Fecha às 22:30');
});

test('storeHours: Tuesday 15:00 is closed and opens hoje às 18:00', () => {
  const tueAfternoon = getStoreStatus(spDate('2026-12-29T15:00:00'));
  assert.equal(tueAfternoon.isOpen, false);
  assert.equal(tueAfternoon.detailedLabel, 'Fechado agora • Abre hoje às 18:00');
});

test('storeHours: Saturday stays open until 23:00', () => {
  // 2027-01-02 is a Saturday
  const sat2245 = getStoreStatus(spDate('2027-01-02T22:45:00'));
  assert.equal(sat2245.isOpen, true);
  assert.equal(sat2245.detailedLabel, 'Aberto agora • Fecha às 23:00');

  const sat2300 = getStoreStatus(spDate('2027-01-02T23:00:00'));
  assert.equal(sat2300.isOpen, false);
  assert.equal(sat2300.detailedLabel, 'Fechado agora • Abre amanhã às 18:00');
});

test('storeHours: Sunday after 22:30 skips Monday and opens terça às 18:00', () => {
  // 2027-01-03 is a Sunday
  const sunLate = getStoreStatus(spDate('2027-01-03T22:35:00'));
  assert.equal(sunLate.isOpen, false);
  assert.equal(sunLate.detailedLabel, 'Fechado agora • Abre terça às 18:00');
});

test('catalogLogic: accent-insensitive search matches burgers, portions, and ingredients', () => {
  const vacuo = filterCatalogItems('vacuo');
  assert.ok(vacuo.some((i) => i.id === 'vacuo'));

  const camarao = filterCatalogItems('camarao');
  assert.ok(camarao.some((i) => i.id === 'coxinha-camarao'));

  const premium150 = filterCatalogItems('150g');
  assert.deepEqual(
    premium150.filter((i) => i.kind === 'burger').map((i) => i.id),
    ['500-psi', 'vacuo', 'aguia']
  );

  const cheddar = filterCatalogItems('cheddar');
  assert.ok(cheddar.some((i) => i.id === 'r-404a'));
  assert.ok(cheddar.some((i) => i.id === 'extra-piscina-cheddar'));
});

test('catalogLogic: cart subtotal, validation, and WhatsApp order formatting', () => {
  const items: CartItem[] = [
    {
      cartKey: buildCartKey({
        itemId: 'r-22',
        includedSauce: 'Maionese de bacon',
        extras: [{ id: 'add-bacon', name: 'Bacon', price: 6, kind: 'adicional' }],
        notes: 'Sem tomate',
      }),
      itemId: 'r-22',
      name: 'R-22',
      category: 'burger',
      unitBasePrice: 15,
      includedSauce: 'Maionese de bacon',
      extras: [{ id: 'add-bacon', name: 'Bacon', price: 6, kind: 'adicional' }],
      notes: 'Sem tomate',
      quantity: 2,
    },
    {
      cartKey: buildCartKey({ itemId: 'batata', variantLabel: 'M' }),
      itemId: 'batata',
      name: 'Batata',
      category: 'porcoes',
      unitBasePrice: 10,
      variantLabel: 'M',
      extras: [],
      quantity: 1,
    },
  ];

  // (15 + 6) * 2 + 10 = 52
  const subtotal = getCartSubtotal(items);
  assert.equal(subtotal, 52);

  const invalidDelivery: CheckoutFormData = {
    fulfillment: 'delivery',
    customerName: '',
    address: '',
    paymentMethod: 'Dinheiro',
    needsChange: true,
    changeFor: '30',
  };
  const validation = validateCheckoutForm(invalidDelivery, subtotal);
  assert.equal(validation.valid, false);
  assert.ok(validation.errors.customerName);
  assert.ok(validation.errors.address);
  assert.ok(validation.errors.changeFor);

  const validForm: CheckoutFormData = {
    fulfillment: 'delivery',
    customerName: 'Carlos Silva',
    address: 'Rua Barreto de Menezes, 120 - Prazeres',
    paymentMethod: 'Dinheiro',
    needsChange: true,
    changeFor: '100',
  };
  assert.equal(validateCheckoutForm(validForm, subtotal).valid, true);

  const msg = buildWhatsAppOrderMessage(items, validForm);
  assert.match(msg, /2x R-22/);
  assert.match(msg, /Maionese de bacon/);
  assert.match(msg, /Bacon/);
  assert.match(msg, /Sem tomate/);
  assert.match(msg, /1x Batata \(M\)/);
  assert.match(msg, /Carlos Silva/);
  assert.match(msg, /Taxa de entrega a confirmar/);
  assert.match(msg, /Troco para:/);
});

test('assistantLogic: answers live hours, pressure scale, and honest delivery fee', () => {
  const openReply = generateAssistantReply(
    'Está aberto agora?',
    spDate('2026-12-29T19:00:00')
  );
  assert.match(openReply.text, /ABERTOS agora/);
  assert.match(openReply.text, /22:30/);

  const closedReply = generateAssistantReply(
    'horario de funcionamento',
    spDate('2026-12-28T20:00:00')
  );
  assert.match(closedReply.text, /FECHADOS/);

  const pressureReply = generateAssistantReply('O que significa pressão 5/5?');
  assert.match(pressureReply.text, /manômetro/i);
  assert.match(pressureReply.text, /R-290/);

  const feeReply = generateAssistantReply('Qual o valor da taxa de entrega?');
  assert.match(feeReply.text, /confirmada no WhatsApp conforme o seu endereço/i);
});

test('promotionsLogic: no preset arts or fallback promotions, empty draft has blank photo, and empty Firestore hides carousel', () => {
  assert.equal('DEFAULT_PROMOTIONS' in promotionsLogic, false);
  assert.equal('OFFICIAL_PROMO_PRESETS' in promotionsLogic, false);

  // Empty Firestore must yield zero active promotions (no hardcoded examples)
  assert.deepEqual(getVisiblePromotions([], spDate('2026-12-30T19:00:00')), []);

  // New promotion draft starts with empty photo field (no default /assets/aistudio image)
  const emptyDraft = createEmptyPromotionDraft(1);
  assert.equal(emptyDraft.imagemUrl, '');
  assert.equal(emptyDraft.titulo, '');
  assert.equal(emptyDraft.ativa, true);
  assert.equal(emptyDraft.ordemText, '1');

  // Submitting without photo fails with clear Portuguese validation
  const missingPhoto = validatePromotionDraft({
    ...emptyDraft,
    titulo: 'Combo Especial',
    precoPromocionalText: '20,00',
  });
  assert.equal(missingPhoto.valid, false);
  assert.match(missingPhoto.error ?? '', /Envie uma foto/);
});

test('promotionsLogic: Brasilia schedule filtering hides paused, upcoming, and expired promos', () => {
  const now = spDate('2026-12-30T19:00:00');
  const activePromoA: Promotion = {
    id: 'promo-a',
    titulo: 'Combo Brasa',
    descricao: 'Hambúrguer na brasa + batata.',
    precoOriginal: 32,
    precoPromocional: 20,
    imagemUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQ',
    ativa: true,
    agendada: false,
    dataInicio: null,
    dataFim: null,
    ordem: 1,
  };
  const activePromoB: Promotion = {
    id: 'promo-b',
    titulo: 'Oferta da Noite',
    descricao: 'Clássico especial.',
    precoOriginal: null,
    precoPromocional: 15,
    imagemUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQ',
    ativa: true,
    agendada: false,
    dataInicio: null,
    dataFim: null,
    ordem: 2,
  };
  const sample: Promotion[] = [
    activePromoA,
    activePromoB,
    {
      id: 'paused-1',
      titulo: 'Pausada',
      descricao: 'Nao aparece',
      precoOriginal: null,
      precoPromocional: 10,
      imagemUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQ',
      ativa: false,
      agendada: false,
      dataInicio: null,
      dataFim: null,
      ordem: 3,
    },
    {
      id: 'sched-active',
      titulo: 'Agendada Ativa',
      descricao: 'Dentro da janela',
      precoOriginal: 30,
      precoPromocional: 19.9,
      imagemUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQ',
      ativa: true,
      agendada: true,
      dataInicio: '2026-12-30T18:00',
      dataFim: '2026-12-30T22:30',
      ordem: 0,
    },
    {
      id: 'sched-upcoming',
      titulo: 'Agendada Futura',
      descricao: 'Ainda nao comecou',
      precoOriginal: null,
      precoPromocional: 15,
      imagemUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQ',
      ativa: true,
      agendada: true,
      dataInicio: '2026-12-31T18:00',
      dataFim: '2027-01-01T23:00',
      ordem: 4,
    },
    {
      id: 'sched-expired',
      titulo: 'Agendada Expirada',
      descricao: 'Ja passou',
      precoOriginal: null,
      precoPromocional: 15,
      imagemUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQ',
      ativa: true,
      agendada: true,
      dataInicio: '2026-12-28T18:00',
      dataFim: '2026-12-30T18:30',
      ordem: 5,
    },
  ];

  assert.equal(isPromotionActiveNow(sample[2], now), false);
  assert.equal(isPromotionActiveNow(sample[3], now), true);
  assert.equal(isPromotionActiveNow(sample[4], now), false);
  assert.equal(isPromotionActiveNow(sample[5], now), false);

  const visible = getVisiblePromotions(sample, now);
  assert.deepEqual(
    visible.map((p) => p.id),
    ['sched-active', 'promo-a', 'promo-b']
  );
});

test('promotionsLogic: DD/MM/YYYY formatting, BRL parsing, draft validation, and WhatsApp URL', () => {
  assert.equal(formatBrasiliaDateBR('2026-12-31T18:30', false), '31/12/2026');
  assert.equal(formatBrasiliaDateBR('2026-12-31T18:30', true), '31/12/2026 às 18:30');

  assert.equal(parseBRLInput('20,00'), 20);
  assert.equal(parseBRLInput('R$ 15,50'), 15.5);
  assert.equal(parseBRLInput(''), null);

  const invalid = validatePromotionDraft({
    titulo: 'A',
    descricao: 'Curto demais',
    precoOriginalText: '32,00',
    precoPromocionalText: '0',
    imagemUrl: '',
    ativa: true,
    agendada: false,
    dataInicio: '',
    dataFim: '',
    ordemText: '1',
  });
  assert.equal(invalid.valid, false);

  const valid = validatePromotionDraft({
    titulo: 'Combo Especial Na Brasa',
    descricao: 'Rei das Curvas e Vácuo',
    precoOriginalText: '32,00',
    precoPromocionalText: '20,00',
    imagemUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQ',
    ativa: true,
    agendada: true,
    dataInicio: '2026-12-30T18:00',
    dataFim: '2026-12-31T23:00',
    ordemText: '1',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.payload?.precoOriginal, 32);
  assert.equal(valid.payload?.precoPromocional, 20);

  const waUrl = buildPromotionWhatsAppUrl({
    id: 'promo-wa-1',
    titulo: 'Combo Especial Na Brasa',
    descricao: 'Rei das Curvas e Vácuo',
    precoOriginal: 32,
    precoPromocional: 20,
    imagemUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQ',
    ativa: true,
    agendada: false,
    dataInicio: null,
    dataFim: null,
    ordem: 1,
  });
  assert.match(waUrl, /^https:\/\/wa\.me\/558195394367\?text=/);
  assert.match(decodeURIComponent(waUrl), /Combo Especial Na Brasa/);
});

test('promotionsLogic: image compression config, file validation, and 900px proportional scaling', () => {
  assert.equal(IMAGE_COMPRESSION_CONFIG.MAX_DIMENSION, 900);
  assert.equal(IMAGE_COMPRESSION_CONFIG.INITIAL_QUALITY, 0.78);
  assert.equal(IMAGE_COMPRESSION_CONFIG.MAX_BYTES, 220 * 1024);

  // Valid images (standard MIME + mobile photo without MIME)
  assert.equal(isLikelyImageFile({ type: 'image/jpeg', name: 'foto.jpg', size: 120000 }), true);
  assert.equal(isLikelyImageFile({ type: 'image/webp', name: 'banner.webp', size: 50000 }), true);
  assert.equal(isLikelyImageFile({ type: '', name: 'IMG_2026.HEIC', size: 800000 }), true);

  // Invalid files (non-image MIME, non-image extension, empty file)
  assert.equal(isLikelyImageFile({ type: 'application/pdf', name: 'cardapio.pdf', size: 50000 }), false);
  assert.equal(isLikelyImageFile({ type: 'text/plain', name: 'notas.txt', size: 100 }), false);
  assert.equal(isLikelyImageFile({ type: '', name: 'script.js', size: 500 }), false);
  assert.equal(isLikelyImageFile({ type: 'image/png', name: 'vazio.png', size: 0 }), false);

  // Landscape 4000x3000 -> 900x675
  assert.deepEqual(computeProportionalSize(4000, 3000), { width: 900, height: 675 });
  // Portrait 2400x3200 -> 675x900
  assert.deepEqual(computeProportionalSize(2400, 3200), { width: 675, height: 900 });
  // Already smaller than 900px -> never upscaled
  assert.deepEqual(computeProportionalSize(640, 480), { width: 640, height: 480 });

  assert.equal(estimateDataUrlBytes('data:image/webp;base64,AAAA'), 27);
  assert.equal(formatFileSizeKB(153600), '150 KB');
});

test('promoExtraction: models, timeouts, request validation, and JSON price normalization', () => {
  assert.deepEqual(EXTRACTION_MODELS, ['gemini-3.5-flash-lite', 'gemini-3.8-flash']);
  assert.equal(SERVER_EXTRACTION_TIMEOUT_MS, 30_000);
  assert.equal(CLIENT_EXTRACTION_TIMEOUT_MS, 35_000);

  // Data URL parsing
  const parsed = parseDataUrlImage('data:image/webp;base64,UklGRh4AAABXRUJQ');
  assert.deepEqual(parsed, {
    imageBase64: 'UklGRh4AAABXRUJQ',
    mimeType: 'image/webp',
  });
  assert.equal(parseDataUrlImage('https://example.com/foto.png'), null);
  assert.equal(parseDataUrlImage('data:application/pdf;base64,AAAA'), null);

  // Request validation accepts valid compressed payload and strips extra/PII fields
  const validReq = validateExtractionRequestBody({
    imageBase64: 'UklGRh4AAABXRUJQ',
    mimeType: 'image/webp',
    adminEmail: 'secret@arcon.com',
    uid: '12345',
  });
  assert.equal(validReq.valid, true);
  if (validReq.valid) {
    assert.deepEqual(Object.keys(validReq).sort(), ['imageBase64', 'mimeType', 'valid']);
    assert.equal(validReq.mimeType, 'image/webp');
  }

  // Rejects unsupported mime, malformed base64, and oversized payloads
  assert.equal(
    validateExtractionRequestBody({ imageBase64: 'AAAA', mimeType: 'application/pdf' }).valid,
    false
  );
  assert.equal(
    validateExtractionRequestBody({ imageBase64: 'not*valid*base64!', mimeType: 'image/jpeg' }).valid,
    false
  );
  assert.equal(
    validateExtractionRequestBody({ imageBase64: 'A'.repeat(500_000), mimeType: 'image/jpeg' }).valid,
    false
  );

  // Price normalization
  assert.equal(normalizeExtractedPrice('R$ 32,00'), '32,00');
  assert.equal(normalizeExtractedPrice('20.00'), '20,00');
  assert.equal(normalizeExtractedPrice(15), '15,00');
  assert.equal(normalizeExtractedPrice(''), '');
  assert.equal(normalizeExtractedPrice('Grátis'), '');
  assert.equal(normalizeExtractedPrice(0), '');

  // Clean JSON & markdown-fenced JSON parsing
  const fromJson = parseAndNormalizeExtractedPromo(
    '```json\n{"titulo":"PROMOÇÃO DE FIM DE ANO","descricao":"Rei das Curvas e Vácuo","precoDe":"R$ 32,00","precoPor":"20,00"}\n```'
  );
  assert.deepEqual(fromJson, {
    titulo: 'PROMOÇÃO DE FIM DE ANO',
    descricao: 'Rei das Curvas e Vácuo',
    precoDe: '32,00',
    precoPor: '20,00',
  });

  // Single-price promo (empty precoDe)
  const singlePrice = parseAndNormalizeExtractedPromo(
    '{"titulo":"Promoção R$ 15,00","descricao":"R-410, R-134b e R-32","precoDe":"","precoPor":"15"}'
  );
  assert.deepEqual(singlePrice, {
    titulo: 'Promoção R$ 15,00',
    descricao: 'R-410, R-134b e R-32',
    precoDe: '',
    precoPor: '15,00',
  });

  assert.equal(parseAndNormalizeExtractedPromo('texto sem json'), null);
});

test('api/extrair-promocao: enforces POST, handles missing GEMINI_API_KEY, and validates body', async () => {
  const createMockRes = () => {
    let statusCode = 200;
    let jsonBody: unknown = null;
    const headers: Record<string, string> = {};
    return {
      res: {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(payload: unknown) {
          jsonBody = payload;
        },
        setHeader(name: string, value: string) {
          headers[name.toLowerCase()] = value;
        },
      },
      getStatus: () => statusCode,
      getBody: () => jsonBody as Record<string, unknown>,
      getHeaders: () => headers,
    };
  };

  // Rejects non-POST
  const getMock = createMockRes();
  await extrairPromocaoHandler({ method: 'GET' }, getMock.res);
  assert.equal(getMock.getStatus(), 405);

  // Handles missing GEMINI_API_KEY gracefully with Portuguese message
  const prevKey = process.env.GEMINI_API_KEY;
  try {
    delete process.env.GEMINI_API_KEY;
    const noKeyMock = createMockRes();
    await extrairPromocaoHandler(
      { method: 'POST', body: { imageBase64: 'AAAA', mimeType: 'image/webp' } },
      noKeyMock.res
    );
    assert.equal(noKeyMock.getStatus(), 503);
    assert.equal(noKeyMock.getBody().error, PROMO_EXTRACTION_ERROR_MESSAGE);

    // Validates bad payload even when key is present
    process.env.GEMINI_API_KEY = 'test-placeholder';
    const badBodyMock = createMockRes();
    await extrairPromocaoHandler(
      { method: 'POST', body: { imageBase64: 'AAAA', mimeType: 'text/plain' } },
      badBodyMock.res
    );
    assert.equal(badBodyMock.getStatus(), 400);
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test('pwaLogic: /?admin=1 routing, iOS & standalone detection, 7-day dismissal, and manifest compliance', () => {
  // Direct Admin entry routes
  assert.equal(resolveAppViewMode('?admin=1', ''), 'admin');
  assert.equal(resolveAppViewMode('', '#admin'), 'admin');
  assert.equal(resolveAppViewMode('?view=admin', ''), 'admin');
  assert.equal(resolveAppViewMode('', '#promocoes-todas'), 'promotions');
  assert.equal(resolveAppViewMode('', ''), 'menu');

  // iOS detection
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15'),
    true
  );
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15'),
    true
  );
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5),
    true
  );
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0', 'Linux armv8l', 5),
    false
  );

  // Standalone display mode detection
  assert.equal(isStandaloneDisplayMode(true, false), true);
  assert.equal(isStandaloneDisplayMode(false, true), true);
  assert.equal(isStandaloneDisplayMode(false, false), false);

  // 2.5s delay & 7-day dismissal persistence
  assert.equal(PWA_BANNER_DELAY_MS, 2500);
  assert.equal(PWA_BANNER_DISMISS_DAYS, 7);
  const now = 1_767_200_000_000;
  const until = computePWABannerDismissUntil(now, 7);
  assert.equal(until - now, 7 * 24 * 60 * 60 * 1000);
  assert.equal(isPWABannerDismissed(String(until), now + 1000), true);
  assert.equal(isPWABannerDismissed(String(until), until + 1), false);
  assert.equal(isPWABannerDismissed(null, now), false);

  // Manifest integrity check
  const manifestPath = path.resolve(process.cwd(), 'public/manifest.webmanifest');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.name, 'Arcon Burguer Admin');
  assert.equal(manifest.short_name, 'Arcon Admin');
  assert.equal(manifest.start_url, '/?admin=1');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.background_color, '#090E1A');
  assert.equal(manifest.theme_color, '#090E1A');
  assert.ok(manifest.icons.some((i: { sizes: string }) => i.sizes === '192x192'));
  assert.ok(manifest.icons.some((i: { sizes: string }) => i.sizes === '512x512'));
});

test('chatAtendente: models, timeouts, 6-message cap, PII stripping, systemInstruction, and WhatsApp CTA', () => {
  assert.deepEqual(CHAT_MODELS, ['gemini-3.5-flash-lite', 'gemini-3.8-flash']);
  assert.equal(SERVER_CHAT_TIMEOUT_MS, 25_000);
  assert.equal(CLIENT_CHAT_TIMEOUT_MS, 30_000);
  assert.equal(MAX_HISTORY_MESSAGES, 6);

  // Slices strictly last 6 messages and strips unknown fields
  const longHistory = Array.from({ length: 10 }, (_, idx) => ({
    sender: idx % 2 === 0 ? 'user' : 'assistant',
    text: `Mensagem ${idx + 1}`,
    cpf: '000.000.000-00',
  }));
  const sliced = sliceRecentChatHistory(longHistory);
  assert.equal(sliced.length, 6);
  assert.equal(sliced[0].text, 'Mensagem 5');
  assert.equal(sliced[5].text, 'Mensagem 10');
  assert.deepEqual(Object.keys(sliced[0]).sort(), ['role', 'text']);

  // Validates request body, strips visitor PII, and sanitizes promo summaries
  const promos = buildChatPromoSummaries([
    {
      titulo: 'Combo Na Brasa',
      descricao: 'R-22 + Batata P',
      precoOriginal: 22,
      precoPromocional: 18,
    },
  ]);
  const liveStatus = buildChatStatusContext(getStoreStatus(spDate('2026-12-29T19:30:00')));
  const validReq = validateChatRequestBody({
    messages: [
      { role: 'user', text: 'Quais promoções estão ativas?' },
      { role: 'assistant', text: 'Temos o Combo Na Brasa!' },
      { role: 'user', text: 'Quero fazer um pedido' },
    ],
    status: liveStatus,
    promocoesAtivas: promos,
    visitorEmail: 'cliente@exemplo.com',
    visitorPhone: '81999999999',
  });
  assert.equal(validReq.valid, true);
  if (validReq.valid) {
    assert.equal(validReq.data.messages.length, 3);
    assert.equal(validReq.data.status.compactLabel, 'Aberto');
    assert.equal(validReq.data.promocoesAtivas.length, 1);
    assert.deepEqual(Object.keys(validReq.data).sort(), [
      'messages',
      'promocoesAtivas',
      'status',
    ]);

    const sys = buildAtendenteSystemInstruction(
      validReq.data.status,
      validReq.data.promocoesAtivas
    );
    assert.match(sys, /Atendente Arcon/);
    assert.match(sys, /R-22 \(R\$ 15,00/);
    assert.match(sys, /Vácuo \(R\$ 32,00/);
    assert.match(sys, /Combo Na Brasa: De R\$ 22,00 por R\$ 18,00/);
    assert.match(sys, /Status atual: Aberto/);
    assert.match(sys, /Pix, Dinheiro \(com opção de troco\), Cartão de Crédito e Débito/);
    assert.match(sys, /@arcon_burguer/);
    assert.match(sys, /\+55 81 9539-4367/);
    assert.match(sys, /NUNCA invente/);

    const emptyPromoSys = buildAtendenteSystemInstruction(validReq.data.status, []);
    assert.match(emptyPromoSys, /No momento não há promoções ativas cadastradas/);

    const inputPrompt = buildChatConversationInput(validReq.data.messages);
    assert.match(inputPrompt, /Cliente: Quero fazer um pedido/);
  }

  // Rejects empty/invalid bodies
  assert.equal(validateChatRequestBody({ messages: [] }).valid, false);
  assert.equal(validateChatRequestBody({ messages: [{ role: 'assistant', text: 'Oi' }] }).valid, false);

  // Plain-text cleanup strips raw markdown asterisks/headings
  assert.equal(
    cleanAssistantReplyText('### Opções\n* **Vácuo (R$ 32,00):** Pão australiano.'),
    'Opções\n• Vácuo (R$ 32,00): Pão australiano.'
  );

  // WhatsApp CTA detection on ordering intent
  assert.equal(shouldShowWhatsAppCta('Quero fazer um pedido de 2 burgers', 'Ótima escolha!'), true);
  assert.equal(shouldShowWhatsAppCta('O que vem no Águia?', 'Leva catupiry empanado e carne 150g.'), false);

  // Local fallback handles live promotions accurately
  const fallbackNoPromo = generateAssistantReply('Tem promoção hoje?', spDate('2026-12-29T19:30:00'), []);
  assert.match(fallbackNoPromo.text, /não temos promoções ativas/i);
  assert.equal(fallbackNoPromo.showWhatsAppCta, true);
});

test('api/chat-atendente: enforces POST, validates body, handles missing GEMINI_API_KEY, and checks vercel.json', async () => {
  const createMockRes = () => {
    let statusCode = 200;
    let jsonBody: unknown = null;
    const headers: Record<string, string> = {};
    return {
      res: {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(payload: unknown) {
          jsonBody = payload;
        },
        setHeader(name: string, value: string) {
          headers[name.toLowerCase()] = value;
        },
      },
      getStatus: () => statusCode,
      getBody: () => jsonBody as Record<string, unknown>,
    };
  };

  // Rejects non-POST
  const getMock = createMockRes();
  await chatAtendenteHandler({ method: 'GET' }, getMock.res);
  assert.equal(getMock.getStatus(), 405);

  const prevKey = process.env.GEMINI_API_KEY;
  try {
    delete process.env.GEMINI_API_KEY;
    const noKeyMock = createMockRes();
    await chatAtendenteHandler(
      { method: 'POST', body: { messages: [{ role: 'user', text: 'Oi' }] } },
      noKeyMock.res
    );
    assert.equal(noKeyMock.getStatus(), 503);
    assert.equal(noKeyMock.getBody().code, 'GEMINI_KEY_UNAVAILABLE');

    process.env.GEMINI_API_KEY = 'test-placeholder';
    const badBodyMock = createMockRes();
    await chatAtendenteHandler({ method: 'POST', body: { messages: [] } }, badBodyMock.res);
    assert.equal(badBodyMock.getStatus(), 400);
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }

  // Ensure vercel.json configures maxDuration: 60 for api/*.ts
  const vercelPath = path.resolve(process.cwd(), 'vercel.json');
  const vercelConfig = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
  assert.equal(vercelConfig.functions['api/*.ts'].maxDuration, 60);
});

test('menuAdminLogic: seed builder, draft validation, AI menu JSON parser, category matching, and live AI formatter', () => {
  assert.deepEqual(MENU_EXTRACTION_MODELS, ['gemini-3.5-flash-lite', 'gemini-3.8-flash']);
  assert.equal(SERVER_MENU_EXTRACTION_TIMEOUT_MS, 30_000);

  // Slugify & price parser
  assert.equal(slugifyCategory('Porções & Petiscos'), 'porcoes-petiscos');
  assert.equal(parseMenuPriceInput('24,50'), 24.5);
  assert.equal(parseMenuPriceInput('R$ 32.00'), 32);
  assert.equal(parseMenuPriceInput('0'), null);
  assert.equal(parseMenuPriceInput(''), null);

  // Default seed preserves all 4 categories and all existing items
  const seed = buildDefaultCatalogSeed();
  assert.equal(seed.categories.length, 4);
  assert.ok(seed.items.some((i) => i.id === 'r-22' && i.preco === 15 && i.subgrupo === '100g'));
  assert.ok(seed.items.some((i) => i.id === 'vacuo' && i.preco === 32 && i.subgrupo === '150g'));
  assert.ok(seed.items.some((i) => i.id === 'batata' && (i.variantes?.length ?? 0) === 2));

  // Category validation
  assert.equal(validateCategoryDraft({ nome: 'A', cor: 'orange', ordem: 0 }).valid, false);
  assert.equal(validateCategoryDraft({ nome: 'Combos', cor: 'orange', ordem: 4 }).valid, true);

  // Menu item validation
  const emptyDraft = createEmptyMenuItemDraft('hamburgueres', 10);
  assert.equal(validateMenuItemDraft(emptyDraft, seed.categories).valid, false);
  const validItem = validateMenuItemDraft(
    {
      ...emptyDraft,
      nome: 'Arcon Especial',
      descricao: 'Blend 150g na brasa com cheddar cremoso',
      precoText: '29,90',
    },
    seed.categories
  );
  assert.equal(validItem.valid, true);
  assert.equal(validItem.preco, 29.9);
  assert.equal(validItem.categoriaNome, 'Hambúrgueres');

  // Single-item & multi-item AI photo JSON normalization
  const multiParsed = parseAndNormalizeExtractedMenu(
    '```json\n{"items":[{"nome":"R-410a","descricao":"Blend 100g, queijo, bacon","preco":"R$ 19,00","categoriaSugerida":"Burgers"},{"nome":"Coca Lata","descricao":"350ml gelada","preco":"7","categoriaSugerida":"Bebida"}]}\n```'
  );
  assert.ok(multiParsed);
  assert.equal(multiParsed.items.length, 2);
  assert.equal(multiParsed.items[0].preco, '19,00');
  assert.equal(multiParsed.items[1].preco, '7,00');

  // Category matching
  assert.equal(matchSuggestedCategoryId('Burgers', seed.categories), 'hamburgueres');
  assert.equal(matchSuggestedCategoryId('Bebida', seed.categories), 'bebidas');
  assert.equal(matchSuggestedCategoryId('Batata frita', seed.categories), 'porcoes');
  assert.equal(matchSuggestedCategoryId('Molho extra', seed.categories), 'molhos');

  // Live menu formatting for Atendente Arcon excludes paused items and reflects updated prices
  const liveSummary = formatLiveMenuForAI(seed.categories, [
    { ...seed.items[0], preco: 19.5, ativo: true },
    { ...seed.items[1], preco: 21, ativo: false },
  ]);
  assert.match(liveSummary, /R-22 \(R\$ 19,50\)/);
  assert.doesNotMatch(liveSummary, /R-134b/);

  // Live menu override reaches buildAtendenteSystemInstruction via validateChatRequestBody
  const reqWithLiveMenu = validateChatRequestBody({
    messages: [{ role: 'user', text: 'Quanto custa o R-22?' }],
    cardapio: liveSummary,
  });
  assert.equal(reqWithLiveMenu.valid, true);
  if (reqWithLiveMenu.valid) {
    const sys = buildAtendenteSystemInstruction(
      reqWithLiveMenu.data.status,
      reqWithLiveMenu.data.promocoesAtivas
    );
    assert.match(sys, /R-22 \(R\$ 19,50\)/);
  }
});

test('api/extrair-cardapio: enforces POST, handles missing GEMINI_API_KEY, and validates body', async () => {
  const createMockRes = () => {
    let statusCode = 200;
    let jsonBody: unknown = null;
    const headers: Record<string, string> = {};
    return {
      res: {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(payload: unknown) {
          jsonBody = payload;
        },
        setHeader(name: string, value: string) {
          headers[name.toLowerCase()] = value;
        },
      },
      getStatus: () => statusCode,
      getBody: () => jsonBody as Record<string, unknown>,
    };
  };

  const getMock = createMockRes();
  await extrairCardapioHandler({ method: 'GET' }, getMock.res);
  assert.equal(getMock.getStatus(), 405);

  const prevKey = process.env.GEMINI_API_KEY;
  try {
    delete process.env.GEMINI_API_KEY;
    const noKeyMock = createMockRes();
    await extrairCardapioHandler(
      { method: 'POST', body: { imageBase64: 'AAAA', mimeType: 'image/webp' } },
      noKeyMock.res
    );
    assert.equal(noKeyMock.getStatus(), 503);
    assert.equal(noKeyMock.getBody().error, MENU_EXTRACTION_ERROR_MESSAGE);

    process.env.GEMINI_API_KEY = 'test-placeholder';
    const badBodyMock = createMockRes();
    await extrairCardapioHandler(
      { method: 'POST', body: { imageBase64: 'AAAA', mimeType: 'application/pdf' } },
      badBodyMock.res
    );
    assert.equal(badBodyMock.getStatus(), 400);
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test('comandasLogic: WhatsApp mask/validation, QR URL parsing, combined table naming, 5-min countdown, Kitchen queue, and anti-duplication', () => {
  // WhatsApp normalization, mask, and Brazilian DDD/mobile validation
  assert.equal(normalizeBrazilWhatsApp('+55 (81) 99539-4367'), '81995394367');
  assert.equal(formatBrazilWhatsAppMask('81995394367'), '(81) 99539-4367');
  assert.equal(formatBrazilWhatsAppMask('8133224455'), '(81) 3322-4455');
  assert.equal(isValidBrazilWhatsApp('(81) 99539-4367'), true);
  assert.equal(isValidBrazilWhatsApp('(81) 3322-4455'), true);
  assert.equal(isValidBrazilWhatsApp('11999'), false);
  assert.equal(isValidBrazilWhatsApp('99999999999'), false);
  assert.equal(isValidBrazilWhatsApp('(81) 81234-5678'), false); // 11-digit must start with 9

  // Checkout validation enforces WhatsApp when requireWhatsapp: true
  const missingWa = validateCheckoutForm(
    {
      fulfillment: 'delivery',
      customerName: 'Ana',
      customerWhatsapp: '',
      address: 'Rua 1, 50',
      paymentMethod: 'Pix',
      needsChange: false,
      changeFor: '',
    },
    30,
    { requireWhatsapp: true }
  );
  assert.equal(missingWa.valid, false);
  assert.ok(missingWa.errors.customerWhatsapp);

  // Table QR link parsing & URL building
  assert.deepEqual(resolveTableLinkParam('?mesa=mesa_01'), {
    kind: 'individual',
    id: 'mesa_01',
  });
  assert.deepEqual(resolveTableLinkParam('?mesaConjunta=conj-23'), {
    kind: 'conjunta',
    id: 'conj-23',
  });
  assert.equal(resolveTableLinkParam('?admin=1'), null);

  const mesa2: MesaDoc = {
    id: 'm2',
    nome: 'Mesa 2',
    numero: 2,
    tipo: 'individual',
    mesasOriginaisIds: [],
    mesasOriginaisNomes: [],
    ativa: true,
    createdAtMs: 1000,
  };
  const mesa3: MesaDoc = {
    id: 'm3',
    nome: 'Mesa 3',
    numero: 3,
    tipo: 'individual',
    mesasOriginaisIds: [],
    mesasOriginaisNomes: [],
    ativa: true,
    createdAtMs: 2000,
  };
  assert.equal(
    buildTableLinkUrl('https://arconburguer.com.br/', mesa2),
    'https://arconburguer.com.br/?mesa=m2'
  );
  assert.equal(
    buildTableLinkUrl('https://arconburguer.com.br', { id: 'cj1', tipo: 'conjunta' }),
    'https://arconburguer.com.br/?mesaConjunta=cj1'
  );
  assert.equal(buildCombinedTableName([mesa3, mesa2]), 'Mesa Conjunta (2 + 3)');
  assert.equal(getNextTableNumber([mesa2, mesa3]), 4);

  // 5-minute edit window countdown (5:00 -> 0:00)
  assert.equal(ORDER_EDIT_WINDOW_MS, 300_000);
  const created = 1_767_200_000_000;
  assert.equal(formatCountdownMMSS(getRemainingEditSeconds(created, created)), '5:00');
  assert.equal(formatCountdownMMSS(getRemainingEditSeconds(created, created + 65_000)), '3:55');
  assert.equal(getRemainingEditSeconds(created, created + 301_000), 0);

  // Chronological Kitchen Queue, Pending Delivery Anti-duplication, Edit Alerts & Active Badge
  const makeOrder = (overrides: Partial<PedidoDoc>): PedidoDoc => ({
    id: 'o1',
    codigo: '#0001',
    tipo: 'local',
    mesaId: 'm2',
    mesaNome: 'Mesa 2',
    mesaTipo: 'individual',
    clienteNome: 'Mesa 2',
    whatsappCliente: '',
    whatsappNormalizado: '',
    modalidadeDelivery: null,
    endereco: '',
    formaPagamento: 'Na mesa',
    trocoPara: '',
    itens: [
      {
        itemId: 'r-22',
        name: 'R-22',
        quantity: 2,
        unitBasePrice: 15,
        extras: [{ id: 'bacon', name: 'Bacon', price: 6 }],
        lineTotal: 42,
      },
    ],
    total: 42,
    observacoesGerais: '',
    statusConfirmacao: 'confirmado',
    statusCozinha: 'na_fila',
    solicitacaoAlteracao: false,
    solicitacaoAlteracaoEmMs: null,
    createdAtMs: 1000,
    ...overrides,
  });

  const orders: PedidoDoc[] = [
    makeOrder({ id: 'o-late', codigo: '#0003', createdAtMs: 3000, solicitacaoAlteracao: true }),
    makeOrder({
      id: 'o-del-pending',
      codigo: '#0002',
      tipo: 'delivery',
      mesaId: null,
      mesaNome: null,
      mesaTipo: null,
      whatsappCliente: '(81) 99539-4367',
      whatsappNormalizado: '81995394367',
      statusConfirmacao: 'aguardando_confirmacao',
      statusCozinha: 'aguardando',
      createdAtMs: 2000,
    }),
    makeOrder({
      id: 'o-del-confirmed',
      codigo: '#0001',
      tipo: 'delivery',
      mesaId: null,
      mesaNome: null,
      mesaTipo: null,
      whatsappCliente: '(81) 98888-7777',
      whatsappNormalizado: '81988887777',
      statusConfirmacao: 'confirmado',
      statusCozinha: 'preparando',
      createdAtMs: 1000,
    }),
    makeOrder({
      id: 'o-done',
      codigo: '#0000',
      statusConfirmacao: 'confirmado',
      statusCozinha: 'entregue',
      createdAtMs: 500,
    }),
  ];

  // Kitchen queue includes ONLY confirmed & non-delivered orders, strictly sorted by createdAtMs asc
  const kitchen = getKitchenQueueOrders(orders);
  assert.deepEqual(
    kitchen.map((o) => o.id),
    ['o-del-confirmed', 'o-late']
  );

  // Anti-duplication matches pending delivery by normalized WhatsApp (ignores confirmed orders)
  assert.equal(findPendingDeliveryDuplicate(orders, '(81) 99539-4367')?.id, 'o-del-pending');
  assert.equal(findPendingDeliveryDuplicate(orders, '(81) 98888-7777'), null);

  // Edit alert detector & active badge count (2 kitchen + 1 pending delivery = 3)
  assert.deepEqual(
    getPendingEditAlertOrders(orders).map((o) => o.id),
    ['o-late']
  );
  assert.equal(countActiveComandasBadge(orders), 3);

  // Item line recalculation
  assert.equal(
    recalculatePedidoItemLineTotal({
      unitBasePrice: 15,
      extras: [{ id: 'b', name: 'Bacon', price: 6 }],
      quantity: 3,
    }),
    63
  );
});

test('metricsLogic: PIN hashing (default 8787), recovery codes, Brasília KPIs, charts, and origin split', () => {
  // Default PIN 8787 & SHA-256 verification
  assert.equal(DEFAULT_ADMIN_PIN, '8787');
  assert.equal(isValidPinFormat('8787'), true);
  assert.equal(isValidPinFormat('878'), false);
  assert.equal(isValidPinFormat('87a7'), false);
  assert.equal(sanitizePinInput('8a7-8799'), '8787');
  assert.equal(verifyAdminPin('8787', null), true);
  assert.equal(verifyAdminPin('8787', DEFAULT_ADMIN_PIN_HASH), true);
  assert.equal(verifyAdminPin('1234', DEFAULT_ADMIN_PIN_HASH), false);

  const customHash = hashAdminPin('4321');
  assert.notEqual(customHash, '4321');
  assert.equal(customHash.length, 64);
  assert.equal(verifyAdminPin('4321', customHash), true);
  assert.equal(verifyAdminPin('8787', customHash), false);

  // Recovery code verification & expiration
  const codeHash = hashRecoveryCode('654321');
  const baseNow = Date.UTC(2026, 6, 15, 22, 0, 0); // 2026-07-15 19:00 BRT (Wednesday)
  assert.equal(
    verifyRecoveryCode('654321', codeHash, baseNow + 60_000, baseNow).valid,
    true
  );
  assert.equal(
    verifyRecoveryCode('000000', codeHash, baseNow + 60_000, baseNow).reason,
    'mismatch'
  );
  assert.equal(
    verifyRecoveryCode('654321', codeHash, baseNow - 1, baseNow).reason,
    'expired'
  );

  // Sample orders across Today (Jul 15), Yesterday (Jul 14), Earlier This Week (Jul 13), Earlier This Month (Jul 2), Earlier This Year (May 10)
  const makeOrder = (overrides: Partial<PedidoDoc> = {}): PedidoDoc => ({
    id: 'p1',
    codigo: '#1001',
    tipo: 'local',
    mesaId: 'm1',
    mesaNome: 'Mesa 1',
    mesaTipo: 'individual',
    clienteNome: 'Cliente',
    whatsappCliente: '',
    whatsappNormalizado: '',
    modalidadeDelivery: null,
    endereco: '',
    formaPagamento: 'Na mesa',
    trocoPara: '',
    itens: [
      {
        itemId: 'b1',
        name: 'Vácuo',
        quantity: 1,
        unitBasePrice: 30,
        extras: [],
        lineTotal: 30,
      },
    ],
    total: 30,
    observacoesGerais: '',
    statusConfirmacao: 'confirmado',
    statusCozinha: 'entregue',
    solicitacaoAlteracao: false,
    solicitacaoAlteracaoEmMs: null,
    createdAtMs: baseNow,
    finalizadoAtMs: baseNow + 900_000,
    ...overrides,
  });

  const orders: PedidoDoc[] = [
    // Today (Jul 15 19:00 BRT): Local R$ 60 + Delivery R$ 90 = R$ 150
    makeOrder({ id: 'today-local', tipo: 'local', total: 60, createdAtMs: baseNow }),
    makeOrder({
      id: 'today-delivery',
      tipo: 'delivery',
      mesaId: null,
      mesaNome: null,
      modalidadeDelivery: 'delivery',
      total: 90,
      createdAtMs: baseNow - 30 * 60 * 1000,
    }),
    // Canceled & unconfirmed pending orders MUST NOT enter revenue or history
    makeOrder({
      id: 'today-canceled',
      tipo: 'delivery',
      total: 500,
      statusConfirmacao: 'cancelado',
      createdAtMs: baseNow,
    }),
    makeOrder({
      id: 'today-pending',
      tipo: 'delivery',
      total: 250,
      statusConfirmacao: 'aguardando_confirmacao',
      statusCozinha: 'aguardando',
      createdAtMs: baseNow,
    }),
    // Yesterday (Jul 14 20:00 BRT): R$ 100 -> Today vs Yesterday = +50%
    makeOrder({
      id: 'yesterday-local',
      tipo: 'local',
      total: 100,
      createdAtMs: Date.UTC(2026, 6, 14, 23, 0, 0),
    }),
    // Monday same week (Jul 13 19:00 BRT): R$ 50
    makeOrder({
      id: 'mon-week',
      tipo: 'delivery',
      total: 50,
      createdAtMs: Date.UTC(2026, 6, 13, 22, 0, 0),
    }),
    // Earlier this month (Jul 2 19:00 BRT): R$ 200
    makeOrder({
      id: 'jul-early',
      tipo: 'local',
      total: 200,
      createdAtMs: Date.UTC(2026, 6, 2, 22, 0, 0),
    }),
    // Earlier this year (May 10 19:00 BRT): R$ 300
    makeOrder({
      id: 'may-order',
      tipo: 'delivery',
      total: 300,
      createdAtMs: Date.UTC(2026, 4, 10, 22, 0, 0),
    }),
  ];

  // Format check DD/MM/YYYY • HH:mm
  assert.equal(formatOrderHistoryDateTimeBR(baseNow), '15/07/2026 • 19:00');

  // Filtering checks
  const todayFiltered = filterHistoryOrders(orders, {
    period: 'hoje',
    origin: 'todos',
    nowMs: baseNow,
  });
  assert.deepEqual(
    todayFiltered.map((o) => o.id),
    ['today-local', 'today-delivery']
  );

  const mayFiltered = filterHistoryOrders(orders, {
    period: 'mes_especifico',
    origin: 'delivery',
    specificMonthKey: '2026-05',
    nowMs: baseNow,
  });
  assert.deepEqual(
    mayFiltered.map((o) => o.id),
    ['may-order']
  );

  // KPIs
  const mesFiltered = filterHistoryOrders(orders, {
    period: 'mes',
    origin: 'todos',
    nowMs: baseNow,
  });
  const kpis = computeRevenueKPIs(orders, mesFiltered, baseNow);
  assert.equal(kpis.hojeTotal, 150);
  assert.equal(kpis.hojePedidos, 2);
  assert.equal(kpis.ontemTotal, 100);
  assert.equal(kpis.hojeVsOntemPct, 50);
  assert.equal(kpis.semanaTotal, 300); // 150 + 100 + 50
  assert.equal(kpis.mesTotal, 500); // 300 + 200
  assert.equal(kpis.mesPedidos, 5);
  assert.equal(kpis.ticketMedioMes, 100);
  assert.equal(kpis.anoTotal, 800); // 500 + 300
  assert.equal(kpis.anoPedidos, 6);

  // Origin split for today: Local 60 (40%) vs Delivery 90 (60%)
  const split = computeOriginSplit(todayFiltered);
  assert.equal(split.localTotal, 60);
  assert.equal(split.deliveryTotal, 90);
  assert.equal(split.localPct, 40);
  assert.equal(split.deliveryPct, 60);

  // Chart series lengths & totals
  const series7d = buildRevenueChartSeries(orders, '7d', baseNow);
  assert.equal(series7d.length, 7);
  assert.equal(series7d[series7d.length - 1].total, 150);

  const seriesMes = buildRevenueChartSeries(orders, 'mes', baseNow);
  assert.equal(seriesMes.length, 31); // July has 31 days

  const seriesAno = buildRevenueChartSeries(orders, 'ano', baseNow);
  assert.equal(seriesAno.length, 12);
  assert.equal(seriesAno[6].total, 500); // July
  assert.equal(seriesAno[4].total, 300); // May

  // Available months dropdown options
  const monthOpts = buildAvailableMonthOptions(orders, baseNow);
  assert.ok(monthOpts.length >= 12);
  assert.equal(monthOpts[0].value, '2026-07');
});

test('api/recuperar-pin: enforces POST, locks to owner email, sends Resend HTML email, and returns clear Portuguese errors on failure', async () => {
  resetRecoveryRateLimitForTests();
  const createMockRes = () => {
    let statusCode = 200;
    let jsonBody: unknown = null;
    return {
      res: {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(payload: unknown) {
          jsonBody = payload;
        },
        setHeader() {},
      },
      getStatus: () => statusCode,
      getBody: () => jsonBody as Record<string, unknown>,
    };
  };

  // Rejects GET
  const getMock = createMockRes();
  await recuperarPinHandler({ method: 'GET' }, getMock.res);
  assert.equal(getMock.getStatus(), 405);

  // Rejects arbitrary email (anti-open-relay)
  const wrongEmailMock = createMockRes();
  await recuperarPinHandler(
    { method: 'POST', body: { email: 'invasor@example.com', code: '123456' } },
    wrongEmailMock.res
  );
  assert.equal(wrongEmailMock.getStatus(), 403);

  // Rejects malformed code
  const badCodeMock = createMockRes();
  await recuperarPinHandler(
    { method: 'POST', body: { email: OWNER_RECOVERY_EMAIL, code: '12' } },
    badCodeMock.res
  );
  assert.equal(badCodeMock.getStatus(), 400);

  const prevResend = process.env.RESEND_API_KEY;
  const prevFrom = process.env.RESEND_FROM_EMAIL;
  const prevFetch = globalThis.fetch;

  try {
    // 1. Missing RESEND_API_KEY returns 503 with clear Portuguese error (never fakes sent)
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    const unconfiguredMock = createMockRes();
    await recuperarPinHandler(
      { method: 'POST', body: { email: OWNER_RECOVERY_EMAIL, code: '654321' } },
      unconfiguredMock.res
    );
    assert.equal(unconfiguredMock.getStatus(), 503);
    assert.equal(unconfiguredMock.getBody().sent, false);
    assert.equal(unconfiguredMock.getBody().configured, false);
    assert.match(String(unconfiguredMock.getBody().error), /RESEND_API_KEY/);

    // 2. Real Resend POST payload verification (success case)
    process.env.RESEND_API_KEY = 're_test_key_placeholder';
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(JSON.stringify({ id: 'email_123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const okMock = createMockRes();
    await recuperarPinHandler(
      { method: 'POST', body: { email: OWNER_RECOVERY_EMAIL, code: '482910' } },
      okMock.res
    );
    assert.equal(okMock.getStatus(), 200);
    assert.equal(okMock.getBody().sent, true);
    assert.equal(capturedUrl, 'https://api.resend.com/emails');
    assert.equal(capturedInit?.method, 'POST');
    const hdrs = capturedInit?.headers as Record<string, string>;
    assert.equal(hdrs.Authorization, 'Bearer re_test_key_placeholder');
    assert.equal(hdrs['Content-Type'], 'application/json');
    const payload = JSON.parse(String(capturedInit?.body)) as {
      from: string;
      to: string[];
      subject: string;
      html: string;
    };
    assert.equal(payload.from, 'Arcon Burguer <onboarding@resend.dev>');
    assert.deepEqual(payload.to, ['arconburguer@gmail.com']);
    assert.equal(payload.subject, 'Código para redefinir o PIN — Arcon Burguer');
    assert.match(payload.html, /482910/);
    assert.match(payload.html, /10 minutos/);

    // 3. Resend API error returns 502 with explicit Portuguese reason (never fakes sent)
    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({ message: 'API key is invalid' }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }) as typeof fetch;

    const errMock = createMockRes();
    await recuperarPinHandler(
      { method: 'POST', body: { email: OWNER_RECOVERY_EMAIL, code: '482910' } },
      errMock.res
    );
    assert.equal(errMock.getStatus(), 502);
    assert.equal(errMock.getBody().sent, false);
    assert.match(String(errMock.getBody().error), /RESEND_API_KEY inválida/);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevResend === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevResend;
    if (prevFrom === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = prevFrom;
    resetRecoveryRateLimitForTests();
  }
});

test('metricsLogic: deleting an order from history immediately recalculates all KPIs, charts, and Local vs. Delivery split', () => {
  const baseNow = Date.parse('2026-07-15T18:00:00Z'); // 15:00 Brasília
  const makeOrder = (
    id: string,
    tipo: 'local' | 'delivery',
    total: number,
    createdAtIso: string
  ): PedidoDoc => ({
    id,
    codigo: `#${id}`,
    tipo,
    mesaId: tipo === 'local' ? 'mesa-1' : null,
    mesaNome: tipo === 'local' ? 'Mesa 01' : null,
    mesaTipo: tipo === 'local' ? 'individual' : null,
    clienteNome: 'Cliente',
    whatsappCliente: '81999999999',
    whatsappNormalizado: '5581999999999',
    modalidadeDelivery: tipo === 'delivery' ? 'delivery' : null,
    endereco: tipo === 'delivery' ? 'Rua Teste, 10' : '',
    formaPagamento: 'pix',
    trocoPara: '',
    itens: [
      {
        itemId: 'p1',
        name: 'Vácuo',
        variantLabel: 'Triplo',
        quantity: 1,
        unitBasePrice: total,
        extras: [],
        lineTotal: total,
      },
    ],
    total,
    observacoesGerais: '',
    statusConfirmacao: 'confirmado',
    statusCozinha: 'entregue',
    solicitacaoAlteracao: false,
    solicitacaoAlteracaoEmMs: null,
    createdAtMs: Date.parse(createdAtIso),
    finalizadoAtMs: Date.parse(createdAtIso),
  });

  const initialOrders: PedidoDoc[] = [
    makeOrder('del-today-1', 'delivery', 90, '2026-07-15T16:00:00Z'),
    makeOrder('loc-today-2', 'local', 60, '2026-07-15T17:00:00Z'),
    makeOrder('loc-yest-3', 'local', 100, '2026-07-14T16:00:00Z'),
  ];

  const afterDeletion = initialOrders.filter((o) => o.id !== 'del-today-1');

  const filteredBefore = filterHistoryOrders(initialOrders, {
    period: 'mes',
    origin: 'todos',
    nowMs: baseNow,
  });
  const kpisBefore = computeRevenueKPIs(initialOrders, filteredBefore, baseNow);
  assert.equal(kpisBefore.hojeTotal, 150);
  assert.equal(kpisBefore.mesTotal, 250);
  assert.equal(kpisBefore.anoTotal, 250);

  const filteredAfter = filterHistoryOrders(afterDeletion, {
    period: 'mes',
    origin: 'todos',
    nowMs: baseNow,
  });
  const kpisAfter = computeRevenueKPIs(afterDeletion, filteredAfter, baseNow);
  assert.equal(kpisAfter.hojeTotal, 60);
  assert.equal(kpisAfter.hojePedidos, 1);
  assert.equal(kpisAfter.ontemTotal, 100);
  assert.equal(kpisAfter.semanaTotal, 160);
  assert.equal(kpisAfter.mesTotal, 160);
  assert.equal(kpisAfter.anoTotal, 160);
  assert.equal(kpisAfter.faturamentoPeriodo, 160);
  assert.equal(kpisAfter.ticketMedioMes, 80);

  const splitAfter = computeOriginSplit(filteredAfter);
  assert.equal(splitAfter.localTotal, 160);
  assert.equal(splitAfter.deliveryTotal, 0);
  assert.equal(splitAfter.localPct, 100);
  assert.equal(splitAfter.deliveryPct, 0);

  const series7dAfter = buildRevenueChartSeries(afterDeletion, '7d', baseNow);
  assert.equal(series7dAfter[series7dAfter.length - 1].total, 60);
  assert.equal(series7dAfter[series7dAfter.length - 1].orderCount, 1);
});

test('promotions-to-bag: builds promo CartItem, sums into bag total, converts to Firestore PedidoItem, and formats WhatsApp delivery message', () => {
  const promoCartItem = buildPromotionCartItem({
    id: 'promo-combo-1',
    titulo: 'Combo Na Brasa',
    descricao: '   Rei das Curvas + Batata P + Refrigerante lata gelado   ',
    precoPromocional: 24.9,
  });

  assert.equal(promoCartItem.itemId, 'promo-promo-combo-1');
  assert.equal(promoCartItem.name, 'Combo Na Brasa');
  assert.equal(promoCartItem.category, 'promocao');
  assert.equal(promoCartItem.variantLabel, 'Promoção');
  assert.equal(promoCartItem.unitBasePrice, 24.9);
  assert.equal(promoCartItem.quantity, 1);
  assert.equal(
    promoCartItem.notes,
    'Rei das Curvas + Batata P + Refrigerante lata gelado'
  );

  // Avoid redundant "(Promoção)" suffix when title already mentions "Promoção"
  const titledPromo = buildPromotionCartItem({
    id: 'promo-2',
    titulo: 'PROMOÇÃO DE FIM DE ANO',
    descricao: 'A'.repeat(160),
    precoPromocional: 20,
  });
  assert.equal(titledPromo.variantLabel, undefined);
  assert.equal(titledPromo.notes?.length, 140);
  assert.equal(titledPromo.notes?.endsWith('…'), true);
  assert.equal(summarizePromotionDescription('   '), undefined);

  // Combines cleanly with regular menu items in bag count & subtotal
  const burgerItem: CartItem = {
    cartKey: buildCartKey({ itemId: 'r-22' }),
    itemId: 'r-22',
    name: 'R-22',
    category: 'burger',
    unitBasePrice: 15,
    extras: [],
    quantity: 1,
  };
  const cart: CartItem[] = [
    { ...promoCartItem, quantity: 2 },
    burgerItem,
  ];
  assert.equal(getCartCount(cart), 3);
  assert.equal(Number(getCartSubtotal(cart).toFixed(2)), 64.8);

  // Converts seamlessly to Firestore PedidoItem (used by both Mesas/Local and Delivery -> Comandas & Histórico)
  const pedidoItems = cartItemsToPedidoItems(cart);
  assert.equal(pedidoItems.length, 2);
  assert.equal(pedidoItems[0].itemId, 'promo-promo-combo-1');
  assert.equal(pedidoItems[0].name, 'Combo Na Brasa');
  assert.equal(pedidoItems[0].variantLabel, 'Promoção');
  assert.equal(pedidoItems[0].quantity, 2);
  assert.equal(pedidoItems[0].unitBasePrice, 24.9);
  assert.equal(Number(pedidoItems[0].lineTotal.toFixed(2)), 49.8);
  assert.equal(
    pedidoItems[0].notes,
    'Rei das Curvas + Batata P + Refrigerante lata gelado'
  );

  // Formats cleanly inside the unified WhatsApp checkout message
  const msg = buildWhatsAppOrderMessage(
    cart,
    {
      fulfillment: 'delivery',
      customerName: 'Lucas',
      customerWhatsapp: '(81) 99539-4367',
      address: 'Rua Principal, 120',
      paymentMethod: 'Pix',
      needsChange: false,
      changeFor: '',
    },
    '#0042'
  );
  assert.match(msg, /2x Combo Na Brasa \(Promoção\)/);
  assert.match(msg, /Detalhes: Rei das Curvas \+ Batata P \+ Refrigerante lata gelado/);
  assert.match(msg, /49,80/);
  assert.match(msg, /64,80/);
});
