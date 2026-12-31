import {
  isValidRecoveryCodeFormat,
  OWNER_RECOVERY_EMAIL,
} from '../src/utils/metricsLogic.ts';

interface ApiRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

const EMAIL_REQUEST_TIMEOUT_MS = 15_000;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 3;

const recentDispatchTimestamps: number[] = [];

function checkRateLimit(nowMs: number = Date.now()): boolean {
  while (
    recentDispatchTimestamps.length > 0 &&
    nowMs - recentDispatchTimestamps[0] > RATE_LIMIT_WINDOW_MS
  ) {
    recentDispatchTimestamps.shift();
  }
  if (recentDispatchTimestamps.length >= RATE_LIMIT_MAX_ATTEMPTS) {
    return false;
  }
  recentDispatchTimestamps.push(nowMs);
  return true;
}

export function resetRecoveryRateLimitForTests(): void {
  recentDispatchTimestamps.length = 0;
}

export default async function handler(
  req: ApiRequest,
  res: ApiResponse
): Promise<void> {
  if (res.setHeader) {
    res.setHeader('Cache-Control', 'no-store');
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido. Use POST.' });
    return;
  }

  let parsedBody: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      parsedBody = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: 'Corpo da requisição inválido.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    parsedBody = req.body as Record<string, unknown>;
  }

  const email =
    typeof parsedBody.email === 'string'
      ? parsedBody.email.trim().toLowerCase()
      : '';
  const code =
    typeof parsedBody.code === 'string' ? parsedBody.code.trim() : '';

  // Lock dispatch strictly to the registered owner e-mail (never an open relay)
  if (email !== OWNER_RECOVERY_EMAIL.toLowerCase()) {
    res.status(403).json({
      error: `A recuperação de PIN é permitida apenas para ${OWNER_RECOVERY_EMAIL}.`,
    });
    return;
  }

  if (!isValidRecoveryCodeFormat(code)) {
    res.status(400).json({
      error: 'Código de recuperação inválido.',
    });
    return;
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (!resendApiKey) {
    res.status(200).json({
      sent: false,
      configured: false,
      message:
        'Envio automático de e-mail não configurado no servidor. Use a verificação pela senha da conta ou redefina a senha via Firebase.',
    });
    return;
  }

  if (!checkRateLimit()) {
    res.status(429).json({
      sent: false,
      configured: true,
      error: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.',
    });
    return;
  }

  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() || 'Arcon Burguer Admin <onboarding@resend.dev>';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), EMAIL_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [OWNER_RECOVERY_EMAIL],
        subject: 'Código de recuperação do PIN — Painel Admin Arcon Burguer',
        text: [
          'Olá!',
          '',
          `Seu código temporário para redefinir o PIN da aba Histórico & Métricas na Arcon Burguer é: ${code}`,
          '',
          'Este código expira em 15 minutos. Se você não solicitou esta recuperação, ignore este e-mail.',
        ].join('\n'),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      res.status(200).json({
        sent: false,
        configured: true,
        message:
          'Não foi possível enviar o e-mail automático agora. Você pode redefinir o PIN imediatamente confirmando a senha da conta.',
      });
      return;
    }

    res.status(200).json({
      sent: true,
      configured: true,
      message: `Código temporário enviado para ${OWNER_RECOVERY_EMAIL}.`,
    });
  } catch {
    res.status(200).json({
      sent: false,
      configured: true,
      message:
        'Tempo esgotado ao enviar o e-mail automático. Confirme a senha da conta para redefinir o PIN na hora.',
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
