import React, { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BRAND } from '../data/menuData';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  CartItem,
  CheckoutFormData,
  formatBRL,
  getCartItemLineTotal,
  getCartSubtotal,
  PaymentMethod,
  validateCheckoutForm,
} from '../utils/catalogLogic';
import {
  formatBrazilWhatsAppMask,
  MesaDoc,
} from '../utils/comandasLogic';
import {
  SubmitDeliveryOrderResult,
  SubmitTableOrderResult,
} from '../hooks/useComandas';
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  WhatsAppIcon,
} from './BrandGraphics';
import { CustomSelect, CustomSelectOption } from './CustomSelect';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  activeTable?: MesaDoc | null;
  onClose: () => void;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onClearCart: () => void;
  onSubmitTableOrder?: (params: {
    mesa: MesaDoc;
    clienteNome: string;
    cartItems: CartItem[];
    observacoesGerais: string;
  }) => Promise<SubmitTableOrderResult>;
  onTableOrderSubmitted?: (result: SubmitTableOrderResult) => void;
  onSubmitDeliveryOrder?: (params: {
    form: CheckoutFormData;
    cartItems: CartItem[];
  }) => Promise<SubmitDeliveryOrderResult>;
}

const PAYMENT_OPTIONS: CustomSelectOption<PaymentMethod>[] = [
  { value: 'Pix', label: 'Pix', hint: 'Chave enviada na confirmação' },
  { value: 'Dinheiro', label: 'Dinheiro', hint: 'Com opção de troco' },
  { value: 'Cartão de Crédito', label: 'Cartão de Crédito', hint: 'Maquininha na entrega/retirada' },
  { value: 'Cartão de Débito', label: 'Cartão de Débito', hint: 'Maquininha na entrega/retirada' },
];

export const CartDrawer = memo(function CartDrawer({
  isOpen,
  items,
  activeTable = null,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onSubmitTableOrder,
  onTableOrderSubmitted,
  onSubmitDeliveryOrder,
}: CartDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'sent'>('bag');
  const [form, setForm] = useState<CheckoutFormData>({
    fulfillment: 'delivery',
    customerName: '',
    customerWhatsapp: '',
    address: '',
    paymentMethod: 'Pix',
    needsChange: false,
    changeFor: '',
  });
  const [tableCustomerName, setTableCustomerName] = useState('');
  const [tableGeneralNotes, setTableGeneralNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof CheckoutFormData, string>>>({});
  const [generatedMessage, setGeneratedMessage] = useState('');
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const [deliveryUpdatedExisting, setDeliveryUpdatedExisting] = useState(false);
  const [deliveryOrderCode, setDeliveryOrderCode] = useState<string | null>(null);
  const [tableSentResult, setTableSentResult] = useState<SubmitTableOrderResult | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const prevDoc = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.documentElement.style.overflow = prevDoc;
      document.body.style.overflow = prevBody;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (items.length === 0 && step === 'checkout') {
      setStep('bag');
    }
  }, [items.length, step]);

  if (!isOpen) return null;

  const subtotal = getCartSubtotal(items);

  const handleChangeForBlur = () => {
    if (form.paymentMethod === 'Dinheiro' && form.needsChange) {
      const check = validateCheckoutForm(form, subtotal, { requireWhatsapp: true });
      setErrors((prev) => ({ ...prev, changeFor: check.errors.changeFor }));
    }
  };

  const handleSubmitTableCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTable || !onSubmitTableOrder || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await onSubmitTableOrder({
        mesa: activeTable,
        clienteNome: tableCustomerName,
        cartItems: items,
        observacoesGerais: tableGeneralNotes,
      });
      setTableSentResult(result);
      setTableGeneralNotes('');
      onTableOrderSubmitted?.(result);
      onClearCart();
      setStep('sent');
    } catch {
      setSubmitError(
        'Não foi possível enviar o pedido para a cozinha agora. Verifique sua conexão e tente novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTable) {
      await handleSubmitTableCheckout(e);
      return;
    }

    const result = validateCheckoutForm(form, subtotal, { requireWhatsapp: true });
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setSubmitting(true);

    let savedCode: string | undefined;
    let updatedExisting = false;
    try {
      if (onSubmitDeliveryOrder) {
        const saved = await onSubmitDeliveryOrder({ form, cartItems: items });
        savedCode = saved.codigo;
        updatedExisting = saved.updatedExisting;
      }
    } catch {
      // Never block WhatsApp checkout if Firestore rules are pending or offline
    } finally {
      setSubmitting(false);
    }

    const msg = buildWhatsAppOrderMessage(items, form, savedCode);
    const url = buildWhatsAppUrl(msg);
    setTableSentResult(null);
    setDeliveryOrderCode(savedCode ?? null);
    setDeliveryUpdatedExisting(updatedExisting);
    setGeneratedMessage(msg);
    setWhatsappUrl(url);
    setCopied(false);
    setStep('sent');

    // Launch WhatsApp in a new tab via anchor element (avoids window.open)
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyOrder = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(generatedMessage);
      } else {
        const ta = document.createElement('textarea');
        ta.value = generatedMessage;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = generatedMessage;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    }
  };

  const handleFinishAndClear = () => {
    onClearCart();
    setStep('bag');
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sua sacola de compras"
      className="fixed inset-0 z-[73] flex items-end md:items-stretch md:justify-end"
    >
      {/* Solid translucent sibling backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 bg-slate-950/75"
      />

      {/* Drawer (desktop right) / Bottom-Sheet (mobile max-h-[88dvh]) */}
      <div className="sheet-panel-enter relative z-10 w-full md:w-[430px] max-h-[88dvh] md:max-h-none md:h-full rounded-t-3xl md:rounded-none bg-[#FAF8F5] dark:bg-[#111827] border-t md:border-t-0 md:border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]">
        {/* Header (shrink-0) */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('bag')}
                aria-label="Voltar para a sacola"
                className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#38BDF8] cursor-pointer"
              >
                ← Voltar
              </button>
            )}
            <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white truncate">
              {step === 'bag'
                ? activeTable
                  ? `Sacola • ${activeTable.nome}`
                  : 'Sua Sacola'
                : step === 'checkout'
                ? activeTable
                  ? `Pedido na ${activeTable.nome}`
                  : 'Finalizar Pedido'
                : tableSentResult
                ? 'Pedido Enviado!'
                : 'Pedido Pronto!'}
            </h2>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Fechar sacola"
            className="relative z-20 w-11 h-11 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] text-slate-700 dark:text-slate-200 hover:border-[#FF5A00] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body (flex-1 min-h-0 overflow-y-auto overscroll-contain) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
          {step === 'bag' && (
            <>
              {items.length === 0 ? (
                <div className="py-12 text-center flex flex-col items-center gap-3">
                  <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
                    Sua sacola está vazia
                  </p>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs">
                    Escolha seus hambúrgueres na brasa, porções ou bebidas geladas no cardápio.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-2 min-h-[44px] px-5 rounded-xl bg-[#FF5A00] text-white text-sm font-bold cursor-pointer"
                  >
                    Explorar Cardápio
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {items.map((item) => (
                    <div
                      key={item.cartKey}
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B2436]/75 p-3.5 flex flex-col gap-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                            {item.name}
                            {item.variantLabel ? ` (${item.variantLabel})` : ''}
                          </h3>
                          {item.includedSauce && (
                            <p className="text-xs text-[#0284C7] dark:text-[#38BDF8] mt-0.5">
                              Molho: {item.includedSauce}
                            </p>
                          )}
                          {item.extras.length > 0 && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                              + {item.extras.map((e) => e.name).join(', ')}
                            </p>
                          )}
                          {item.notes && (
                            <p
                              className={`text-xs mt-0.5 ${
                                item.category === 'promocao'
                                  ? 'text-slate-600 dark:text-slate-300'
                                  : 'italic text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {item.category === 'promocao'
                                ? item.notes
                                : `Obs.: ${item.notes}`}
                            </p>
                          )}
                        </div>

                        <span className="text-sm font-bold text-[#EA580C] dark:text-[#FF5A00] tabular-nums shrink-0">
                          {formatBRL(getCartItemLineTotal(item))}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.cartKey)}
                          className="min-h-[36px] px-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          Remover
                        </button>

                        <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-[#090E1A]">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.cartKey, -1)}
                            aria-label={`Diminuir quantidade de ${item.name}`}
                            className="min-h-[38px] min-w-[38px] text-base font-bold text-slate-700 dark:text-slate-200 hover:text-[#FF5A00] cursor-pointer"
                          >
                            −
                          </button>
                          <span className="min-w-[26px] text-center text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.cartKey, 1)}
                            aria-label={`Aumentar quantidade de ${item.name}`}
                            className="min-h-[38px] min-w-[38px] text-base font-bold text-slate-700 dark:text-slate-200 hover:text-[#FF5A00] cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  {activeTable ? (
                    <p className="mt-1 rounded-xl border border-[#FF5A00]/35 bg-[#FF5A00]/10 px-3.5 py-2.5 text-xs text-slate-800 dark:text-orange-100">
                      <strong>Atendimento na {activeTable.nome}:</strong> seu pedido será enviado diretamente para a cozinha.
                    </p>
                  ) : (
                    <p className="mt-1 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3.5 py-2.5 text-xs text-slate-700 dark:text-sky-200">
                      {BRAND.deliveryFeeNotice}
                    </p>
                  )}
                </div>
              )}
            </>
          )}

          {step === 'checkout' && activeTable && (
            <form
              id="arcon-checkout-form"
              onSubmit={handleSubmitCheckout}
              noValidate
              className="flex flex-col gap-4"
            >
              <div className="rounded-xl border border-[#FF5A00]/40 bg-[#FF5A00]/10 px-4 py-3 text-xs sm:text-sm text-slate-800 dark:text-orange-100">
                <strong>Origem:</strong> {activeTable.nome}
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  O pedido entra imediatamente na fila da cozinha. Você terá 5 minutos após o envio para solicitar alterações se precisar.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="table-checkout-name"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Seu Nome (opcional)
                </label>
                <input
                  id="table-checkout-name"
                  type="text"
                  value={tableCustomerName}
                  onChange={(e) => setTableCustomerName(e.target.value)}
                  placeholder="Ex.: Ana (para facilitar a entrega na mesa)"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="table-checkout-notes"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Observações Gerais (opcional)
                </label>
                <textarea
                  id="table-checkout-notes"
                  rows={2}
                  value={tableGeneralNotes}
                  onChange={(e) => setTableGeneralNotes(e.target.value)}
                  placeholder="Ex.: trazer guardanapos extras, enviar bebidas primeiro..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00]"
                />
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {submitError}
                </div>
              )}
            </form>
          )}

          {step === 'checkout' && !activeTable && (
            <form
              id="arcon-checkout-form"
              onSubmit={handleSubmitCheckout}
              noValidate
              className="flex flex-col gap-4"
            >
              {/* Fulfillment Type */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Como deseja receber?
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, fulfillment: 'delivery' }))
                    }
                    aria-pressed={form.fulfillment === 'delivery'}
                    className={`min-h-[46px] px-3 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      form.fulfillment === 'delivery'
                        ? 'border-[#FF5A00] bg-[#FF5A00] text-white'
                        : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    Delivery (Entrega)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, fulfillment: 'retirada' }))
                    }
                    aria-pressed={form.fulfillment === 'retirada'}
                    className={`min-h-[46px] px-3 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      form.fulfillment === 'retirada'
                        ? 'border-[#38BDF8] bg-[#0EA5E9] text-white'
                        : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    Retirada no Local
                  </button>
                </div>
              </div>

              {/* Customer Name */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="checkout-name"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Seu Nome *
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  value={form.customerName}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, customerName: e.target.value }));
                    if (errors.customerName) {
                      setErrors((prev) => ({ ...prev, customerName: undefined }));
                    }
                  }}
                  placeholder="Ex.: João Pedro"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00]"
                />
                {errors.customerName && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {errors.customerName}
                  </p>
                )}
              </div>

              {/* Mandatory Customer WhatsApp (Anti-duplication & Confirmation) */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="checkout-whatsapp"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Seu WhatsApp (com DDD) *
                </label>
                <input
                  id="checkout-whatsapp"
                  data-testid="checkout-whatsapp-input"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  value={form.customerWhatsapp ?? ''}
                  onChange={(e) => {
                    const masked = formatBrazilWhatsAppMask(e.target.value);
                    setForm((prev) => ({ ...prev, customerWhatsapp: masked }));
                    if (errors.customerWhatsapp) {
                      setErrors((prev) => ({ ...prev, customerWhatsapp: undefined }));
                    }
                  }}
                  placeholder="(81) 99999-9999"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00]"
                />
                {errors.customerWhatsapp ? (
                  <p
                    data-testid="checkout-whatsapp-error"
                    className="text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    {errors.customerWhatsapp}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Usamos seu número para confirmar o pedido e evitar envios duplicados.
                  </p>
                )}
              </div>

              {/* Address (Only when Delivery) */}
              {form.fulfillment === 'delivery' ? (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="checkout-address"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Endereço Completo *
                  </label>
                  <textarea
                    id="checkout-address"
                    rows={2}
                    value={form.address}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, address: e.target.value }));
                      if (errors.address) {
                        setErrors((prev) => ({ ...prev, address: undefined }));
                      }
                    }}
                    placeholder="Rua, número, bairro, ponto de referência..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00]"
                  />
                  {errors.address && (
                    <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {errors.address}
                    </p>
                  )}
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {BRAND.deliveryFeeNotice}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3.5 py-3 text-xs text-slate-700 dark:text-sky-200">
                  <strong>Retirada no local:</strong> {BRAND.locationLabel}
                </div>
              )}

              {/* Payment Method via Custom Portal <CustomSelect /> */}
              <CustomSelect<PaymentMethod>
                id="checkout-payment"
                label="Forma de Pagamento"
                value={form.paymentMethod}
                options={PAYMENT_OPTIONS}
                onChange={(val) =>
                  setForm((prev) => ({
                    ...prev,
                    paymentMethod: val,
                    needsChange: val === 'Dinheiro' ? prev.needsChange : false,
                    changeFor: val === 'Dinheiro' ? prev.changeFor : '',
                  }))
                }
              />

              {/* Conditional Change Question when Dinheiro */}
              {form.paymentMethod === 'Dinheiro' && (
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B2436]/60 p-3.5 flex flex-col gap-3">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Precisa de troco?
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setForm((prev) => ({
                          ...prev,
                          needsChange: false,
                          changeFor: '',
                        }));
                        setErrors((prev) => ({ ...prev, changeFor: undefined }));
                      }}
                      aria-pressed={!form.needsChange}
                      className={`min-h-[42px] rounded-lg border text-xs font-bold cursor-pointer ${
                        !form.needsChange
                          ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                          : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Não precisa
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, needsChange: true }))
                      }
                      aria-pressed={form.needsChange}
                      className={`min-h-[42px] rounded-lg border text-xs font-bold cursor-pointer ${
                        form.needsChange
                          ? 'border-[#FF5A00] bg-[#FF5A00]/15 text-[#EA580C] dark:text-[#FF5A00]'
                          : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Sim, preciso
                    </button>
                  </div>

                  {form.needsChange && (
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="checkout-change"
                        className="text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        Troco para quanto? (R$)
                      </label>
                      <input
                        id="checkout-change"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={form.changeFor}
                        onChange={(e) => {
                          // Allow free editing / clearing; keep digits only
                          const digitsOnly = e.target.value.replace(/[^\d]/g, '');
                          setForm((prev) => ({ ...prev, changeFor: digitsOnly }));
                          if (errors.changeFor) {
                            setErrors((prev) => ({ ...prev, changeFor: undefined }));
                          }
                        }}
                        onBlur={handleChangeForBlur}
                        placeholder="Ex.: 100"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#090E1A] text-base sm:text-sm text-slate-900 dark:text-white tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A00]"
                      />
                      {errors.changeFor && (
                        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                          {errors.changeFor}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </form>
          )}

          {step === 'sent' && tableSentResult && (
            <div className="flex flex-col gap-4 py-2">
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/12 p-5 text-center">
                <div className="mx-auto w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 inline-flex items-center justify-center">
                  <CheckIcon className="w-6 h-6" />
                </div>
                <p className="mt-3 font-display text-2xl font-extrabold uppercase text-emerald-800 dark:text-emerald-200">
                  Pedido {tableSentResult.codigo} enviado!
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-white">
                  {tableSentResult.mesaNome} • {formatBRL(tableSentResult.total)}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Seu pedido já entrou na fila da cozinha. Se precisar ajustar algo, use o botão{' '}
                  <strong>“Solicitar alteração no pedido”</strong> no topo do cardápio nos próximos 5 minutos.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setStep('bag');
                  onClose();
                }}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white font-bold text-sm transition-colors cursor-pointer"
              >
                Voltar ao Cardápio
              </button>
            </div>
          )}

          {step === 'sent' && !tableSentResult && (
            <div className="flex flex-col gap-4">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-200">
                <p className="font-bold">
                  {deliveryOrderCode
                    ? `Pedido ${deliveryOrderCode} registrado!`
                    : 'Pedido formatado com sucesso!'}
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  Envie a mensagem no WhatsApp abaixo para confirmarmos seu pedido e enviá-lo para a cozinha.
                </p>
              </div>

              {deliveryUpdatedExisting && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <strong>Pedido atualizado sem duplicar:</strong> já havia um pedido aguardando confirmação para este WhatsApp e atualizamos ele com seus itens atuais.
                </div>
              )}

              <pre
                data-testid="whatsapp-order-preview"
                className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090E1A] p-3.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200 font-sans max-h-60 overflow-y-auto"
              >
                {generatedMessage}
              </pre>

              <div className="flex flex-col gap-2.5">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <WhatsAppIcon className="w-5 h-5" />
                  <span>Abrir no WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyOrder}
                  className="min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-slate-800 dark:text-slate-100 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:border-[#38BDF8] transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <CheckIcon className="w-4 h-4 text-emerald-500" />
                      <span>Pedido copiado!</span>
                    </>
                  ) : (
                    <>
                      <CopyIcon className="w-4 h-4" />
                      <span>Copiar Pedido</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleFinishAndClear}
                  className="min-h-[42px] text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  Limpar sacola e voltar ao cardápio
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer (shrink-0) */}
        {step !== 'sent' && items.length > 0 && (
          <div className="shrink-0 px-5 py-4 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#090E1A]/85 flex flex-col gap-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                Subtotal
              </span>
              <span
                data-testid="cart-subtotal"
                className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums"
              >
                {formatBRL(subtotal)}
              </span>
            </div>

            {step === 'bag' ? (
              <button
                key="bag-continue-btn"
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white font-bold text-base shadow-lg shadow-[#FF5A00]/25 transition-colors cursor-pointer"
              >
                {activeTable ? `Continuar (${activeTable.nome})` : 'Continuar para Checkout'}
              </button>
            ) : activeTable ? (
              <button
                key="table-submit-btn"
                type="submit"
                form="arcon-checkout-form"
                disabled={submitting}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white font-bold text-base inline-flex items-center justify-center gap-2 shadow-lg shadow-[#FF5A00]/25 transition-colors cursor-pointer"
              >
                <span>
                  {submitting ? 'Enviando pedido...' : 'Enviar Pedido para a Cozinha'}
                </span>
              </button>
            ) : (
              <button
                key="delivery-submit-btn"
                type="submit"
                form="arcon-checkout-form"
                disabled={submitting}
                className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-base inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition-colors cursor-pointer"
              >
                <WhatsAppIcon className="w-5 h-5" />
                <span>{submitting ? 'Registrando pedido...' : 'Enviar no WhatsApp'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
});
