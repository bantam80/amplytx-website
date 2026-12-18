// The contact form (/contact/) and the partner application (/partners/#apply), rendered from one place
// so the page (at build time) and the Pages Functions (functions/api/contact.ts, partner.ts) produce
// the same markup. When a submission without JavaScript fails, the function answers with the built page
// and this form re-rendered in it: the visitor's values kept (HTML-escaped), each error next to its
// field, and autofocus on the first invalid field. Nothing the visitor typed ever goes into a URL.
// With JavaScript, src/lib/form-enhance.ts posts with fetch and shows the same errors in place.
import { site, legal, pricing } from '../config.ts';

export type Values = Record<string, string>;
export type Errors = Record<string, string>;

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// ---------------------------------------------------------------------------------------------
// Contact topics. "Book a demo" offers Calendly first; the form stays as the alternative. Old links
// (?topic=quote, ?topic=trial) land on "Sales question".
export const CONTACT_TOPICS = [
  { value: 'demo', label: 'Book a demo', submit: 'Send demo request' },
  { value: 'sales', label: 'Sales question', submit: 'Send question' },
  { value: 'support', label: 'Support (existing customer)', submit: 'Send to support' },
  { value: 'partner', label: 'Partner', submit: 'Send message' },
  { value: 'security', label: 'Security question', submit: 'Send question' },
  { value: 'other', label: 'Something else', submit: 'Send message' },
] as const;
const TOPIC_ALIASES: Record<string, string> = { quote: 'sales', trial: 'sales', pricing: 'sales' };
export function contactTopic(v: string | null | undefined): string {
  const t = String(v ?? '').toLowerCase();
  if (CONTACT_TOPICS.some((x) => x.value === t)) return t;
  return TOPIC_ALIASES[t] ?? (t ? 'other' : 'demo');
}
export const topicLabel = (v: string) => CONTACT_TOPICS.find((x) => x.value === v)?.label ?? 'Something else';

const invoiceOffered = Boolean(site.turnstileSiteKey);
// Shown under the topic menu for the topic chosen (CSS :has in the page; no script needed).
const TOPIC_HINTS: Record<string, string> = {
  demo: `<p><strong>The quickest way:</strong> pick a time for a 30-minute live demo on Microsoft Teams.</p>
      <p><a class="btn" href="${esc(site.demoBookingUrl)}" target="_blank" rel="noopener">Book a demo</a></p>
      <p class="note">Prefer to write first? Use the form below and we will set up a time with you.</p>`,
  sales: `<p>Prices for every agent count are on the <a href="/pricing/">pricing page</a>.${invoiceOffered
    ? ` For a quote by email, or to try it for ${pricing.trialDays} days with no obligation, use <a href="/buy/invoice/">Pay by invoice</a>.`
    : ''} For anything else, ask below.</p>`,
  support: `<p>Tell us your appliance's software version and what you see. You can also open a ticket in our <a href="${esc(site.supportPortalUrl)}">support portal</a>. Support hours: Monday to Friday, 8:00 AM to 5:00 PM Eastern Time, except U.S. public holidays.</p>`,
  partner: `<p>To resell or support ${esc(site.product)}, <a href="/partners/#apply">apply to the partner program</a>. For a quick question first, write below.</p>`,
  security: `<p>How the appliance handles your data is on our <a href="/security/">security page</a>. Ask us anything it does not answer.</p>`,
};

// ---------------------------------------------------------------------------------------------
// Field rendering
const errId = (name: string) => `${name}-error`;
function aria(name: string, e: Errors, first: string | undefined) {
  if (!e[name]) return ` aria-describedby="${errId(name)}"`;
  return ` aria-invalid="true" aria-describedby="${errId(name)}"${first === name ? ' autofocus' : ''}`;
}
const errP = (name: string, e: Errors) =>
  `<p class="field-error" id="${errId(name)}"${e[name] ? '' : ' hidden'}>${e[name] ? esc(e[name]) : ''}</p>`;

interface Field { name: string; label: string; attrs?: string; type?: string; textarea?: number; optional?: boolean; placeholder?: string }
function input(f: Field, v: Values, e: Errors, first: string | undefined) {
  const val = v[f.name] ?? '';
  const label = `<label for="${f.name}">${esc(f.label)}${f.optional ? ' <span class="opt">(optional)</span>' : ''}</label>`;
  const ph = f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : '';
  const control = f.textarea
    ? `<textarea id="${f.name}" name="${f.name}" rows="${f.textarea}"${f.attrs ? ' ' + f.attrs : ''}${ph}${aria(f.name, e, first)}>${esc(val)}</textarea>`
    : `<input id="${f.name}" name="${f.name}"${f.type ? ` type="${f.type}"` : ''}${f.attrs ? ' ' + f.attrs : ''}${ph}${val ? ` value="${esc(val)}"` : ''}${aria(f.name, e, first)} />`;
  return `${label}${control}${errP(f.name, e)}`;
}

function statusBox(e: Errors) {
  // aria-live: the enhancer writes the summary here after a failed submit. On a server-rendered
  // error page it already holds the summary, and autofocus takes the visitor to the first bad field.
  const msg = e._form ?? '';
  return `<div class="form-status" id="form-status" role="alert" aria-live="assertive" aria-atomic="true" tabindex="-1"${msg ? '' : ' hidden'}>${esc(msg)}</div>`;
}

const firstInvalid = (order: readonly string[], e: Errors) => order.find((n) => e[n]);

// ---------------------------------------------------------------------------------------------
// Contact form
export const CONTACT_FIELDS = ['topic', 'name', 'email', 'company', 'message'] as const;

export function contactForm(v: Values = {}, e: Errors = {}): string {
  const topic = contactTopic(v.topic);
  const first = firstInvalid(CONTACT_FIELDS, e);
  const submit = CONTACT_TOPICS.find((t) => t.value === topic)?.submit ?? 'Send message';
  const options = CONTACT_TOPICS.map((t) =>
    `<option value="${t.value}" data-submit="${esc(t.submit)}"${t.value === topic ? ' selected' : ''}>${esc(t.label)}</option>`).join('');
  const hints = Object.entries(TOPIC_HINTS).map(([k, h]) => `<div class="topic-hint" data-topic="${k}">${h}</div>`).join('');
  return `<!--form:contact-->
<form method="post" action="/api/contact" class="site-form contact-form" id="contact-form">
  ${statusBox(e)}
  <label for="topic">What is this about?</label>
  <select id="topic" name="topic">${options}</select>
  ${hints}
  ${input({ name: 'name', label: 'Name', attrs: 'required maxlength="120" autocomplete="name"' }, v, e, first)}
  ${input({ name: 'email', label: 'Work email', type: 'email', attrs: 'required maxlength="200" autocomplete="email"' }, v, e, first)}
  ${input({ name: 'company', label: 'Company', attrs: 'maxlength="200" autocomplete="organization"', optional: true }, v, e, first)}
  ${input({ name: 'message', label: 'How can we help?', textarea: 5, attrs: 'required maxlength="4000"' }, v, e, first)}
  <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
  <p class="note" style="margin-top:12px">We use what you send only to reply. See the <a href="/privacy/">privacy policy</a>.</p>
  <p><button class="btn" type="submit">${esc(submit)}</button></p>
</form>
<!--/form:contact-->`;
}

// ---------------------------------------------------------------------------------------------
// Partner application
export const PARTNER_FIELDS = ['first_name', 'last_name', 'company', 'job_title', 'email', 'phone', 'company_website', 'region',
  'fortivoice_experience', 'fortivoice_customers', 'message', 'consent'] as const;

export function partnerForm(v: Values = {}, e: Errors = {}): string {
  const first = firstInvalid(PARTNER_FIELDS, e);
  const f = (x: Field) => `<div>${input(x, v, e, first)}</div>`;
  return `<!--form:partner-->
<form method="post" action="/api/partner" class="site-form apply" id="partner-form">
  ${statusBox(e)}
  <div class="two">
    ${f({ name: 'first_name', label: 'First name', attrs: 'required maxlength="80" autocomplete="given-name"' })}
    ${f({ name: 'last_name', label: 'Last name', attrs: 'required maxlength="80" autocomplete="family-name"' })}
    ${f({ name: 'company', label: 'Company', attrs: 'required maxlength="200" autocomplete="organization"' })}
    ${f({ name: 'job_title', label: 'Job title', attrs: 'required maxlength="120" autocomplete="organization-title"' })}
    ${f({ name: 'email', label: 'Work email', type: 'email', attrs: 'required maxlength="200" autocomplete="email"' })}
    ${f({ name: 'phone', label: 'Phone', type: 'tel', attrs: 'required maxlength="40" autocomplete="tel" pattern="\\+?[0-9 \\(\\)\\.\\-]{7,25}"' })}
    ${f({ name: 'company_website', label: 'Company website', attrs: 'required maxlength="200" autocomplete="url"', placeholder: 'example.com' })}
    ${f({ name: 'region', label: 'State or region', attrs: 'required maxlength="120" autocomplete="address-level1"' })}
  </div>
  ${input({ name: 'fortivoice_experience', label: 'FortiVoice experience', textarea: 3, attrs: 'maxlength="2000"', optional: true,
    placeholder: 'For example: how long you have sold or supported FortiVoice, and the systems you work with.' }, v, e, first)}
  ${input({ name: 'fortivoice_customers', label: 'Approximate number of FortiVoice customers', attrs: 'maxlength="40" inputmode="numeric"', optional: true }, v, e, first)}
  ${input({ name: 'message', label: 'Message', textarea: 4, attrs: 'required maxlength="4000"',
    placeholder: 'What would you like to know, and how do you plan to offer it?' }, v, e, first)}
  <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
  <label class="check"><input type="checkbox" id="consent" name="consent" value="yes" required${v.consent === 'yes' ? ' checked' : ''}${aria('consent', e, first)} /> <span>I agree that ${esc(legal.entityName)} may use these details to review my application and contact me about the partner program, as described in the <a href="/privacy/">privacy policy</a>.</span></label>
  ${errP('consent', e)}
  <p><button class="btn" type="submit">Send application</button></p>
</form>
<!--/form:partner-->`;
}

// ---------------------------------------------------------------------------------------------
// Server side: how a function answers a submission.
export interface AssetsEnv { ASSETS?: { fetch: (r: Request) => Promise<Response> } }

// A script on the page asks for JSON; a plain form post gets HTML.
export const wantsJson = (request: Request) => (request.headers.get('accept') ?? '').includes('application/json');

const noStore = { 'cache-control': 'no-store' };

export const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...noStore } });

// After a good submission: JSON for the script, or a redirect to the page's thanks message (the
// fragment #sent shows it with CSS :target, so it needs no script either).
export function sent(request: Request, path: string): Response {
  if (wantsJson(request)) return json(200, { ok: true });
  return new Response(null, { status: 303, headers: { location: new URL(`${path}?sent=1#sent`, request.url).href, ...noStore } });
}

// After a bad or undelivered submission: JSON with the errors for the script, or the built page with
// the form re-rendered (values kept, errors shown). Falls back to a bare page if the assets are not
// reachable, and to plain text naming the email address if even that fails.
export async function failed(request: Request, env: AssetsEnv, o: {
  status: number; page: string; marker: 'contact' | 'partner'; values: Values; errors: Errors; render: (v: Values, e: Errors) => string; title: string;
}): Promise<Response> {
  if (wantsJson(request)) {
    const { _form, ...fields } = o.errors;
    return json(o.status, { ok: false, message: _form ?? '', errors: fields });
  }
  const form = o.render(o.values, o.errors);
  let html = '';
  try {
    const r = await env.ASSETS?.fetch(new Request(new URL(o.page, request.url).href));
    const page = r?.ok ? await r.text() : '';
    const re = new RegExp(`<!--form:${o.marker}-->[\\s\\S]*?<!--/form:${o.marker}-->`);
    if (re.test(page)) html = page.replace(re, () => form);
  } catch { /* fall through to the bare page */ }
  if (!html) {
    html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="robots" content="noindex" /><title>${esc(o.title)} | ${esc(site.product)}</title></head><body style="font-family:system-ui,sans-serif;max-width:720px;margin:24px auto;padding:0 16px"><p><a href="/">${esc(site.product)}</a></p><h1>${esc(o.title)}</h1>${form}<p>Or email <a href="mailto:${esc(site.contactEmail)}">${esc(site.contactEmail)}</a>.</p></body></html>`;
  }
  return new Response(html, { status: o.status, headers: { 'content-type': 'text/html; charset=utf-8', ...noStore } });
}

export const notSentMessage = () =>
  `We could not send your message. Please try again in a few minutes, or email ${site.contactEmail}. What you typed is still in the form.`;
