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

const RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_RESEND_FROM = 'Arcon Burguer <onboarding@resend.dev>';
const EMAIL_SUBJECT = 'Código para redefinir o PIN — Arcon Burguer';
const EMAIL_REQUEST_TIMEOUT_MS = 20_000;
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

function buildRecoveryEmailHtml(sixDigitCode: string): string {
  // sixDigitCode is strictly validated as /^\d{6}$/ before reaching this helper
  return `<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${EMAIL_SUBJECT}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#090E1A;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#F8FAFC;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background-color:#111827;border:1px solid #1F2937;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:24px 24px 16px;border-bottom:1px solid #1F2937;text-align:center;">
          <div style="font-size:20px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#F8FAFC;">
            ARCON <span style="color:#FF5A00;">BURGUER</span>
          </div>
          <div style="margin-top:4px;font-size:12px;color:#94A3B8;">
            Painel Administrativo — Redefinição de PIN
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px 24px;text-align:center;">
          <p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#E2E8F0;">
            Use o código abaixo para redefinir o PIN de acesso do dono no Painel Admin:
          </p>
          <div style="margin:20px auto;padding:18px 20px;background-color:#0B1220;border:2px solid #FF5A00;border-radius:12px;display:inline-block;">
            <span style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:36px;font-weight:800;letter-spacing:10px;color:#FF5A00;padding-left:10px;">
              ${sixDigitCode}
            </span>
          </div>
          <p style="margin:16px 0 0;font-size:14px;font-weight:600;color:#38BDF8;">
            Este código expira em 10 minutos.
          </p>
          <p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#94A3B8;">
            Se você não solicitou a redefinição do PIN, pode ignorar este e-mail com segurança.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function formatResendErrorMessage(status: number, rawDetail: string): string {
  const cleanDetail = rawDetail.replace(/\s+/g, ' ').trim().slice(0, 220);
  const lower = cleanDetail.toLowerCase();

  if (status === 401 || lower.includes('api key is invalid')) {
    return 'Chave RESEND_API_KEY inválida no servidor. Verifique a variável nas configurações da Vercel.';
  }
  if (
    status === 403 &&
    (lower.includes('testing emails') ||
      lower.includes('verify a domain') ||
      lower.includes('only send'))
  ) {
    return `O Resend recusou o envio: ${cleanDetail}`;
  }
  if (status === 429) {
    return 'Limite temporário de envios da API do Resend atingido. Aguarde alguns instantes e tente novamente.';
  }
  if (cleanDetail) {
    return `O serviço de e-mail Resend retornou erro (HTTP ${status}): ${cleanDetail}`;
  }
  return `Não foi possível enviar o e-mail pelo Resend (HTTP ${status}). Tente novamente em instantes.`;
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
      sent: false,
      error: `A recuperação de PIN é permitida apenas para ${OWNER_RECOVERY_EMAIL}.`,
    });
    return;
  }

  if (!isValidRecoveryCodeFormat(code)) {
    res.status(400).json({
      sent: false,
      error: 'Código de recuperação inválido.',
    });
    return;
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (!resendApiKey) {
    res.status(503).json({
      sent: false,
      configured: false,
      error:
        'Envio de e-mail não configurado no servidor: adicione a variável RESEND_API_KEY nas configurações da Vercel e tente novamente.',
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
    process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_RESEND_FROM;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), EMAIL_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [OWNER_RECOVERY_EMAIL],
        subject: EMAIL_SUBJECT,
        html: buildRecoveryEmailHtml(code),
        text: [
          'Arcon Burguer — Redefinição de PIN',
          '',
          `Seu código de 6 dígitos para redefinir o PIN é: ${code}`,
          '',
          'Este código expira em 10 minutos.',
          'Se você não solicitou esta alteração, ignore este e-mail.',
        ].join('\n'),
      }),
      signal: controller.signal,
    });

    const responseData = (await response.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      error?: string | { message?: string };
    };

    if (!response.ok) {
      const rawDetail =
        typeof responseData.message === 'string'
          ? responseData.message
          : typeof responseData.error === 'string'
          ? responseData.error
          : typeof responseData.error === 'object' &&
            responseData.error &&
            typeof responseData.error.message === 'string'
          ? responseData.error.message
          : '';

      res.status(response.status === 429 ? 429 : 502).json({
        sent: false,
        configured: true,
        error: formatResendErrorMessage(response.status, rawDetail),
      });
      return;
    }

    res.status(200).json({
      sent: true,
      configured: true,
      message: `Código de 6 dígitos enviado para ${OWNER_RECOVERY_EMAIL}. Ele expira em 10 minutos.`,
    });
  } catch (err) {
    const isAbort =
      err instanceof Error && err.name === 'AbortError';
    res.status(isAbort ? 504 : 502).json({
      sent: false,
      configured: true,
      error: isAbort
        ? 'Tempo esgotado (20s) ao aguardar resposta do serviço de e-mail Resend. Tente novamente.'
        : 'Não foi possível conectar à API do Resend agora. Verifique a conexão do servidor e tente novamente.',
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
