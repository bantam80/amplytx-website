// Checks the built site (run `npm run build` first) for claims the owner has withdrawn or decided:
// - no compatibility page (2026-12-16) and no FortiVoice version statement anywhere: no "verified
//   with", "tested" or version number (owner, 2026-12-18, replacing the D1 line);
// - the trial is the 30-day no-obligation start through the /buy/invoice form (D3, 2026-12-18),
//   never "pay by invoice at checkout" and never the contact form;
// - Amplytx sees no sign-in details; staff use their own sign-in;
// - phone numbers are masked by default (privacy mode), which an administrator can turn off;
// - /privacy discloses Turnstile on /buy/invoice;
// - no placeholders ("coming soon", "to be confirmed", "to be announced") and no unsupported "No"
//   about FortiVoice;
// - Amplifire, Inc. is an authorized Fortinet partner (owner, 2026-12-16), but the site never says
//   Fortinet endorses Amplytx;
// - /security and /privacy carry the same "What leaves the appliance" table (W7, 2026-12-18): the
//   health report is listed with its fields, updates need Update now, and no page says "never your
//   calls" (the health report and Ask both leave the appliance).
// - "Who we are" (owner, 2026-12-18): names no owner of the company, does not limit Amplifire to
//   Georgia and the Southeast, and says customers are across the United States and Canada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { flows, FLOWS_NOTE, MASK as FLOWS_MASK } from '../src/data/flows.ts';

const root = new URL('../dist/', import.meta.url);
const allHtml = () => readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => [f, readFileSync(new URL(f.replaceAll('\\', '/'), root), 'utf8')]);
const decode = (s) => s.replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
const text = (html) => decode(html.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
const page = (path) => text(readFileSync(new URL(path, root), 'utf8'));

const MASK = 'Phone numbers are masked by default (privacy mode); an administrator can turn this off.';
const SIGN_IN = 'Your own sign-in (passwords, AD/LDAP, Microsoft, Google or OIDC)';

test('there is no compatibility page and nothing links to one', () => {
  assert.equal(existsSync(new URL('compatibility/index.html', root)), false);
  for (const [f, html] of allHtml()) assert.doesNotMatch(html, /href="\/compatibility/, f);
});

test('no page makes a FortiVoice version statement', () => {
  for (const [f, html] of allHtml()) {
    assert.doesNotMatch(html, /7\.4\.x|\d+\.\d+\.x\b/i, f);
    const t = text(html);
    assert.doesNotMatch(t, /\btested\b|image provided|supported versions?|compatible with FortiVoice|FortiVoice (v|version )?\d+\.\d/i, f);
    assert.doesNotMatch(t, /\bverified with\b|\bother versions\b|some live events/i, f);
    // No FortiVoice release number such as 7.4.2 anywhere on a page (the appliance's own version
    // numbers, like the download's v1.2.3, carry a "v" and are not FortiVoice versions).
    assert.doesNotMatch(t, /(?<![\w.])[67]\.\d\.\d+\b/, f);
  }
  for (const p of ['pricing/index.html', 'docs/install/index.html']) {
    const html = readFileSync(new URL(p, root), 'utf8');
    assert.doesNotMatch(html, /id="compat"|id="fortivoice-version"/, p);
  }
});

test('the trial is the pay-by-invoice form, not checkout or the contact form', () => {
  for (const [f, html] of allHtml()) {
    assert.doesNotMatch(html, /topic=trial|request a (free )?\d+-day trial/i, f);
    assert.doesNotMatch(text(html), /invoice at checkout|at checkout[^.]*invoice/i, f);
  }
  const html = readFileSync(new URL('pricing/index.html', root), 'utf8');
  assert.match(html, /<a class="btn[^"]*" href="\/buy\/invoice\/?">Pay by invoice<\/a>/);
  assert.match(text(html), /Try it for 30 days, no obligation/);
});

test('the invoice form and the seat-match callout are still there', () => {
  assert.ok(existsSync(new URL('buy/invoice/index.html', root)));
  assert.match(page('pricing/index.html'), /Your agent quantity must match your FortiVoice agent license count\./);
});

test('Amplytx claims no sign-in details and names every sign-in option', () => {
  for (const [f, html] of allHtml()) {
    assert.doesNotMatch(text(html), /sign-in details|Microsoft and Google sign-in/i, f);
  }
  assert.ok(page('pricing/index.html').includes(SIGN_IN));
});

test('masking is stated as a default an administrator can turn off', () => {
  for (const [f, html] of allHtml()) {
    // A screenshot caption may describe what the shot shows ("masked in this shot").
    for (const m of text(html).matchAll(/(phone|caller) numbers (are )?masked(?! by default| in this shot)/gi)) assert.fail(`${f}: "${m[0]}"`);
  }
  for (const p of ['privacy/index.html', 'security/index.html', 'pricing/index.html']) assert.ok(page(p).includes(MASK), p);
});

test('the privacy policy discloses Turnstile on the invoice form', () => {
  assert.match(page('privacy/index.html'), /\/buy\/invoice\) uses Cloudflare Turnstile to block spam/);
});

test('no placeholders and no unsupported "No" about FortiVoice', () => {
  for (const [f, html] of allHtml()) {
    assert.doesNotMatch(text(html), /coming soon|to be confirmed|to be announced|almost no wallboards|no wallboards or dashboards|adds what it lacks|reporting is the gap|fills the gap/i, f);
  }
});

test('the partner line names Amplifire as the partner and claims no endorsement', () => {
  const home = page('index.html');
  assert.match(home, /Amplytx is a brand of Amplifire, Inc\., an authorized Fortinet partner\./);
  assert.match(home, /trademarks of Fortinet, Inc\./);
  for (const [f, html] of allHtml()) assert.doesNotMatch(text(html), /endorsed by Fortinet|Fortinet[- ](endorsed|certified|approved)|Amplytx is an? (authorized )?Fortinet partner/i, f);
});

test('no page says "never your calls"', () => {
  for (const [f, html] of allHtml()) assert.doesNotMatch(text(html), /never (see |receives? |gets? )?your calls/i, f);
});

test('/security and /privacy show every flow of the table word for word', () => {
  assert.equal(FLOWS_MASK, MASK);
  const names = flows.map((r) => r.flow);
  for (const want of ['License check and health report', 'Software updates', 'Ask (optional AI questions)', 'Email', 'Backups', 'Sign-in']) assert.ok(names.includes(want), want);
  for (const p of ['security/index.html', 'privacy/index.html']) {
    const t = page(p);
    assert.match(t, /What leaves the appliance/, p);
    for (const r of flows) for (const cell of Object.values(r)) assert.ok(t.includes(cell), `${p}: missing "${cell.slice(0, 60)}"`);
    assert.ok(t.includes(FLOWS_NOTE), `${p}: note`);
  }
});

test('/security lists the health report and what it holds', () => {
  const t = page('security/index.html');
  const row = flows.find((r) => r.flow === 'License check and health report');
  for (const field of ['license ID', 'software version', 'status (up, degraded or down)', 'error counts', 'number of agents']) assert.ok(row.sent.includes(field), field);
  assert.match(row.sent, /No call records, recordings/);
  assert.ok(t.includes(row.sent), 'health report row');
  assert.match(t, /health report/i);
  assert.match(t, /Update now/);
  assert.match(t, /No Amplytx service is in the path\./);
});

test('/privacy describes the health report, updates and Ask in the words of the table', () => {
  const t = page('privacy/index.html');
  assert.ok(t.includes('license ID, software version, status (up, degraded or down), error counts and the number of agents the appliance sees on'), 'health report fields');
  assert.ok(t.includes('Release files are downloaded only when an administrator presses Update now'), 'updates');
  assert.ok(t.includes('the figures the appliance looks up for it (queue and agent names, counts and times)'), 'Ask');
  assert.doesNotMatch(t, /up or down and error counts|number of agents, up or down/, 'old health wording');
});

test('"Who we are" names no owner and covers the US and Canada', () => {
  for (const [f, html] of allHtml()) {
    assert.doesNotMatch(text(html), /Eric Day|owned by|Southeast/i, f);
  }
  const home = page('index.html');
  assert.match(home, /across the United States and Canada/);
  assert.match(home, /large enterprises, mid-size companies and small businesses/);
});

test('every demo booking button says "Book a demo", never "Book Now" (owner, 2026-12-20)', () => {
  for (const [f, html] of allHtml()) assert.doesNotMatch(text(html), /\bBook now\b/i, f);
});
