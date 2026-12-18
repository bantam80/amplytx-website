// ZeptoMail sending and Turnstile checks shared by the pay-by-invoice functions.
// Secrets are never logged or put in a response.

export interface MailEnv {
  ZEPTOMAIL_TOKEN?: string;
  ZEPTOMAIL_URL?: string;
  MAIL_FROM?: string;
  // Optional token of a separate ZeptoMail Mail Agent for customer confirmation emails (R3: keep
  // their delivery apart from registration codes). Falls back to ZEPTOMAIL_TOKEN.
  CONFIRM_ZEPTOMAIL_TOKEN?: string;
}

export const DEFAULT_FROM = 'noreply@amplytx.com';
const ADDR_RE = /^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]+$/;

/** True for an https URL, or http only to this machine (local tests with a stand-in server). */
export function allowedBase(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:') return true;
    return u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
  } catch { return false; }
}

export type Mail = { to: string; subject: string; text: string; replyTo?: { address: string; name: string }; fromName?: string };

/** Sends one plain-text email. Returns true only when ZeptoMail accepted it. */
export async function sendMail(env: MailEnv, mail: Mail, which: 'staff' | 'customer' = 'staff'): Promise<boolean> {
  // Pasted secrets often carry a trailing newline or space, which makes the header invalid.
  const raw = (which === 'customer' && env.CONFIRM_ZEPTOMAIL_TOKEN ? env.CONFIRM_ZEPTOMAIL_TOKEN : env.ZEPTOMAIL_TOKEN)?.trim();
  if (!raw) { console.error(`mail: no ZeptoMail token (${which})`); return false; }
  const key = /^zoho-enczapikey\s+/i.test(raw) ? `Zoho-enczapikey ${raw.replace(/^zoho-enczapikey\s+/i, '')}` : `Zoho-enczapikey ${raw}`;
  const base = (env.ZEPTOMAIL_URL || 'https://api.zeptomail.com').replace(/\/+$/, '');
  if (!allowedBase(base)) { console.error('mail: ZEPTOMAIL_URL is not allowed'); return false; }
  const from = env.MAIL_FROM && ADDR_RE.test(env.MAIL_FROM.trim()) ? env.MAIL_FROM.trim() : DEFAULT_FROM;
  try {
    const r = await fetch(`${base}/v1.1/email`, {
      method: 'POST',
      headers: { authorization: key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        from: { address: from, name: mail.fromName ?? 'Amplytx website' },
        to: [{ email_address: { address: mail.to } }],
        ...(mail.replyTo ? { reply_to: [mail.replyTo] } : {}),
        subject: mail.subject.replace(/[\r\n]+/g, ' ').slice(0, 200),
        textbody: mail.text,
        track_clicks: false,
        track_opens: false,
      }),
    });
    if (!r.ok) console.error(`mail: ZeptoMail refused (${which}): ${r.status} ${await errorCodes(r)}`);
    return r.ok;
  } catch (e) {
    console.error(`mail: ZeptoMail request failed (${which}): ${(e as Error).name}: ${(e as Error).message}`.slice(0, 300));
    return false;
  }
}

/** ZeptoMail's error codes and messages only (they name the problem, never the key). */
async function errorCodes(r: Response): Promise<string> {
  try {
    const j = (await r.json()) as { error?: { code?: string; message?: string; details?: { code?: string; message?: string; target?: string }[] } };
    const e = j.error;
    if (!e) return '';
    const d = (e.details ?? []).map((x) => [x.code, x.target, x.message].filter(Boolean).join(' ')).join('; ');
    return `${e.code ?? ''} ${e.message ?? ''}${d ? ` (${d})` : ''}`.slice(0, 300);
  } catch { return ''; }
}

export interface TurnstileEnv { TURNSTILE_SECRET?: string; TURNSTILE_HOSTNAMES?: string }

// Cloudflare's published always-pass test secret; its answers name hostname example.com.
const TEST_SECRET = '1x0000000000000000000000000000000AA';

/**
 * Server-side Turnstile check: the token must be valid, for action `action`, and issued on one of
 * our hostnames (TURNSTILE_HOSTNAMES, comma-separated, or the request's own host).
 */
export async function verifyTurnstile(env: TurnstileEnv, token: string, ip: string | null, action: string, requestHost: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET || !token || token.length > 2048) return false;
  const body = new FormData();
  body.set('secret', env.TURNSTILE_SECRET);
  body.set('response', token);
  if (ip) body.set('remoteip', ip);
  body.set('idempotency_key', crypto.randomUUID());
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    if (!r.ok) return false;
    const j = (await r.json()) as { success?: boolean; hostname?: string; action?: string };
    if (!j.success) return false;
    const testing = env.TURNSTILE_SECRET === TEST_SECRET && (requestHost === 'localhost' || requestHost === '127.0.0.1');
    if (testing) return true;
    const hosts = (env.TURNSTILE_HOSTNAMES || requestHost).split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
    return !!j.hostname && hosts.includes(j.hostname.toLowerCase()) && j.action === action;
  } catch {
    return false;
  }
}
