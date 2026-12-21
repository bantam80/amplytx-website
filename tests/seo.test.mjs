// Search and social metadata of every built page (W10, 2026-12-21). Run `npm run build` first.
//   - titles and descriptions: present once, unique across the site, a length search engines show;
//   - social previews: og and twitter tags on every page, the image a 1200 x 630 PNG that exists;
//   - JSON-LD: parses, schema.org only, no ratings or reviews, @id links resolve, and it matches
//     what the page shows (price, breadcrumbs, FAQ, article headline and date).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { PLATFORM_FEE_CENTS, SEAT_YEARLY_CENTS, dollars } from '../src/lib/pricing.js';
import { ogSpecs } from '../src/data/og.ts';
import { SOURCE } from '../src/data/captures.ts';

const SITE = 'https://amplytx.com';
const dist = new URL('../dist/', import.meta.url);
const files = readdirSync(dist, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.html')).sort();
const read = (f) => readFileSync(new URL(f, dist), 'utf8');
const pages = files.map((f) => ({ f, h: read(f) }));
const builtUrls = new Set(files.filter((f) => f.endsWith('index.html')).map((f) => `${SITE}/${f.replace(/index\.html$/, '')}`));

const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (html) => decode(html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const metas = (h, key, name) => [...h.matchAll(new RegExp(`<meta ${key}="${name.replace(/[.:]/g, '\\$&')}" content="([^"]*)"`, 'g'))].map((m) => decode(m[1]));
const meta = (h, key, name) => { const v = metas(h, key, name); assert.equal(v.length, 1, `one ${name}`); return v[0]; };
const titleOf = (h) => { const t = [...h.matchAll(/<title>([^<]*)<\/title>/g)]; assert.equal(t.length, 1, 'one <title>'); return decode(t[0][1]); };
const noindex = (h) => /<meta name="robots" content="noindex/.test(h);
const ldBlocks = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
/** Every schema.org node on a page: the @graph members and standalone blocks, nested objects included. */
const nodesOf = (h) => {
  const out = [];
  const walk = (v) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (v && typeof v === 'object') { if (v['@type']) out.push(v); Object.values(v).forEach(walk); }
  };
  for (const b of ldBlocks(h)) walk(JSON.parse(b));
  return out;
};
const ofType = (h, type) => nodesOf(h).filter((n) => n['@type'] === type);

test('every page has one title and one description, none shared with another page', () => {
  const seen = { title: new Map(), description: new Map() };
  for (const { f, h } of pages) {
    const v = { title: titleOf(h), description: meta(h, 'name', 'description') };
    for (const [k, s] of Object.entries(v)) {
      assert.ok(s.trim().length > 0, `${f}: empty ${k}`);
      assert.ok(!seen[k].has(s), `${f} and ${seen[k].get(s)} share the ${k} "${s}"`);
      seen[k].set(s, f);
    }
    assert.ok(v.title.includes('Amplytx CC Studio'), `${f}: the title names the product`);
    assert.ok(!/Amplytx CC Studio.*Amplytx CC Studio/.test(v.title), `${f}: the product name once in the title`);
  }
  assert.ok(seen.title.size >= 22, `all pages checked (${seen.title.size})`);
});

test('indexable pages: titles up to 70 characters, descriptions 70 to 170, saying what a FortiVoice buyer gets', () => {
  const indexable = pages.filter(({ h }) => !noindex(h));
  assert.ok(indexable.length >= 16, `indexable pages (${indexable.length})`);
  for (const { f, h } of indexable) {
    const t = titleOf(h), d = meta(h, 'name', 'description');
    assert.ok(t.length <= 70, `${f}: title is ${t.length} characters: ${t}`);
    assert.ok(d.length >= 70 && d.length <= 170, `${f}: description is ${d.length} characters: ${d}`);
  }
  // The pages a buyer lands on from search name FortiVoice in the title (the eval's search intent).
  for (const p of ['index.html', 'product/index.html', 'fortivoice-wallboard/index.html', 'fortivoice-call-center-reporting/index.html', 'partners/index.html']) {
    assert.match(titleOf(read(p)), /FortiVoice/, p);
  }
  assert.equal(titleOf(read('index.html')), 'FortiVoice Wallboards and Call Center Reporting | Amplytx CC Studio');
});

test('pricing title and description give the price the calculator charges', () => {
  const h = read('pricing/index.html');
  const fee = dollars(PLATFORM_FEE_CENTS).replace(/\.00$/, ''), seat = dollars(SEAT_YEARLY_CENTS).replace(/\.00$/, '');
  assert.equal(fee, '$2,500');
  assert.equal(seat, '$36');
  assert.ok(titleOf(h).includes(`${fee} a year plus ${seat} per agent`));
  assert.ok(meta(h, 'name', 'description').includes(`${fee} a year plus ${seat} per agent a year`));
});

test('every page has its social preview: og and twitter tags matching the title and description', () => {
  for (const { f, h } of pages) {
    const title = titleOf(h), description = meta(h, 'name', 'description');
    assert.equal(meta(h, 'property', 'og:title'), title, f);
    assert.equal(meta(h, 'property', 'og:description'), description, f);
    assert.equal(meta(h, 'name', 'twitter:title'), title, f);
    assert.equal(meta(h, 'name', 'twitter:description'), description, f);
    assert.equal(meta(h, 'name', 'twitter:card'), 'summary_large_image', f);
    assert.match(meta(h, 'property', 'og:type'), /^(website|article)$/, f);
    const img = meta(h, 'property', 'og:image');
    assert.equal(meta(h, 'name', 'twitter:image'), img, f);
    assert.ok(img.startsWith(`${SITE}/`), `${f}: absolute og:image`);
    const file = new URL(img.slice(SITE.length + 1), dist);
    assert.ok(existsSync(file), `${f}: ${img} is built`);
    const png = readFileSync(file);
    assert.equal(png.subarray(1, 4).toString(), 'PNG', `${f}: ${img} is a PNG`);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], `${f}: ${img} is 1200 x 630`);
    assert.equal(meta(h, 'property', 'og:image:width'), '1200');
    assert.equal(meta(h, 'property', 'og:image:height'), '630');
    const alt = meta(h, 'property', 'og:image:alt');
    assert.equal(meta(h, 'name', 'twitter:image:alt'), alt, f);
    assert.ok(alt.length > 40 && alt.length <= 420, `${f}: og:image:alt length ${alt.length}`);
  }
  assert.equal(meta(read('resources/how-to-build-a-wallboard/index.html'), 'property', 'og:type'), 'article');
  assert.match(meta(read('pricing/index.html'), 'property', 'og:image'), /\/og\/pricing\.png$/);
  assert.match(meta(read('fortivoice-call-center-reporting/index.html'), 'property', 'og:image'), /\/og\/reporting\.png$/);
  assert.match(meta(read('index.html'), 'property', 'og:image'), /\/og-image\.png$/);
});

test('og images: each is drawn from lab captures and its alt text carries their source line', () => {
  const alts = new Set(pages.map(({ h }) => meta(h, 'property', 'og:image:alt')));
  for (const s of Object.values(ogSpecs)) {
    assert.ok(existsSync(new URL(`../public/${s.file}`, import.meta.url)), s.file);
    const alt = [...alts].find((a) => a.includes(s.headline));
    assert.ok(alt, `${s.file} is used by a page`);
    assert.ok(Object.values(SOURCE).some((src) => alt.endsWith(`${src}.`)), `${s.file}: alt ends with the source line`);
  }
});

const ALLOWED = new Set(['Organization', 'Brand', 'WebSite', 'SoftwareApplication', 'Offer', 'UnitPriceSpecification', 'QuantitativeValue',
  'BreadcrumbList', 'ListItem', 'FAQPage', 'Question', 'Answer', 'Article']);

test('JSON-LD on every page parses, is schema.org, and has no ratings or reviews', () => {
  for (const { f, h } of pages) {
    const blocks = ldBlocks(h);
    assert.ok(blocks.length >= 1, `${f}: structured data`);
    for (const b of blocks) {
      assert.ok(!b.includes('</'), `${f}: "</" inside a JSON-LD block`);
      const j = JSON.parse(b);
      assert.equal(j['@context'], 'https://schema.org', f);
      assert.doesNotMatch(b, /"(aggregateRating|contentRating|reviews?|reviewRating)"\s*:|"@type":"(Review|Rating|AggregateRating|EndorsementRating)"/, `${f}: no ratings or reviews`);
    }
    const nodes = nodesOf(h);
    for (const n of nodes) assert.ok(ALLOWED.has(n['@type']), `${f}: unexpected @type ${n['@type']}`);
    // Every {"@id": ...} reference points at a node on the same page.
    const ids = new Set(nodes.map((n) => n['@id']).filter(Boolean));
    const refs = [];
    const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (v['@id'] && !v['@type']) refs.push(v['@id']); Object.values(v).forEach(walk); } };
    ldBlocks(h).forEach((b) => walk(JSON.parse(b)));
    for (const r of refs) assert.ok(ids.has(r), `${f}: @id ${r} is defined on the page`);
    // The organization is Amplifire, Inc. (Amplytx is its brand), and the site is there once.
    const org = ofType(h, 'Organization');
    assert.equal(org.length, 1, f);
    assert.equal(org[0].name, 'Amplifire, Inc.');
    assert.equal(org[0].brand.name, 'Amplytx');
    assert.equal(ofType(h, 'WebSite').length, 1, f);
    assert.equal(ofType(h, 'Product').length, 0, f);
  }
});

test('the product and its price only where the price is shown, at the calculator price', () => {
  const withApp = pages.filter(({ h }) => ofType(h, 'SoftwareApplication').length).map(({ f }) => f);
  assert.deepEqual(withApp, ['index.html', 'pricing/index.html']);
  for (const f of withApp) {
    const h = read(f);
    const [app] = ofType(h, 'SoftwareApplication');
    assert.equal(app.name, 'Amplytx CC Studio');
    const o = app.offers;
    assert.equal(o.priceCurrency, 'USD');
    assert.equal(o.price, (PLATFORM_FEE_CENTS / 100).toFixed(2));
    const [fee, seat] = o.priceSpecification;
    assert.deepEqual([fee.price, fee.unitText, fee.billingDuration], ['2500.00', 'appliance per year', 'P1Y']);
    assert.deepEqual([seat.price, seat.unitText, seat.billingDuration], [(SEAT_YEARLY_CENTS / 100).toFixed(2), 'agent per year', 'P1Y']);
    assert.equal(seat.price, '36.00');
    // The same price is in the page text: $2,500 for the platform and $3 a month ($36 a year) a seat.
    const t = text(h.slice(h.indexOf('<main')));
    assert.ok(t.includes('$2,500'), `${f}: shows $2,500`);
    assert.match(t, /\$3(\.00)? per agent per month|\$36(\.00)? per agent/, `${f}: shows the seat price`);
  }
});

test('BreadcrumbList exactly where breadcrumbs show, with the same names, in order, linking built pages', () => {
  let n = 0;
  for (const { f, h } of pages) {
    const nav = h.match(/<nav class="crumbs" aria-label="Breadcrumb"[^>]*>([\s\S]*?)<\/nav>/);
    const lists = ofType(h, 'BreadcrumbList');
    assert.equal(lists.length, nav ? 1 : 0, `${f}: a BreadcrumbList if and only if the page shows breadcrumbs`);
    if (!nav) continue;
    n++;
    const visible = text(nav[1]).split(' / ').map((s) => s.trim());
    const items = lists[0].itemListElement;
    assert.deepEqual(items.map((i) => i.name), visible, `${f}: crumb names`);
    assert.deepEqual(items.map((i) => i.position), items.map((_, i) => i + 1), f);
    for (const i of items) assert.ok(builtUrls.has(i.item), `${f}: crumb ${i.item} is a built page`);
    const canon = h.match(/<link rel="canonical" href="([^"]+)"/)[1];
    assert.equal(items.at(-1).item, canon, `${f}: the last crumb is this page`);
    // The links in the visible trail go to the same URLs as the list.
    const hrefs = [...nav[1].matchAll(/href="([^"]+)"/g)].map((m) => `${SITE}${m[1]}`);
    assert.deepEqual(hrefs, items.slice(0, -1).map((i) => i.item), `${f}: crumb links`);
  }
  assert.ok(n >= 17, `pages with breadcrumbs (${n})`);
});

test('FAQPage exactly where the FAQ shows, with the same questions and answers', () => {
  const faqPages = [];
  for (const { f, h } of pages) {
    const sections = [...h.matchAll(/<section class="faq" id="faq">([\s\S]*?)<\/section>/g)];
    const faqs = ofType(h, 'FAQPage');
    assert.equal(faqs.length, sections.length, `${f}: one FAQPage per FAQ shown`);
    assert.ok(sections.length <= 1, `${f}: at most one FAQ`);
    if (!sections.length) continue;
    faqPages.push(f);
    const shown = [...sections[0][1].matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)].map((m) => [text(m[1]), text(m[2])]);
    assert.ok(shown.length >= 3, f);
    assert.deepEqual(faqs[0].mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), shown, `${f}: FAQ data matches the page`);
  }
  assert.deepEqual(faqPages, ['fortivoice-call-center-reporting/index.html', 'fortivoice-wallboard/index.html', 'index.html', 'pricing/index.html']);
});

test('guides: Article headline and date match the page', () => {
  const guides = files.filter((f) => /^resources\/[^/]+\/index\.html$/.test(f));
  assert.equal(guides.length, 3);
  for (const f of guides) {
    const h = read(f);
    const [a] = ofType(h, 'Article');
    assert.ok(a, f);
    assert.equal(a.headline, text(h.match(/<h1>([\s\S]*?)<\/h1>/)[1]), f);
    assert.equal(a.datePublished, h.match(/<time datetime="([^"]+)"/)[1], f);
    assert.equal(a.mainEntityOfPage, h.match(/<link rel="canonical" href="([^"]+)"/)[1], f);
    assert.equal(a.author['@id'], `${SITE}/#organization`);
  }
});

test('performance basics the Lighthouse run checked: CSS inline, logo sized, assets cached', () => {
  for (const { f, h } of pages) {
    assert.doesNotMatch(h, /<link rel="stylesheet"/, `${f}: no render-blocking stylesheet`);
    assert.match(h, /<style>/, `${f}: inline styles`);
    assert.match(h, /<link rel="preload" href="\/fonts\/inter-latin-wght-normal\.woff2" as="font" type="font\/woff2" crossorigin/, f);
    assert.doesNotMatch(h, /logo-96\.png/, `${f}: the header and footer use the 72 px WebP logo`);
  }
  const headers = readFileSync(new URL('_headers', dist), 'utf8');
  assert.match(headers, /\/_astro\/\*\r?\n  Cache-Control: public, max-age=31536000, immutable/);
  assert.match(headers, /\/fonts\/\*\r?\n  Cache-Control: public, max-age=\d+/);
  assert.match(headers, /\/shots\/\*\r?\n  Cache-Control: public, max-age=86400\b/);
});
