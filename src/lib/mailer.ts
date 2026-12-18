// Shared delivery for the website's forms (Cloudflare Pages Functions in functions/api/).
// Mail goes through ZeptoMail (Zoho) from noreply@amplytx.com, the sender the licensing service
// already uses and the one ZeptoMail has verified (no-reply@mail.amplytx.com is refused), with the
// visitor as Reply-To and tracking off. MAIL_FROM (Pages variable) overrides the sender; an invalid
// value falls back to the default. The token is the Pages secret ZEPTOMAIL_TOKEN (a Send Mail token
// of the Mail Agent that sends as amplytx.com); ZEPTOMAIL_URL overrides the API host for a Mail
// Agent in another region. Secrets are never logged or returned.

export interface MailEnv { ZEPTOMAIL_TOKEN?: string; ZEPTOMAIL_URL?: string; MAIL_FROM?: string }

export const FROM_ADDRESS = 'noreply@amplytx.com';
export const EMAIL_RE = /^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]+$/;
export const fromAddress = (env: MailEnv) => (env.MAIL_FROM && EMAIL_RE.test(env.MAIL_FROM.trim()) ? env.MAIL_FROM.trim() : FROM_ADDRESS);

export interface Mail { to: string; replyTo: { address: string; name: string }; subject: string; text: string; fromName: string }

// Sends one plain-text email. Returns true only if ZeptoMail accepted it.
export async function sendMail(env: MailEnv, m: Mail): Promise<boolean> {
  // Pasted secrets often carry a trailing newline or space, which makes the header invalid (as in
  // functions/_shared/mail.ts, e167b63).
  const raw = env.ZEPTOMAIL_TOKEN?.trim();
  if (!raw) return false;
  const key = `Zoho-enczapikey ${raw.replace(/^zoho-enczapikey\s+/i, '')}`;
  const base = (env.ZEPTOMAIL_URL || 'https://api.zeptomail.com').replace(/\/+$/, '');
  if (!base.startsWith('https://')) return false;
  try {
    const r = await fetch(`${base}/v1.1/email`, {
      method: 'POST',
      headers: { authorization: key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        from: { address: fromAddress(env), name: m.fromName },
        to: [{ email_address: { address: m.to } }],
        reply_to: [{ address: m.replyTo.address, name: m.replyTo.name }],
        subject: m.subject.replace(/[\r\n]+/g, ' ').slice(0, 200),
        textbody: m.text,
        track_clicks: false,
        track_opens: false,
      }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

// Reads a form field as one trimmed line (or, for multi-line fields, with line breaks kept), capped.
export function field(form: FormData, name: string, max: number, multiline = false): string {
  return String(form.get(name) ?? '').replace(/\r\n?/g, '\n').replace(multiline ? /\n{3,}/g : /\n+/g, multiline ? '\n\n' : ' ').trim().slice(0, max);
}

// Plain-text answer for a form that could not be delivered: never claim it was sent.
export function notSent(status: number, email: string): Response {
  return new Response(`We could not send your message. Please email ${email} instead.`, {
    status, headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}
