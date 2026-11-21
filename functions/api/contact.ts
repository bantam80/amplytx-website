// Cloudflare Pages Function: POST /api/contact
// Validates the form and forwards it as JSON to ZOHO_LEAD_WEBHOOK (a Zoho CRM/Flow webhook URL,
// set as a Pages secret). Without the secret it accepts the message and logs nothing sensitive.
interface Env { ZOHO_LEAD_WEBHOOK?: string }

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const form = await request.formData();
  if (String(form.get('website') ?? '') !== '') return Response.redirect(new URL('/contact?sent=1', request.url), 303); // honeypot
  const clip = (k: string, n: number) => String(form.get(k) ?? '').trim().slice(0, n);
  const topic = clip('topic', 20);
  const lead = { topic, name: clip('name', 120), email: clip('email', 200), company: clip('company', 200), message: clip('message', 4000) };
  if (!lead.name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lead.email) || !lead.message) {
    return new Response('Please go back and fill in name, a valid email and a message.', { status: 400 });
  }
  if (env.ZOHO_LEAD_WEBHOOK) {
    const r = await fetch(env.ZOHO_LEAD_WEBHOOK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...lead, source: 'amplytx.com' }) });
    if (!r.ok) return new Response('We could not send your message. Please email sales@amplytx.com.', { status: 502 });
  }
  return Response.redirect(new URL('/contact?sent=1', request.url), 303);
};
