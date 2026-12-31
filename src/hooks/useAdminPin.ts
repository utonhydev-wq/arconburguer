import { useCallback, useEffect, useState } from 'react';
import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  DEFAULT_ADMIN_PIN,
  DEFAULT_ADMIN_PIN_HASH,
  generateSixDigitRecoveryCode,
  hashAdminPin,
  hashRecoveryCode,
  isValidPinFormat,
  OWNER_RECOVERY_EMAIL,
  RECOVERY_CODE_TTL_MS,
  verifyAdminPin,
  verifyRecoveryCode,
} from '../utils/metricsLogic';

const CONFIG_COLLECTION = 'configuracoes';
const PIN_DOC_ID = 'seguranca_pin';

interface PinSecurityDocState {
  pinHash: string;
  recoveryCodeHash: string | null;
  recoveryExpiresAtMs: number | null;
  initializedInFirestore: boolean;
}

export interface RequestRecoveryEmailResult {
  sent: boolean;
  configured: boolean;
  message: string;
}

export function useAdminPin(enabled: boolean) {
  const [pinState, setPinState] = useState<PinSecurityDocState>({
    pinHash: DEFAULT_ADMIN_PIN_HASH,
    recoveryCodeHash: null,
    recoveryExpiresAtMs: null,
    initializedInFirestore: false,
  });
  const [loadingPin, setLoadingPin] = useState<boolean>(enabled);

  useEffect(() => {
    if (!enabled) {
      setLoadingPin(false);
      return;
    }

    setLoadingPin(true);
    const ref = doc(db, CONFIG_COLLECTION, PIN_DOC_ID);

    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setPinState({
            pinHash: DEFAULT_ADMIN_PIN_HASH,
            recoveryCodeHash: null,
            recoveryExpiresAtMs: null,
            initializedInFirestore: false,
          });
          setLoadingPin(false);
          // Best-effort seed default hashed PIN ("8787") when authenticated
          void setDoc(
            ref,
            {
              pinHash: DEFAULT_ADMIN_PIN_HASH,
              atualizadoEm: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {
            // Silently tolerate if Firestore rules aren't published yet
          });
          return;
        }

        const data = snap.data() as Record<string, unknown>;
        const storedHash =
          typeof data.pinHash === 'string' && data.pinHash.trim().length >= 16
            ? data.pinHash.trim()
            : DEFAULT_ADMIN_PIN_HASH;
        const recoveryCodeHash =
          typeof data.recoveryCodeHash === 'string' && data.recoveryCodeHash.trim()
            ? data.recoveryCodeHash.trim()
            : null;
        const recoveryExpiresAtMs =
          typeof data.recoveryExpiresAtMs === 'number' &&
          Number.isFinite(data.recoveryExpiresAtMs)
            ? data.recoveryExpiresAtMs
            : null;

        setPinState({
          pinHash: storedHash,
          recoveryCodeHash,
          recoveryExpiresAtMs,
          initializedInFirestore: true,
        });
        setLoadingPin(false);
      },
      () => {
        // Fallback safely to default PIN hash ("8787") if collection rule is not yet published
        setPinState((prev) => ({
          ...prev,
          pinHash: prev.pinHash || DEFAULT_ADMIN_PIN_HASH,
        }));
        setLoadingPin(false);
      }
    );

    return unsubscribe;
  }, [enabled]);

  const checkPin = useCallback(
    (candidatePin: string): boolean => {
      return verifyAdminPin(candidatePin, pinState.pinHash);
    },
    [pinState.pinHash]
  );

  const saveNewPin = useCallback(async (newPin: string): Promise<void> => {
    if (!isValidPinFormat(newPin)) {
      throw new Error('O PIN precisa ter exatamente 4 números.');
    }
    const nextHash = hashAdminPin(newPin);
    await setDoc(
      doc(db, CONFIG_COLLECTION, PIN_DOC_ID),
      {
        pinHash: nextHash,
        recoveryCodeHash: null,
        recoveryExpiresAtMs: null,
        atualizadoEm: serverTimestamp(),
      },
      { merge: true }
    );
    setPinState((prev) => ({
      ...prev,
      pinHash: nextHash,
      recoveryCodeHash: null,
      recoveryExpiresAtMs: null,
      initializedInFirestore: true,
    }));
  }, []);

  const resetPinToDefault = useCallback(async (): Promise<void> => {
    await saveNewPin(DEFAULT_ADMIN_PIN);
  }, [saveNewPin]);

  const requestEmailRecoveryCode =
    useCallback(async (): Promise<RequestRecoveryEmailResult> => {
      const code = generateSixDigitRecoveryCode();
      const codeHash = hashRecoveryCode(code);
      const expiresAtMs = Date.now() + RECOVERY_CODE_TTL_MS;

      await setDoc(
        doc(db, CONFIG_COLLECTION, PIN_DOC_ID),
        {
          pinHash: pinState.pinHash || DEFAULT_ADMIN_PIN_HASH,
          recoveryCodeHash: codeHash,
          recoveryExpiresAtMs: expiresAtMs,
          atualizadoEm: serverTimestamp(),
        },
        { merge: true }
      );

      setPinState((prev) => ({
        ...prev,
        recoveryCodeHash: codeHash,
        recoveryExpiresAtMs: expiresAtMs,
      }));

      try {
        const res = await fetch('/api/recuperar-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: OWNER_RECOVERY_EMAIL,
            code,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          sent?: boolean;
          configured?: boolean;
          message?: string;
          error?: string;
        };
        if (data.sent) {
          return {
            sent: true,
            configured: true,
            message:
              data.message ||
              `Código temporário enviado para ${OWNER_RECOVERY_EMAIL}.`,
          };
        }
        return {
          sent: false,
          configured: Boolean(data.configured),
          message:
            data.error ||
            data.message ||
            'O envio automático de e-mail não está configurado no servidor. Confirme a senha da conta abaixo para redefinir o PIN imediatamente.',
        };
      } catch {
        return {
          sent: false,
          configured: false,
          message:
            'Não foi possível contatar o serviço de e-mail agora. Confirme a senha da conta abaixo para redefinir o PIN na hora.',
        };
      }
    }, [pinState.pinHash]);

  const verifyRecoveryCodeAndResetPin = useCallback(
    async (candidateCode: string, newPin: string): Promise<void> => {
      if (!isValidPinFormat(newPin)) {
        throw new Error('O novo PIN precisa ter exatamente 4 números.');
      }
      const check = verifyRecoveryCode(
        candidateCode,
        pinState.recoveryCodeHash,
        pinState.recoveryExpiresAtMs
      );
      if (!check.valid) {
        if (check.reason === 'expired') {
          throw new Error(
            'Código expirado ou inexistente. Solicite um novo código ou use a senha da conta.'
          );
        }
        if (check.reason === 'invalid_format') {
          throw new Error('Digite o código de 6 dígitos enviado por e-mail.');
        }
        throw new Error('Código incorreto. Confira o e-mail e tente novamente.');
      }
      await saveNewPin(newPin);
    },
    [pinState.recoveryCodeHash, pinState.recoveryExpiresAtMs, saveNewPin]
  );

  return {
    loadingPin,
    checkPin,
    saveNewPin,
    resetPinToDefault,
    requestEmailRecoveryCode,
    verifyRecoveryCodeAndResetPin,
    hasActiveRecoveryCode: Boolean(
      pinState.recoveryCodeHash &&
        pinState.recoveryExpiresAtMs &&
        Date.now() < pinState.recoveryExpiresAtMs
    ),
  };
}
