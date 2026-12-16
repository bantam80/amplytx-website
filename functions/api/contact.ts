// Cloudflare Pages Function: POST /api/contact
// Validates the contact form and delivers it to a real inbox. Two channels, either or both:
//   ZEPTOMAIL_TOKEN   (Pages secret) a ZeptoMail Send Mail token of the Mail Agent that sends as
//                     amplytx.com. The message is emailed from MAIL_FROM to CONTACT_TO, with the
//                     visitor as Reply-To. ZEPTOMAIL_URL overrides the API host for another region.
// MAIL_FROM (Pages variable) overrides the sender, noreply@amplytx.com by default: the address the
// licensing service already sends from, verified in ZeptoMail. (no-reply@mail.amplytx.com is refused.)
//   ZOHO_LEAD_WEBHOOK (Pages secret) a Zoho CRM/Flow webhook URL; the lead is POSTed to it as JSON.
// CONTACT_TO (Pages variable) overrides the recipient, support@amplifiresolutions.com by default
// (src/config.ts site.contactEmail). The visitor sees "sent" only if at least one channel accepted the
// message; with no channel set, or every channel failing, they are told to email us instead.
// Secrets are never logged or put in a response.
interface Env { ZEPTOMAIL_TOKEN?: string; ZEPTOMAIL_URL?: string; ZOHO_LEAD_WEBHOOK?: string; CONTACT_TO?: string; MAIL_FROM?: string }

export const CONTACT_EMAIL = 'support@amplifiresolutions.com';
export const DEFAULT_FROM = 'noreply@amplytx.com';
const EMAIL_RE = /^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]+$/;
const sender = (env: Env) => ({ address: env.MAIL_FROM && EMAIL_RE.test(env.MAIL_FROM.trim()) ? env.MAIL_FROM.trim() : DEFAULT_FROM, name: 'Amplytx website' });

const fallback = (status: number) =>
  new Response(`We could not send your message. Please email ${CONTACT_EMAIL} instead.`, {
    status, headers: { 'content-type': 'text/plain; charset=utf-8' },
  });

async function sendEmail(env: Env, to: string, lead: Record<string, string>): Promise<boolean> {
  const key = env.ZEPTOMAIL_TOKEN!.startsWith('Zoho-enczapikey ') ? env.ZEPTOMAIL_TOKEN! : `Zoho-enczapikey ${env.ZEPTOMAIL_TOKEN}`;
  const base = (env.ZEPTOMAIL_URL || 'https://api.zeptomail.com').replace(/\/+$/, '');
  if (!base.startsWith('https://')) return false;
  const text = [
    `Topic: ${lead.topic || '(none)'}`, `Name: ${lead.name}`, `Email: ${lead.email}`, `Company: ${lead.company || '(not given)'}`,
    '', lead.message, '', '-- Sent from the contact form on amplytx.com. Reply to answer the visitor.',
  ].join('\n');
  const r = await fetch(`${base}/v1.1/email`, {
    method: 'POST',
    headers: { authorization: key, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      from: sender(env),
      to: [{ email_address: { address: to } }],
      reply_to: [{ address: lead.email, name: lead.name }],
      subject: `amplytx.com contact: ${lead.topic || 'inquiry'} from ${lead.name}`.slice(0, 200),
      textbody: text,
      track_clicks: false,
      track_opens: false,
    }),
  });
  return r.ok;
}

async function sendWebhook(env: Env, lead: Record<string, string>): Promise<boolean> {
  const r = await fetch(env.ZOHO_LEAD_WEBHOOK!, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...lead, source: 'amplytx.com' }) });
  return r.ok;
}

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const form = await request.formData();
  if (String(form.get('website') ?? '') !== '') return Response.redirect(new URL('/contact?sent=1', request.url).href, 303); // honeypot
  const clip = (k: string, n: number) => String(form.get(k) ?? '').replace(/[\r\n]+/g, k === 'message' ? '\n' : ' ').trim().slice(0, n);
  const lead = { topic: clip('topic', 20), name: clip('name', 120), email: clip('email', 200), company: clip('company', 200), message: clip('message', 4000) };
  if (!lead.name || !EMAIL_RE.test(lead.email) || !lead.message) {
    return new Response('Please go back and fill in name, a valid email and a message.', { status: 400 });
  }
  const to = env.CONTACT_TO && EMAIL_RE.test(env.CONTACT_TO) ? env.CONTACT_TO : CONTACT_EMAIL;
  const channels: Promise<boolean>[] = [];
  if (env.ZEPTOMAIL_TOKEN) channels.push(sendEmail(env, to, lead).catch(() => false));
  if (env.ZOHO_LEAD_WEBHOOK) channels.push(sendWebhook(env, lead).catch(() => false));
  if (!channels.length) {
    console.error('contact: no delivery channel configured (set ZEPTOMAIL_TOKEN or ZOHO_LEAD_WEBHOOK)');
    return fallback(503);
  }
  const results = await Promise.all(channels);
  if (!results.some(Boolean)) {
    console.error(`contact: delivery failed on every channel (${results.length})`);
    return fallback(502);
  }
  if (!results.every(Boolean)) console.error('contact: one delivery channel failed; the message went through another');
  return Response.redirect(new URL('/contact?sent=1', request.url).href, 303);
};
