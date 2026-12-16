// Checks the built site (run `npm run build` first): the legal pages, where they are linked, the
// contact address and the brand wording. Amplytx is a brand of Amplifire, Inc., not a company.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../dist/', import.meta.url);
const page = (path) => readFileSync(new URL(`${path.replace(/\/?$/, '/')}index.html`.replace(/^\/+/, ''), root), 'utf8');
const allHtml = () => readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => [f, readFileSync(new URL(f.replaceAll('\\', '/'), root), 'utf8')]);

test('/privacy/ and /terms/ name Amplifire, Inc. as the company behind the Amplytx brand', () => {
  for (const p of ['/privacy/', '/terms/']) {
    const html = page(p);
    assert.match(html, /Amplytx is a brand of Amplifire, Inc\./, `${p}: brand statement`);
    assert.match(html, /Amplytx is not a separate company/, `${p}: not a company`);
    assert.doesNotMatch(html, /noindex/, `${p}: must be indexable`);
    assert.doesNotMatch(html, /<mark\b[^>]*\bdata-missing\b/, `${p}: unfilled fact`);
  }
  assert.match(page('/terms/'), /laws of the State of Georgia/);
});

test('the legal pages are linked from the footer, pricing, the thank-you page and the install guide', () => {
  for (const p of ['/', '/pricing/', '/buy/thank-you/', '/docs/install/']) {
    const html = page(p);
    assert.ok(html.includes('href="/privacy/"'), `${p}: no link to /privacy/`);
    assert.ok(html.includes('href="/terms/"') || html.includes('href="/terms/#'), `${p}: no link to /terms/`);
  }
});

test('the only contact address is support@amplifiresolutions.com', () => {
  for (const [f, html] of allHtml()) {
    assert.doesNotMatch(html, /\bsales@amplytx\.com\b/, `${f}: sales@amplytx.com`);
    for (const addr of html.match(/mailto:[^"]+/g) ?? []) assert.equal(addr, 'mailto:support@amplifiresolutions.com', `${f}: ${addr}`);
  }
});

test('the copyright and schema.org organization are Amplifire, Inc.', () => {
  const html = page('/');
  assert.match(html, /&copy; \d{4} Amplifire, Inc\. Amplytx is a brand of Amplifire, Inc\./);
  assert.match(html, /"@type":"Organization","name":"Amplifire, Inc\."/);
  for (const [f, h] of allHtml()) assert.doesNotMatch(h, /Amplytx,? (Inc|LLC|Ltd)\b/, `${f}: Amplytx named as a company`);
});
