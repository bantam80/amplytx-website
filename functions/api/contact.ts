// Cloudflare Pages Function: POST /api/contact
// Validates the contact form and delivers it to a real inbox. Two channels, either or both:
//   ZEPTOMAIL_TOKEN   (Pages secret) the message is emailed to site.contactEmail
//                     (support@amplifiresolutions.com) through ZeptoMail, see src/lib/mailer.ts.
//   ZOHO_LEAD_WEBHOOK (Pages secret) a Zoho CRM/Flow webhook URL; the lead is POSTed to it as JSON.
// CONTACT_TO (Pages variable) overrides the recipient. The visitor sees "sent" only if at least one
// channel accepted the message; otherwise they are told to email us instead.
// The page's script posts with `Accept: application/json` and gets JSON back (src/lib/form-enhance.ts).
// A plain form post gets a 303 to /contact/?sent=1#sent, or, on a bad or undelivered submission, the
// contact page again with the form re-rendered: values kept, errors next to the fields (src/lib/forms.ts).
import { site } from '../../src/config.ts';
import { sendMail, field, EMAIL_RE, type MailEnv } from '../../src/lib/mailer.ts';
import { contactForm, contactTopic, topicLabel, sent, failed, notSentMessage, type Errors, type AssetsEnv } from '../../src/lib/forms.ts';

interface Env extends MailEnv, AssetsEnv { ZOHO_LEAD_WEBHOOK?: string; CONTACT_TO?: string }

export const CONTACT_EMAIL = site.contactEmail;
const PAGE = '/contact/';

async function sendWebhook(url: string, lead: Record<string, string>): Promise<boolean> {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...lead, source: 'amplytx.com' }) });
    return r.ok;
  } catch {
    return false;
  }
}

export function readContact(form: FormData) {
  const lead = {
    topic: contactTopic(field(form, 'topic', 20)), name: field(form, 'name', 120), email: field(form, 'email', 200),
    company: field(form, 'company', 200), message: field(form, 'message', 4000, true),
  };
  const errors: Errors = {};
  if (!lead.name) errors.name = 'Enter your name.';
  if (!lead.email) errors.email = 'Enter your email address.';
  else if (!EMAIL_RE.test(lead.email)) errors.email = 'Enter a valid email address, like name@company.com.';
  if (!lead.message) errors.message = 'Tell us how we can help.';
  const n = Object.keys(errors).length;
  if (n) errors._form = n === 1 ? 'Please correct the field marked below.' : `Please correct the ${n} fields marked below.`;
  return { lead, errors };
}

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const form = await request.formData();
  if (String(form.get('website') ?? '') !== '') return sent(request, PAGE); // honeypot
  const { lead, errors } = readContact(form);
  const fail = (status: number, e: Errors) =>
    failed(request, env, { status, page: PAGE, marker: 'contact', values: lead, errors: e, render: contactForm, title: 'Talk to us' });
  if (errors._form) return fail(400, errors);

  const to = env.CONTACT_TO && EMAIL_RE.test(env.CONTACT_TO) ? env.CONTACT_TO : CONTACT_EMAIL;
  const label = topicLabel(lead.topic);
  const channels: Promise<boolean>[] = [];
  if (env.ZEPTOMAIL_TOKEN) {
    channels.push(sendMail(env, {
      to, fromName: 'Amplytx website', replyTo: { address: lead.email, name: lead.name },
      subject: `amplytx.com contact: ${label} from ${lead.name}`,
      text: [`Topic: ${label}`, `Name: ${lead.name}`, `Email: ${lead.email}`, `Company: ${lead.company || '(not given)'}`,
        '', lead.message, '', '-- Sent from the contact form on amplytx.com. Reply to answer the visitor.'].join('\n'),
    }));
  }
  if (env.ZOHO_LEAD_WEBHOOK) channels.push(sendWebhook(env.ZOHO_LEAD_WEBHOOK, { ...lead, topic_label: label }));
  if (!channels.length) {
    console.error('contact: no delivery channel configured (set ZEPTOMAIL_TOKEN or ZOHO_LEAD_WEBHOOK)');
    return fail(503, { _form: notSentMessage() });
  }
  const results = await Promise.all(channels);
  if (!results.some(Boolean)) {
    console.error(`contact: delivery failed on every channel (${results.length})`);
    return fail(502, { _form: notSentMessage() });
  }
  if (!results.every(Boolean)) console.error('contact: one delivery channel failed; the message went through another');
  return sent(request, PAGE);
};
