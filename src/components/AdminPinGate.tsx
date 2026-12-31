import React, { memo, useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RequestRecoveryEmailResult } from '../hooks/useAdminPin';
import {
  DEFAULT_ADMIN_PIN,
  isValidPinFormat,
  OWNER_RECOVERY_EMAIL,
  sanitizePinInput,
} from '../utils/metricsLogic';
import { CloseIcon } from './BrandGraphics';

export interface SharedPinController {
  loadingPin: boolean;
  checkPin: (candidatePin: string) => boolean;
  saveNewPin: (newPin: string) => Promise<void>;
  resetPinToDefault: () => Promise<void>;
  requestEmailRecoveryCode: () => Promise<RequestRecoveryEmailResult>;
  verifyRecoveryCodeAndResetPin: (
    candidateCode: string,
    newPin: string
  ) => Promise<void>;
  hasActiveRecoveryCode: boolean;
}

export function PinLockIcon({
  unlocked = false,
  className = 'w-5 h-5',
}: {
  unlocked?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      {unlocked ? (
        <path d="M7 11V7a5 5 0 0 1 9.9-1" />
      ) : (
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      )}
    </svg>
  );
}

export function PinKeyIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="7.5" cy="15.5" r="5.5" />
      <path d="m21 2-9.6 9.6" />
      <path d="m15.5 7.5 3 3L22 7l-3-3" />
    </svg>
  );
}

interface AdminPinLockScreenProps {
  sectionKey: 'cardapio' | 'metricas';
  sectionTitle: string;
  sectionSubtitle: string;
  pinController: SharedPinController;
  onUnlock: () => void;
  onNotify: (message: string) => void;
}

export const AdminPinLockScreen = memo(function AdminPinLockScreen({
  sectionKey,
  sectionTitle,
  sectionSubtitle,
  pinController,
  onUnlock,
  onNotify,
}: AdminPinLockScreenProps) {
  const {
    loadingPin,
    checkPin,
    requestEmailRecoveryCode,
    verifyRecoveryCodeAndResetPin,
    hasActiveRecoveryCode,
  } = pinController;

  // Main PIN Gate State
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  // Simplified "Esqueci meu PIN" Modal State (2-step email verification code ONLY)
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryStep, setRecoveryStep] = useState<1 | 2>(1);
  const [sendingCode, setSendingCode] = useState(false);
  const [savingRecoveryPin, setSavingRecoveryPin] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoveryStatus, setRecoveryStatus] = useState<{
    tone: 'success' | 'info';
    text: string;
  } | null>(null);
  const [emailCodeInput, setEmailCodeInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmNewPinInput, setConfirmNewPinInput] = useState('');

  // Reset PIN error when switching between locked tabs
  useEffect(() => {
    setPinInput('');
    setPinError(null);
  }, [sectionKey]);

  // Escape closes recovery modal when idle
  useEffect(() => {
    if (!recoveryOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sendingCode && !savingRecoveryPin) {
        setRecoveryOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [recoveryOpen, sendingCode, savingRecoveryPin]);

  const handleUnlockSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!isValidPinFormat(pinInput)) {
        setPinError('Digite os 4 números do seu PIN.');
        return;
      }
      if (!checkPin(pinInput)) {
        setPinError('PIN incorreto. Tente novamente ou clique em "Esqueci meu PIN".');
        setPinInput('');
        return;
      }
      setPinError(null);
      setPinInput('');
      onUnlock();
    },
    [pinInput, checkPin, onUnlock]
  );

  const openRecoveryModal = useCallback(() => {
    setRecoveryError(null);
    setRecoveryStatus(
      hasActiveRecoveryCode
        ? {
            tone: 'info',
            text: `Já existe um código ativo enviado para ${OWNER_RECOVERY_EMAIL}. Informe o código recebido ou clique em "Reenviar código".`,
          }
        : null
    );
    setEmailCodeInput('');
    setNewPinInput('');
    setConfirmNewPinInput('');
    setRecoveryStep(hasActiveRecoveryCode ? 2 : 1);
    setRecoveryOpen(true);
  }, [hasActiveRecoveryCode]);

  const handleSendRecoveryCode = useCallback(async () => {
    setSendingCode(true);
    setRecoveryError(null);
    setRecoveryStatus(null);
    try {
      const result = await requestEmailRecoveryCode();
      if (result.sent) {
        setRecoveryStatus({
          tone: 'success',
          text: result.message,
        });
        setRecoveryStep(2);
      } else {
        setRecoveryError(result.message);
      }
    } catch {
      setRecoveryError(
        'Não foi possível enviar o código agora. Verifique sua conexão e tente novamente.'
      );
    } finally {
      setSendingCode(false);
    }
  }, [requestEmailRecoveryCode]);

  const handleSaveRecoveredPin = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setRecoveryError(null);

      const cleanCode = emailCodeInput.replace(/\D/g, '').slice(0, 6);
      if (cleanCode.length !== 6) {
        setRecoveryError('Digite o código de 6 dígitos enviado para o e-mail.');
        return;
      }
      if (!isValidPinFormat(newPinInput)) {
        setRecoveryError('O novo PIN precisa ter exatamente 4 números.');
        return;
      }
      if (newPinInput !== confirmNewPinInput) {
        setRecoveryError('A confirmação do novo PIN não confere.');
        return;
      }

      setSavingRecoveryPin(true);
      try {
        await verifyRecoveryCodeAndResetPin(cleanCode, newPinInput);
        setRecoveryOpen(false);
        setEmailCodeInput('');
        setNewPinInput('');
        setConfirmNewPinInput('');
        onUnlock();
        onNotify('Novo PIN salvo com sucesso! Cardápio e Histórico desbloqueados.');
      } catch (err) {
        setRecoveryError(
          err instanceof Error
            ? err.message
            : 'Não foi possível validar o código agora. Tente novamente.'
        );
      } finally {
        setSavingRecoveryPin(false);
      }
    },
    [
      emailCodeInput,
      newPinInput,
      confirmNewPinInput,
      verifyRecoveryCodeAndResetPin,
      onUnlock,
      onNotify,
    ]
  );

  const isBusy = sendingCode || savingRecoveryPin;

  return (
    <div
      key={`pin-locked-${sectionKey}`}
      data-testid={`admin-${sectionKey}-pin-gate`}
      className="admin-tab-panel-enter py-4 sm:py-8 flex items-center justify-center"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <span className="w-12 h-12 rounded-2xl border border-[#FF5A00]/35 bg-[#FF5A00]/12 text-[#EA580C] dark:text-[#FF5A00] inline-flex items-center justify-center">
            <PinLockIcon className="w-5 h-5" />
          </span>
          <h2 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
            {sectionTitle}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {sectionSubtitle}
          </p>
        </div>

        <form onSubmit={handleUnlockSubmit} className="mt-6 flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`admin-${sectionKey}-pin-input`}
              className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              PIN de 4 dígitos
            </label>
            <input
              id={`admin-${sectionKey}-pin-input`}
              data-testid={`admin-${sectionKey}-pin-input`}
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              autoComplete="off"
              autoFocus
              value={pinInput}
              onChange={(e) => {
                setPinInput(sanitizePinInput(e.target.value));
                if (pinError) setPinError(null);
              }}
              placeholder="••••"
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.5em] font-bold text-base sm:text-sm text-slate-900 dark:text-white placeholder:tracking-widest placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
            />
          </div>

          {pinError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
            >
              {pinError}
            </div>
          )}

          <button
            type="submit"
            disabled={loadingPin}
            data-testid={`admin-${sectionKey}-unlock-btn`}
            className="w-full min-h-[48px] rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold tracking-wide shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
          >
            {loadingPin ? 'Verificando...' : 'Desbloquear'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-white/[0.06] flex justify-center">
          <button
            type="button"
            data-testid={`admin-${sectionKey}-forgot-pin-btn`}
            onClick={openRecoveryModal}
            className="min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:underline cursor-pointer"
          >
            Esqueci meu PIN
          </button>
        </div>
      </div>

      {/* Simplified "Esqueci meu PIN" Modal — Email Code ONLY to arconburguer@gmail.com */}
      {recoveryOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Recuperar PIN de acesso"
            data-testid="admin-pin-recovery-modal"
            className="fixed inset-0 z-[76] flex items-center justify-center p-4"
          >
            <div
              onClick={() => !isBusy && setRecoveryOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 bg-slate-950/80"
            />
            <div className="sheet-panel-enter relative z-10 w-full max-w-md max-h-[90dvh] rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] shadow-2xl flex flex-col overflow-hidden duration-150 sm:duration-[110ms]">
              <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white">
                    Recuperar PIN
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Código enviado para {OWNER_RECOVERY_EMAIL}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setRecoveryOpen(false)}
                  aria-label="Fechar"
                  className="w-10 h-10 rounded-xl border border-slate-200 dark:border-white/12 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0 disabled:opacity-60"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 flex flex-col gap-4">
                {recoveryError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
                  >
                    {recoveryError}
                  </div>
                )}

                {recoveryStatus && (
                  <div
                    role="status"
                    className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                      recoveryStatus.tone === 'success'
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#0369A1] dark:text-[#38BDF8]'
                    }`}
                  >
                    {recoveryStatus.text}
                  </div>
                )}

                {recoveryStep === 1 ? (
                  <div className="flex flex-col gap-4">
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Enviaremos um código de verificação temporário de 6 dígitos para o e-mail{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {OWNER_RECOVERY_EMAIL}
                      </strong>{' '}
                      para redefinir seu PIN de acesso.
                    </p>

                    <button
                      type="button"
                      disabled={sendingCode}
                      data-testid="recovery-send-code-btn"
                      onClick={() => void handleSendRecoveryCode()}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
                    >
                      {sendingCode ? 'Enviando código...' : 'Enviar código para o e-mail'}
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSaveRecoveredPin}
                    className="flex flex-col gap-3.5"
                    noValidate
                  >
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="recovery-email-code"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Código recebido (6 dígitos)
                      </label>
                      <input
                        id="recovery-email-code"
                        data-testid="recovery-email-code-input"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={6}
                        autoComplete="one-time-code"
                        value={emailCodeInput}
                        onChange={(e) => {
                          setEmailCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                          if (recoveryError) setRecoveryError(null);
                        }}
                        placeholder="000000"
                        className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.35em] font-bold text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="recovery-step2-new-pin"
                          className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Novo PIN (4 dígitos)
                        </label>
                        <input
                          id="recovery-step2-new-pin"
                          data-testid="recovery-new-pin-input"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={4}
                          autoComplete="off"
                          value={newPinInput}
                          onChange={(e) => {
                            setNewPinInput(sanitizePinInput(e.target.value));
                            if (recoveryError) setRecoveryError(null);
                          }}
                          placeholder="4 dígitos"
                          className="w-full min-h-[46px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.3em] font-bold text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="recovery-step2-confirm-pin"
                          className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Confirmar novo PIN
                        </label>
                        <input
                          id="recovery-step2-confirm-pin"
                          data-testid="recovery-confirm-pin-input"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={4}
                          autoComplete="off"
                          value={confirmNewPinInput}
                          onChange={(e) => {
                            setConfirmNewPinInput(sanitizePinInput(e.target.value));
                            if (recoveryError) setRecoveryError(null);
                          }}
                          placeholder="Repita"
                          className="w-full min-h-[46px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.3em] font-bold text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingRecoveryPin}
                      data-testid="recovery-save-pin-btn"
                      className="mt-1 w-full min-h-[46px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
                    >
                      {savingRecoveryPin ? 'Salvando...' : 'Salvar novo PIN'}
                    </button>

                    <div className="pt-1 flex items-center justify-center">
                      <button
                        type="button"
                        disabled={sendingCode || savingRecoveryPin}
                        data-testid="recovery-resend-code-btn"
                        onClick={() => void handleSendRecoveryCode()}
                        className="min-h-[38px] px-3 rounded-lg text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:underline cursor-pointer disabled:opacity-60"
                      >
                        {sendingCode ? 'Reenviando código...' : 'Reenviar código'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
});

interface AdminPinSecurityBarProps {
  onOpenConfigPin: () => void;
  onLock: () => void;
}

export const AdminPinSecurityBar = memo(function AdminPinSecurityBar({
  onOpenConfigPin,
  onLock,
}: AdminPinSecurityBarProps) {
  return (
    <div
      data-testid="admin-cardapio-security-bar"
      className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-sm"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-8 h-8 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 inline-flex items-center justify-center shrink-0">
          <PinLockIcon unlocked className="w-4 h-4" />
        </span>
        <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
          Acesso do dono desbloqueado
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          data-testid="admin-cardapio-config-pin-btn"
          onClick={onOpenConfigPin}
          className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] hover:border-[#38BDF8] text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <PinKeyIcon className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
          <span>Configurar PIN</span>
        </button>

        <button
          type="button"
          data-testid="admin-cardapio-lock-btn"
          onClick={onLock}
          className="min-h-[40px] px-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <PinLockIcon className="w-4 h-4 shrink-0" />
          <span>Bloquear</span>
        </button>
      </div>
    </div>
  );
});

interface AdminPinConfigModalProps {
  open: boolean;
  onClose: () => void;
  pinController: SharedPinController;
  onNotify: (message: string) => void;
}

export const AdminPinConfigModal = memo(function AdminPinConfigModal({
  open,
  onClose,
  pinController,
  onNotify,
}: AdminPinConfigModalProps) {
  const { checkPin, saveNewPin, resetPinToDefault } = pinController;

  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmNewPinInput, setConfirmNewPinInput] = useState('');
  const [configBusy, setConfigBusy] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [confirmRestoreDefault, setConfirmRestoreDefault] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmNewPinInput('');
    setConfigError(null);
    setConfirmRestoreDefault(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !configBusy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, configBusy, onClose]);

  const handleChangePinSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setConfigError(null);
      if (!checkPin(currentPinInput)) {
        setConfigError('O PIN atual informado está incorreto.');
        return;
      }
      if (!isValidPinFormat(newPinInput)) {
        setConfigError('O novo PIN precisa ter exatamente 4 números.');
        return;
      }
      if (newPinInput !== confirmNewPinInput) {
        setConfigError('A confirmação do novo PIN não confere.');
        return;
      }

      setConfigBusy(true);
      try {
        await saveNewPin(newPinInput);
        onClose();
        onNotify('PIN de segurança alterado para Cardápio e Histórico & Métricas.');
      } catch {
        setConfigError('Não foi possível salvar o novo PIN no Firestore agora.');
      } finally {
        setConfigBusy(false);
      }
    },
    [
      currentPinInput,
      newPinInput,
      confirmNewPinInput,
      checkPin,
      saveNewPin,
      onClose,
      onNotify,
    ]
  );

  const handleRestoreDefaultPin = useCallback(async () => {
    setConfigBusy(true);
    setConfigError(null);
    try {
      await resetPinToDefault();
      setConfirmRestoreDefault(false);
      onClose();
      onNotify(`PIN restaurado para o padrão (${DEFAULT_ADMIN_PIN}).`);
    } catch {
      setConfigError('Não foi possível restaurar o PIN padrão agora.');
    } finally {
      setConfigBusy(false);
    }
  }, [resetPinToDefault, onClose, onNotify]);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configurar PIN de segurança"
      data-testid="admin-pin-config-modal"
      className="fixed inset-0 z-[76] flex items-center justify-center p-4"
    >
      <div
        onClick={() => !configBusy && onClose()}
        aria-hidden="true"
        className="fixed inset-0 bg-slate-950/80"
      />
      <div className="sheet-panel-enter relative z-10 w-full max-w-md max-h-[90dvh] rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] shadow-2xl flex flex-col overflow-hidden duration-150 sm:duration-[110ms]">
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white">
              Configurar PIN
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Válido para Cardápio e Histórico & Métricas.
            </p>
          </div>
          <button
            type="button"
            disabled={configBusy}
            onClick={onClose}
            aria-label="Fechar"
            className="w-10 h-10 rounded-xl border border-slate-200 dark:border-white/12 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0 disabled:opacity-60"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 flex flex-col gap-5">
          {configError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
            >
              {configError}
            </div>
          )}

          {/* 1. Change PIN Form */}
          <form
            onSubmit={handleChangePinSubmit}
            className="flex flex-col gap-3"
            noValidate
          >
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Alterar PIN atual
            </h4>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="config-current-pin"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                PIN atual
              </label>
              <input
                id="config-current-pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={currentPinInput}
                onChange={(e) =>
                  setCurrentPinInput(sanitizePinInput(e.target.value))
                }
                placeholder="••••"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.45em] font-bold text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="config-new-pin"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Novo PIN (4 dígitos)
                </label>
                <input
                  id="config-new-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  value={newPinInput}
                  onChange={(e) =>
                    setNewPinInput(sanitizePinInput(e.target.value))
                  }
                  placeholder="••••"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.4em] font-bold text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="config-confirm-pin"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Confirmar novo PIN
                </label>
                <input
                  id="config-confirm-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  value={confirmNewPinInput}
                  onChange={(e) =>
                    setConfirmNewPinInput(sanitizePinInput(e.target.value))
                  }
                  placeholder="••••"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-center tracking-[0.4em] font-bold text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={configBusy}
              className="mt-1 min-h-[44px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
            >
              {configBusy ? 'Salvando...' : 'Salvar novo PIN'}
            </button>
          </form>

          {/* 2. Restore Default PIN (8787) */}
          <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex flex-col gap-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Restaurar PIN padrão
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Redefine o código de desbloqueio no Firestore para o padrão inicial{' '}
              <strong>{DEFAULT_ADMIN_PIN}</strong>.
            </p>

            {!confirmRestoreDefault ? (
              <button
                type="button"
                disabled={configBusy}
                onClick={() => setConfirmRestoreDefault(true)}
                className="min-h-[42px] px-4 rounded-xl border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
              >
                Restaurar para o padrão ({DEFAULT_ADMIN_PIN})
              </button>
            ) : (
              <div className="rounded-xl border border-amber-500/45 bg-amber-500/10 p-3 flex flex-col gap-2.5">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Confirmar restauração do PIN para {DEFAULT_ADMIN_PIN}?
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={configBusy}
                    onClick={() => setConfirmRestoreDefault(false)}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={configBusy}
                    onClick={() => void handleRestoreDefaultPin()}
                    className="min-h-[38px] px-3.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {configBusy ? 'Restaurando...' : 'Sim, restaurar'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
});
