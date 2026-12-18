// Header, menu, footer and fonts of the shared layout (W2). Run `npm run build` first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';

const home = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const css = readFileSync('src/styles/global.css', 'utf8');
const header = home.match(/<header class="top"[\s\S]*?<\/header>/)[0];
const footer = home.match(/<footer>[\s\S]*?<\/footer>/)[0];

test('the menu button names the nav it controls and starts closed', () => {
  assert.match(header, /<button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav">/);
  assert.match(header, /<nav class="site-nav" id="site-nav" aria-label="Main">/);
  // The script that collapses the menu, closes it on Esc and returns focus to the button.
  assert.match(home, /classList\.add\('js'\)/);
  assert.match(home, /e\.key === 'Escape'/);
  assert.match(home, /btn\.focus\(\)/);
});

test('without JS the links stay visible; collapsed links leave the tab order', () => {
  // The collapse only applies once the script has added .js; display:none removes the links from the tab order.
  assert.match(css, /\.top\.js:not\(\.open\) \.site-nav \{ display: none; \}/);
  assert.ok(!/(^|\n)\.site-nav \{[^}]*display: none/.test(css));
  assert.match(css, /\.menu-btn \{ display: none;/);
  assert.match(css, /\.top\.js \.menu-btn \{ display: inline-flex; \}/);
});

test('header rules are scoped, so breadcrumb navs keep their own layout', () => {
  assert.ok(!/(^|\n)nav[\s{,]/.test(css), 'no bare nav selector');
  assert.ok(!/(^|\n)nav a/.test(css));
});

test('the header keeps Book a demo outside the collapsible menu, with no billing link', () => {
  assert.match(header, /<a class="btn sm top-cta" href="\/#demo">Book a demo<\/a>/);
  assert.ok(header.indexOf('top-cta') > header.indexOf('</nav>'));
  assert.ok(!/sign in|Billing portal/i.test(header));
});

test('D7: the footer links the billing portal by what it is for', () => {
  assert.match(footer, />Billing portal \(invoices and payments\)<\/a>/);
  assert.ok(!/Customer sign in/.test(footer));
});

test('D9: Inter is self-hosted as WOFF2 with font-display swap, and nothing loads fonts from elsewhere', () => {
  const font = 'public/fonts/inter-latin-wght-normal.woff2';
  assert.ok(existsSync(font) && statSync(font).size > 20000);
  assert.equal(readFileSync(font).subarray(0, 4).toString('latin1'), 'wOF2');
  assert.ok(existsSync('public/fonts/LICENSE'));
  assert.match(readFileSync('public/fonts/LICENSE', 'utf8'), /SIL Open Font License/);
  const face = css.match(/@font-face \{[\s\S]*?\}/)[0];
  assert.match(face, /font-family: "Inter"/);
  assert.match(face, /font-display: swap/);
  assert.match(face, /url\("\/fonts\/inter-latin-wght-normal\.woff2"\) format\("woff2"\)/);
  assert.match(home, /<link rel="preload" href="\/fonts\/inter-latin-wght-normal\.woff2" as="font" type="font\/woff2" crossorigin/);
  assert.ok(!/fonts\.googleapis|fonts\.gstatic|Outfit/i.test(home + css));
  assert.match(readFileSync('public/_headers', 'utf8'), /default-src 'self'/);
});

test('light mode labels use the darker accent text color', () => {
  assert.match(css, /\.eyebrow \{ color: var\(--accent-text\);/);
  assert.match(css, /--accent-text: #b54708;/);
});
