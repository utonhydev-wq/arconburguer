import test from 'node:test';
import assert from 'node:assert/strict';
import { getStoreStatus } from './storeHours';
import {
  buildCartKey,
  buildWhatsAppOrderMessage,
  CartItem,
  CheckoutFormData,
  filterCatalogItems,
  getCartSubtotal,
  validateCheckoutForm,
} from './catalogLogic';
import { generateAssistantReply } from './assistantLogic';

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
