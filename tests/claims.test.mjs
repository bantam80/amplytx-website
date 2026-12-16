// Checks the built site (run `npm run build` first) for claims the owner has withdrawn for now
// (2026-12-16): no compatibility page, no "tested" or supported-version claims, trials start from
// Buy now (pay by invoice), not from the contact form. Amplifire, Inc. is an authorized Fortinet
// partner (owner, 2026-12-16), but the site never says Fortinet endorses Amplytx.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../dist/', import.meta.url);
const allHtml = () => readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => [f, readFileSync(new URL(f.replaceAll('\\', '/'), root), 'utf8')]);
const text = (html) => html.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');

test('there is no compatibility page and nothing links to one', () => {
  assert.equal(existsSync(new URL('compatibility/index.html', root)), false);
  for (const [f, html] of allHtml()) assert.doesNotMatch(html, /href="\/compatibility/, f);
});

test('no page claims a tested or supported version', () => {
  for (const [f, html] of allHtml()) {
    assert.doesNotMatch(text(html), /\btested\b|image provided|supported versions?|FortiVoice 7\.\d/i, f);
  }
});

test('trials start from Buy now, not from the contact form', () => {
  for (const [f, html] of allHtml()) assert.doesNotMatch(html, /topic=trial|request a (free )?\d+-day trial/i, f);
  assert.match(text(readFileSync(new URL('pricing/index.html', root), 'utf8')), /pay by invoice at checkout/i);
});

test('the partner line names Amplifire as the partner and claims no endorsement', () => {
  const home = text(readFileSync(new URL('index.html', root), 'utf8'));
  assert.match(home, /Amplytx is a brand of Amplifire, Inc\., an authorized Fortinet partner\./);
  assert.match(home, /trademarks of Fortinet, Inc\./);
  for (const [f, html] of allHtml()) assert.doesNotMatch(text(html), /endorsed by Fortinet|Fortinet[- ](endorsed|certified|approved)|Amplytx is an? (authorized )?Fortinet partner/i, f);
});
