// Internal links, canonicals and the sitemap all use the URL a page is served at: /path/ with the
// trailing slash (Cloudflare Pages answers /path with a 308). Run `npm run build` first: the dist
// checks read the built pages. Fix a failing source check with `node scripts/normalize-links.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { normalize, slashUrl, sourceFiles } from '../scripts/normalize-links.mjs';

const site = 'https://amplytx.com';
const dist = new URL('../dist/', import.meta.url);
const read = (p) => readFileSync(new URL(p, dist), 'utf8');
const pages = readdirSync(dist, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => f.endsWith('.html'));
// The buying pages (src/pages/buy/*) belong to the pay-by-invoice and quote work and are not normalized.
const linkPages = pages.filter((p) => !p.startsWith('buy/'));

test('the normalizer adds the slash and leaves files, anchors and other sites alone', () => {
  assert.equal(slashUrl('/pricing'), '/pricing/');
  assert.equal(slashUrl('/pricing#trial'), '/pricing/#trial');
  assert.equal(slashUrl('/contact?topic=demo'), '/contact/?topic=demo');
  assert.equal(slashUrl('/resources/${a.slug}'), '/resources/${a.slug}/');
  assert.equal(slashUrl('${site.url}/pricing'), '${site.url}/pricing/');
  assert.equal(slashUrl('https://amplytx.com/download'), 'https://amplytx.com/download/');
  for (const ok of ['/', '/#demo', '/pricing/', '/docs/install/#secure-boot', '/logo.png', '/cosign.pub', '/api/contact', '#main', 'https://portal.amplytx.com/x', 'https://amplytx.com', '//cdn.example/x', 'mailto:a@b.c']) {
    assert.equal(slashUrl(ok), null, ok);
  }
  assert.equal(normalize("const invoiceHref = ok ? '/buy/invoice' : '/contact?topic=quote';").text, "const invoiceHref = ok ? '/buy/invoice/' : '/contact/?topic=quote';");
  const { text } = normalize(`<a href="/pricing">x</a> <a href={ok ? '/pricing#trial' : '/pricing'}>y</a> crumbs={[{ name: 'P', path: '/partners' }]} <a href={\`/resources/\${a.slug}\`}>z</a>`);
  assert.equal(text, `<a href="/pricing/">x</a> <a href={ok ? '/pricing/#trial' : '/pricing/'}>y</a> crumbs={[{ name: 'P', path: '/partners/' }]} <a href={\`/resources/\${a.slug}/\`}>z</a>`);
});

test('every internal link in the source ends in a slash (node scripts/normalize-links.mjs fixes this)', () => {
  const bad = [];
  for (const f of sourceFiles()) for (const [from] of normalize(readFileSync(f, 'utf8')).changes) bad.push(`${f}: ${from}`);
  assert.deepEqual(bad, []);
});

test('every internal link on a built page ends in a slash', () => {
  const bad = [];
  for (const p of linkPages) {
    for (const [, href] of read(p).matchAll(/\shref="([^"]*)"/g)) {
      const v = href.replaceAll('&amp;', '&');
      if (v.startsWith('/') || v.startsWith(`${site}/`)) if (slashUrl(v) !== null) bad.push(`${p}: ${href}`);
    }
  }
  assert.deepEqual(bad, []);
});

const canonicalOf = (html) => html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
const servedUrl = (p) => `${site}/${p.replace(/index\.html$/, '')}`;
const indexable = pages.filter((p) => p !== '404.html' && !/<meta name="robots" content="noindex"/.test(read(p)));

test('every page canonical ends in a slash and is the URL the page is served at', () => {
  for (const p of pages.filter((p) => p !== '404.html')) {
    const html = read(p);
    const canon = canonicalOf(html);
    assert.equal(canon, servedUrl(p), p);
    assert.ok(canon.endsWith('/'), p);
    assert.match(html, new RegExp(`<meta property="og:url" content="${canon.replace(/[.?]/g, '\\$&')}"`), p);
  }
});

test('the sitemap lists exactly the indexable pages, at their canonical URLs', () => {
  const locs = [...read('sitemap-0.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
  const canon = indexable.map((p) => canonicalOf(read(p))).sort();
  assert.deepEqual(locs, canon);
  for (const l of locs) assert.ok(l.endsWith('/'), l);
});

test('no page title repeats the product name suffix', () => {
  for (const p of pages) {
    const title = read(p).match(/<title>([^<]*)<\/title>/)[1];
    assert.ok((title.match(/Amplytx CC Studio/g) ?? []).length <= 1, `${p}: ${title}`);
    assert.ok(!/\| Amplytx CC Studio \| Amplytx CC Studio/.test(title), p);
  }
});
