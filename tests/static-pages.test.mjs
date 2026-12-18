// The site is built as static HTML, so Astro.url.searchParams is empty at build time: a page that
// shows something for ?sent=1 (or any query) must read it in the browser instead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const pages = readdirSync('src/pages', { recursive: true }).map(String).filter((f) => f.endsWith('.astro'));

test('no page reads the query string at build time', () => {
  for (const f of pages) assert.ok(!readFileSync(join('src/pages', f), 'utf8').includes('Astro.url.searchParams'), f);
});

test('the contact page shows its thanks message for ?sent=1 in the browser', () => {
  const s = readFileSync('src/pages/contact.astro', 'utf8');
  assert.match(s, /class="card sent-msg" role="status" id="sent" tabindex="-1">Thanks\. We have your message/);
  assert.match(s, /q\.get\('sent'\) === '1'/);
});

test('the partners page shows its thanks message for ?sent=1 in the browser', () => {
  const s = readFileSync('src/pages/partners.astro', 'utf8');
  assert.match(s, /class="card sent-msg" role="status" id="sent" tabindex="-1">Thanks\. We have your application/);
  assert.match(s, /get\('sent'\) === '1'/);
});

test('the thanks message also shows without a script: the redirect ends in #sent and CSS :target shows it', () => {
  const css = readFileSync('src/styles/forms.css', 'utf8');
  assert.match(css, /\.sent-msg \{ display: none; \}/);
  assert.match(css, /\.sent-msg:target, \.sent-msg\.show \{ display: block; \}/);
});

// ---------- W3: pricing to pay-by-invoice ----------

const pricingSrc = readFileSync('src/pages/pricing.astro', 'utf8').replace(/\r\n/g, '\n');
const invoiceSrc = readFileSync('src/pages/buy/invoice.astro', 'utf8').replace(/\r\n/g, '\n');
const buyCard = pricingSrc.slice(pricingSrc.indexOf('id="buy"'), pricingSrc.indexOf('<h3>Everything included</h3>'));
const before = (s, a, b) => {
  const i = s.indexOf(a);
  const j = s.indexOf(b);
  assert.ok(i >= 0, `missing ${a}`);
  assert.ok(j >= 0, `missing ${b}`);
  assert.ok(i < j, `${a} should come before ${b}`);
};

test('pricing: the yearly total sits directly under the agent input', () => {
  before(buyCard, 'id="agents"', 'id="est-total"');
  before(buyCard, 'id="est-total"', 'id="agents-match"');
  before(buyCard, 'id="est-total"', 'id="seat-checks"');
});

test('pricing: actions are Buy now, Pay by invoice, Book a demo, right after the seat checks', () => {
  const actions = buyCard.slice(buyCard.indexOf('<div class="actions">'));
  before(actions, '>Buy now</a>', '>Pay by invoice</a>');
  before(actions, '>Pay by invoice</a>', '>Book a demo</a>');
  assert.match(actions, /href=\{site\.demoBookingUrl\}[^>]*>Book a demo<\/a>/);
  // No version line (owner, 2026-12-18): the seat-check details lead straight into the actions.
  assert.doesNotMatch(buyCard, /site\.compatibility|id="compat"|verified with/i);
  assert.match(buyCard, /<\/details>\s*<div class="actions">/);
});

test('pricing: invalid input blanks the figures and disables both actions', () => {
  const script = pricingSrc.slice(pricingSrc.indexOf('<script>'));
  const invalid = script.slice(script.indexOf('if (agents === null) {'), script.indexOf('const q = yearlyQuote'));
  for (const id of ['est-total', 'est-platform', 'est-seats']) assert.match(invalid, new RegExp(`\\$\\('${id}'\\)\\.textContent = BLANK`), id);
  assert.match(invalid, /setAction\(buy, null\)/);
  assert.match(invalid, /setAction\(invoice, null\)/);
  assert.match(invalid, /return;/);
  // A disabled action has no href at all.
  assert.match(script, /a\.removeAttribute\('href'\)/);
});

test('pricing: Pay by invoice carries the count to /buy/invoice/?agents=N', () => {
  assert.match(pricingSrc, /const invoiceStartHref = invoiceForm \? `\$\{invoiceHref\}\?agents=\$\{startAgents\}`/);
  assert.match(pricingSrc, /\$\{base\}\?agents=\$\{agents\}/);
});

test('pricing: one-line seat callout, details for the 14-day notice, renewal kept apart', () => {
  assert.match(buyCard, /<p class="callout" id="agents-match"><strong>Your agent quantity must match your FortiVoice agent license count\.<\/strong><\/p>/);
  assert.match(buyCard, /<details class="seat-checks" id="seat-checks">\s*<summary>How seat checks work<\/summary>/);
  const details = buyCard.slice(buyCard.indexOf('<details'), buyCard.indexOf('</details>'));
  assert.match(details, /14 days after the notice/);
  assert.match(details, /Wallboards and reports pause/);
  assert.doesNotMatch(details, /grace/i);
  assert.match(pricingSrc, /<li>There is no grace period at renewal\.<\/li>/);
});

test('pricing: D7 billing portal bullet', () => {
  assert.match(pricingSrc, /<a href=\{site\.zohoCustomerPortalUrl\}>Billing portal \(invoices and payments\)<\/a>/);
  assert.doesNotMatch(pricingSrc, /customer billing portal/);
});

test('invoice: ?agents sets the count through parseAgents and nothing else is read from the link', () => {
  const script = invoiceSrc.slice(invoiceSrc.indexOf('<script>\n'));
  assert.match(script, /const fromLink = parseAgents\(q\.get\('agents'\)\);/);
  assert.match(script, /if \(agentsEl && fromLink !== null\) agentsEl\.value = String\(fromLink\);/);
  // The count is set before the first update(), so the estimate is recalculated from it.
  before(script, 'agentsEl.value = String(fromLink)', 'update();\n  </script>');
  const params = [...script.matchAll(/q\.get\('([^']+)'\)/g)].map((m) => m[1]).sort();
  assert.deepEqual(params, ['agents', 'sent']);
});

test('buy pages: internal links end in a slash', () => {
  for (const f of ['invoice.astro', 'invoice-confirm.astro', 'thank-you.astro']) {
    const s = readFileSync(join('src/pages/buy', f), 'utf8');
    for (const m of s.matchAll(/(?:href="|path: ')(\/[^"'?#]*)/g)) assert.ok(m[1].endsWith('/'), `${f}: ${m[1]}`);
  }
});
