// The contact and partner forms keep what the visitor typed when a submission fails, with or without
// JavaScript, show errors next to the fields, and never put personal data in a URL
// (src/lib/forms.ts, src/lib/form-enhance.ts, functions/api/contact.ts and partner.ts).
// Run `npm run build` first: the no-script error pages are built from dist/.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as contact } from '../functions/api/contact.ts';
import { onRequestPost as partner } from '../functions/api/partner.ts';
import { contactForm, partnerForm, CONTACT_TOPICS } from '../src/lib/forms.ts';
import { site } from '../src/config.ts';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const record = (status = 200) => {
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return new Response('{}', { status }); };
  return calls;
};

const dist = (p) => readFileSync(new URL(`../dist${p}index.html`, import.meta.url), 'utf8');
// What env.ASSETS serves on Cloudflare Pages: the built pages.
const ASSETS = { fetch: async (req) => new Response(dist(new URL(req.url).pathname), { headers: { 'content-type': 'text/html' } }) };

const JSON_ACCEPT = { accept: 'application/json' };
const req = (path, fields, headers = {}) => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) body.set(k, v);
  return new Request(`https://amplytx.com${path}`, { method: 'POST', body, headers });
};
const contactFields = { topic: 'support', name: 'Pat Example', email: 'pat@example.com', company: 'Example Co', message: 'Hello' };
const partnerFields = {
  first_name: 'Pat', last_name: 'Example', company: 'Example Networks', job_title: 'Sales director',
  email: 'pat@example.com', phone: '+1 (555) 010-0100', company_website: 'example.com', region: 'Georgia',
  message: 'We sell FortiVoice.', consent: 'yes',
};
const XSS = '"><script>alert(1)</script>';

// --- with a script: JSON -------------------------------------------------------------------------

test('contact, with a script: a bad submission gets field errors as JSON and sends nothing', async () => {
  const calls = record();
  const r = await contact({ request: req('/api/contact', { ...contactFields, name: '', email: 'nope' }, JSON_ACCEPT), env: { ZEPTOMAIL_TOKEN: 'tok' } });
  assert.equal(r.status, 400);
  assert.match(r.headers.get('content-type'), /application\/json/);
  const d = await r.json();
  assert.equal(d.ok, false);
  assert.deepEqual(Object.keys(d.errors).sort(), ['email', 'name']);
  assert.match(d.message, /2 fields/);
  assert.equal(calls.length, 0);
});

test('contact, with a script: success and an undelivered message answer in JSON', async () => {
  record();
  let r = await contact({ request: req('/api/contact', contactFields, JSON_ACCEPT), env: { ZEPTOMAIL_TOKEN: 'tok' } });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true });
  record(500);
  r = await contact({ request: req('/api/contact', contactFields, JSON_ACCEPT), env: { ZEPTOMAIL_TOKEN: 'tok' } });
  assert.equal(r.status, 502);
  const d = await r.json();
  assert.equal(d.ok, false);
  assert.ok(d.message.includes(site.contactEmail));
  assert.deepEqual(d.errors, {});
  r = await contact({ request: req('/api/contact', { ...contactFields, website: 'spam' }, JSON_ACCEPT), env: {} });
  assert.deepEqual(await r.json(), { ok: true });
});

test('partner, with a script: field errors as JSON', async () => {
  const calls = record();
  const r = await partner({ request: req('/api/partner', { ...partnerFields, phone: 'call me', consent: undefined }, JSON_ACCEPT), env: { ZEPTOMAIL_TOKEN: 'tok' } });
  assert.equal(r.status, 400);
  const d = await r.json();
  assert.deepEqual(Object.keys(d.errors).sort(), ['consent', 'phone']);
  assert.equal(calls.length, 0);
});

// --- without a script: the page again, values kept ----------------------------------------------

test('contact, without a script: a bad submission returns the contact page with values kept and escaped', async () => {
  const calls = record();
  const r = await contact({ request: req('/api/contact', { ...contactFields, name: XSS, email: 'not-an-email', message: 'Line one\n<b>two</b>' }), env: { ZEPTOMAIL_TOKEN: 'tok', ASSETS } });
  assert.equal(r.status, 400);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const html = await r.text();
  assert.equal(calls.length, 0);
  assert.match(html, /<h1>Talk to us<\/h1>/, 'the whole built page, not a bare one');
  assert.ok(!html.includes('<script>alert(1)'), 'the value is escaped');
  assert.ok(html.includes('value="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"'));
  assert.ok(html.includes('value="not-an-email"'));
  assert.ok(html.includes('>Line one\n&lt;b&gt;two&lt;/b&gt;</textarea>'));
  assert.ok(html.includes('<option value="support" data-submit="Send to support" selected>'));
  assert.match(html, /id="email"[^>]*aria-invalid="true"[^>]*autofocus/, 'focus goes to the first invalid field');
  assert.equal((html.match(/autofocus/g) ?? []).length, 1);
  assert.match(html, /<p class="field-error" id="email-error">Enter a valid email address/);
  assert.match(html, /role="alert" aria-live="assertive"[^>]*>Please correct the field marked below\.<\/div>/);
  assert.match(html, /<button class="btn" type="submit">Send to support<\/button>/);
});

test('contact, without a script: an undelivered message keeps the values and names the email address', async () => {
  record(500);
  const r = await contact({ request: req('/api/contact', contactFields), env: { ZEPTOMAIL_TOKEN: 'tok', ASSETS } });
  assert.equal(r.status, 502);
  const html = await r.text();
  assert.ok(html.includes('value="Pat Example"'));
  assert.ok(html.includes('>Hello</textarea>'));
  assert.ok(html.includes(`or email ${site.contactEmail}. What you typed is still in the form.`));
  assert.ok(!/autofocus/.test(html), 'no field is invalid');
});

test('contact, without a script and without the assets binding: a bare page still keeps the values', async () => {
  record();
  const r = await contact({ request: req('/api/contact', { ...contactFields, message: '' }), env: {} });
  assert.equal(r.status, 400);
  const html = await r.text();
  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.ok(html.includes('value="Pat Example"'));
  assert.match(html, /id="message"[^>]*aria-invalid="true"[^>]*autofocus/);
});

test('partner, without a script: the partners page comes back with values, the checkbox and the errors', async () => {
  record();
  const r = await partner({ request: req('/api/partner', { ...partnerFields, phone: 'call me', fortivoice_experience: XSS }), env: { ZEPTOMAIL_TOKEN: 'tok', ASSETS } });
  assert.equal(r.status, 400);
  const html = await r.text();
  assert.match(html, /<h2>Become a partner<\/h2>/);
  assert.ok(html.includes('value="Example Networks"'));
  assert.ok(html.includes('value="call me"'));
  assert.ok(!html.includes('<script>alert(1)'));
  assert.match(html, /name="consent" value="yes" required checked/);
  assert.match(html, /id="phone"[^>]*aria-invalid="true"[^>]*autofocus/);
  assert.match(html, /<p class="field-error" id="phone-error">Enter a valid phone number/);
});

test('partner, without a script: no mail token keeps the application on the page', async () => {
  record();
  const r = await partner({ request: req('/api/partner', partnerFields), env: { ASSETS } });
  assert.equal(r.status, 503);
  const html = await r.text();
  assert.ok(html.includes('value="Georgia"'));
  assert.ok(html.includes('>We sell FortiVoice.</textarea>'));
});

test('redirects after a good submission carry no personal data', async () => {
  record();
  for (const [fn, path, fields, want] of [[contact, '/api/contact', contactFields, 'https://amplytx.com/contact/?sent=1#sent'], [partner, '/api/partner', partnerFields, 'https://amplytx.com/partners/?sent=1#sent']]) {
    const r = await fn({ request: req(path, fields), env: { ZEPTOMAIL_TOKEN: 'tok' } });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get('location'), want);
  }
});

// --- the built pages ------------------------------------------------------------------------------

test('the built pages carry exactly the form the functions render', () => {
  const region = (html, m) => html.match(new RegExp(`<!--form:${m}-->[\\s\\S]*?<!--/form:${m}-->`))?.[0];
  assert.equal(region(dist('/contact/'), 'contact'), contactForm());
  assert.equal(region(dist('/partners/'), 'partner'), partnerForm());
});

test('contact topics: Book a demo (Calendly), Sales question, Support (existing customer), Partner', () => {
  const html = dist('/contact/');
  for (const l of ['Book a demo', 'Sales question', 'Support (existing customer)', 'Partner']) {
    assert.ok(CONTACT_TOPICS.some((t) => t.label === l), l);
    assert.ok(html.includes(`>${l}</option>`), l);
  }
  assert.ok(html.includes(`<a class="btn" href="${site.demoBookingUrl}" target="_blank" rel="noopener">Book a demo</a>`));
  assert.ok(!html.includes(`>${site.demoBookingUrl}<`), 'the Calendly address is never shown as text');
  assert.ok(html.includes('href="/partners/#apply"'));
  assert.match(html, /<form method="post" action="\/api\/contact"/);
});

test('the partners page has no placeholder terms and states how partnering works', () => {
  const html = dist('/partners/');
  assert.doesNotMatch(html, /to be announced|\bTBA\b|to be confirmed|coming soon/i);
  for (const s of ['<h2>How it works</h2>', '<h2>Before you apply</h2>', 'href="/terms/#resellers"', 'Monday to Friday, 8:00 AM to 5:00 PM Eastern Time']) assert.ok(html.includes(s), s);
});

test('the script posts for JSON, keeps values, announces errors and focuses the first bad field', () => {
  const s = readFileSync('src/lib/form-enhance.ts', 'utf8');
  assert.match(s, /accept: 'application\/json'/);
  assert.match(s, /method: 'POST'/);
  assert.doesNotMatch(s, /form\.reset\(\)/, 'values are never cleared on failure');
  assert.match(s, /first \?\?= el/);
  assert.match(s, /\.focus\(\)/);
  for (const p of ['src/pages/contact.astro', 'src/pages/partners.astro']) assert.match(readFileSync(p, 'utf8'), /enhanceForm\(form, sent/, p);
});
