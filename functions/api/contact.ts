// Cloudflare Pages Function: POST /api/contact
// Validates the contact form and delivers it to a real inbox. Two channels, either or both:
//   ZEPTOMAIL_TOKEN   (Pages secret) the message is emailed to site.contactEmail
//                     (support@amplifiresolutions.com) through ZeptoMail, see src/lib/mailer.ts.
//   ZOHO_LEAD_WEBHOOK (Pages secret) a Zoho CRM/Flow webhook URL; the lead is POSTed to it as JSON.
// CONTACT_TO (Pages variable) overrides the recipient. The visitor sees "sent" only if at least one
// channel accepted the message; otherwise they are told to email us instead.
import { site } from '../../src/config.ts';
import { sendMail, field, notSent, EMAIL_RE, type MailEnv } from '../../src/lib/mailer.ts';

interface Env extends MailEnv { ZOHO_LEAD_WEBHOOK?: string; CONTACT_TO?: string }

export const CONTACT_EMAIL = site.contactEmail;

async function sendWebhook(url: string, lead: Record<string, string>): Promise<boolean> {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...lead, source: 'amplytx.com' }) });
    return r.ok;
  } catch {
    return false;
  }
}

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const form = await request.formData();
  if (String(form.get('website') ?? '') !== '') return Response.redirect(new URL('/contact?sent=1', request.url).href, 303); // honeypot
  const lead = { topic: field(form, 'topic', 20), name: field(form, 'name', 120), email: field(form, 'email', 200), company: field(form, 'company', 200), message: field(form, 'message', 4000, true) };
  if (!lead.name || !EMAIL_RE.test(lead.email) || !lead.message) {
    return new Response('Please go back and fill in name, a valid email and a message.', { status: 400 });
  }
  const to = env.CONTACT_TO && EMAIL_RE.test(env.CONTACT_TO) ? env.CONTACT_TO : CONTACT_EMAIL;
  const channels: Promise<boolean>[] = [];
  if (env.ZEPTOMAIL_TOKEN) {
    channels.push(sendMail(env, {
      to, fromName: 'Amplytx website', replyTo: { address: lead.email, name: lead.name },
      subject: `amplytx.com contact: ${lead.topic || 'inquiry'} from ${lead.name}`,
      text: [`Topic: ${lead.topic || '(none)'}`, `Name: ${lead.name}`, `Email: ${lead.email}`, `Company: ${lead.company || '(not given)'}`,
        '', lead.message, '', '-- Sent from the contact form on amplytx.com. Reply to answer the visitor.'].join('\n'),
    }));
  }
  if (env.ZOHO_LEAD_WEBHOOK) channels.push(sendWebhook(env.ZOHO_LEAD_WEBHOOK, lead));
  if (!channels.length) {
    console.error('contact: no delivery channel configured (set ZEPTOMAIL_TOKEN or ZOHO_LEAD_WEBHOOK)');
    return notSent(503, CONTACT_EMAIL);
  }
  const results = await Promise.all(channels);
  if (!results.some(Boolean)) {
    console.error(`contact: delivery failed on every channel (${results.length})`);
    return notSent(502, CONTACT_EMAIL);
  }
  if (!results.every(Boolean)) console.error('contact: one delivery channel failed; the message went through another');
  return Response.redirect(new URL('/contact?sent=1', request.url).href, 303);
};
