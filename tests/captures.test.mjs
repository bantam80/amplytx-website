// Home and product pages (W5, 2026-12-18): product captures, the workflow claims check, the hero
// actions (D4) and the architecture diagram. Run `npm run build` first.
// The claims check: a workflow's heading, text and caption may use a product term (TERMS in
// src/data/captures.ts) only if its capture lists that term in `shows`, so the copy says only what the
// capture shows. A workflow without a capture (waiting for W4's set) is not shown at all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { captures, workflows, TERMS, SOURCE, HERO, PRODUCT_HERO, moreFeatures, srcset } from '../src/data/captures.ts';
import { flows } from '../src/data/flows.ts';

const dist = new URL('../dist/', import.meta.url);
const html = (p) => readFileSync(new URL(p, dist), 'utf8');
const decode = (s) => s.replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
const text = (h) => decode(h.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? decode(m[1]) : null; };
const PAGES = ['index.html', 'product/index.html'];
const config = readFileSync(new URL('../src/config.ts', import.meta.url), 'utf8');
const demoUrl = config.match(/demoBookingUrl: '([^']+)'/)[1];

// Width and height of a WebP file, from its header (VP8, VP8L or VP8X).
const webpSize = (file) => {
  const b = readFileSync(file);
  assert.equal(b.toString('ascii', 0, 4), 'RIFF', file);
  assert.equal(b.toString('ascii', 8, 12), 'WEBP', file);
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  throw new Error(`${file}: unknown WebP chunk ${kind}`);
};

// The product terms a piece of copy uses.
const termsIn = (t) => Object.entries(TERMS).filter(([, re]) => re.test(t)).map(([k]) => k);
const assertShows = (id, t, where) => {
  for (const term of termsIn(t)) assert.ok(captures[id].shows.includes(term), `${where}: says "${t.match(TERMS[term])[0]}" (${term}), which capture ${id} does not show`);
};

// Each capture figure on a page: its id, <img> tag and caption.
const figures = (h) => [...h.matchAll(/<figure class="product-capture"[^>]*data-capture="([^"]+)"[^>]*>([\s\S]*?)<\/figure>/g)].map((m) => ({
  id: m[1], img: m[2].match(/<img\b[^>]*>/)[0], caption: text(m[2].match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)[1]),
}));
const articles = (h) => [...h.matchAll(/<article[^>]*data-workflow="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map((m) => ({ id: m[1], body: m[2] }));

test('every capture file and its smaller copies exist at the sizes captures.ts gives', () => {
  for (const [id, c] of Object.entries(captures)) {
    assert.match(c.src, /^\/shots\/[a-z0-9-]+\.webp$/, id);
    const full = new URL(`../public${c.src}`, import.meta.url);
    assert.deepEqual(webpSize(full), [c.width, c.height], `${id}: ${c.src}`);
    for (const w of c.widths) {
      const small = new URL(`../public${c.src.replace(/\.webp$/, `-${w}.webp`)}`, import.meta.url);
      assert.ok(existsSync(small), `${id}: missing ${w}w copy (run node scripts/make-shot-sizes.mjs)`);
      const [sw, sh] = webpSize(small);
      assert.equal(sw, w, `${id} ${w}w width`);
      assert.ok(Math.abs(sh - (c.height * w) / c.width) <= 1, `${id} ${w}w keeps the aspect ratio`);
    }
    assert.ok(c.alt.length > 40, `${id}: alt text`);
    assert.ok(c.shows.length > 0, `${id}: shows`);
    for (const t of c.shows) assert.ok(t in TERMS, `${id}: unknown term ${t}`);
  }
});

test('each caption says where the capture comes from', () => {
  assert.equal(SOURCE.sample, 'Lab appliance, sample data');
  for (const p of PAGES) {
    const figs = figures(html(p));
    assert.ok(figs.length >= 3, `${p}: captures`);
    for (const f of figs) {
      const c = captures[f.id];
      assert.ok(c, `${p}: unknown capture ${f.id}`);
      assert.ok(f.caption.endsWith(`${SOURCE[c.set]}.`), `${p} ${f.id}: caption "${f.caption}"`);
    }
  }
});

test('capture images: WebP, width and height set, srcset, alt; only the first one loads eagerly', () => {
  for (const p of PAGES) {
    const figs = figures(html(p));
    figs.forEach((f, i) => {
      const c = captures[f.id];
      assert.equal(attr(f.img, 'src'), c.src, `${p} ${f.id} src`);
      assert.equal(attr(f.img, 'width'), String(c.width), `${p} ${f.id} width`);
      assert.equal(attr(f.img, 'height'), String(c.height), `${p} ${f.id} height`);
      assert.equal(attr(f.img, 'alt'), c.alt, `${p} ${f.id} alt`);
      assert.equal(attr(f.img, 'srcset'), srcset(c), `${p} ${f.id} srcset`);
      assert.ok(attr(f.img, 'sizes'), `${p} ${f.id} sizes`);
      for (const u of attr(f.img, 'srcset').split(', ').map((s) => s.split(' ')[0])) assert.match(u, /\.webp$/);
      if (i === 0) {
        assert.equal(attr(f.img, 'loading'), 'eager', `${p}: the first capture is above the fold`);
        assert.equal(attr(f.img, 'fetchpriority'), 'high', `${p}: the first capture is fetched first`);
      } else {
        assert.equal(attr(f.img, 'loading'), 'lazy', `${p} ${f.id}: below the fold loads lazily`);
        assert.equal(attr(f.img, 'fetchpriority'), null, `${p} ${f.id}`);
      }
    });
  }
  for (const p of PAGES) { const ids = figures(html(p)).map((f) => f.id); assert.equal(new Set(ids).size, ids.length, `${p}: a capture shown twice: ${ids}`); }
  assert.equal(figures(html('index.html'))[0].id, HERO);
  assert.equal(figures(html('product/index.html'))[0].id, PRODUCT_HERO);
});

test('claims check: each workflow says only what its capture shows', () => {
  for (const p of PAGES) {
    const shown = articles(html(p));
    assert.ok(shown.length >= 3, `${p}: workflows`);
    for (const a of shown) {
      const w = workflows.find((x) => x.id === a.id);
      assert.ok(w && w.capture, `${p}: ${a.id} is shown without a capture`);
      const figs = figures(a.body);
      assert.equal(figs[0].id, w.capture, `${p} ${a.id}: its own capture comes first`);
      // The heading and text, without the figures, against the workflow's capture.
      assertShows(w.capture, text(a.body.replace(/<figure[\s\S]*?<\/figure>/g, ' ')), `${p} ${a.id}`);
      // Each caption against its own capture.
      for (const f of figs) assertShows(f.id, f.caption, `${p} ${a.id} caption of ${f.id}`);
    }
  }
  // The headline and its capture.
  const hero = html('index.html').match(/<section class="hero"[\s\S]*?<\/section>/)[0];
  assertShows(HERO, text(hero.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1]), 'home headline');
});

test('the claims check catches copy the capture does not show', () => {
  // The guard itself: a display-link sentence beside a report table must fail.
  assert.throws(() => assertShows('report-hourly-table', 'Put it on a TV with a display link.', 'probe'));
  assert.throws(() => assertShows('agent-status', 'Revoke it at any time.', 'probe'));
  assert.throws(() => assertShows('report-abandoned', 'Export it to CSV.', 'probe'));
  assert.throws(() => assertShows('queue-tile', 'Calls offered per hour.', 'probe'));
  assert.doesNotThrow(() => assertShows('report-hourly-table', 'Export it to CSV.', 'probe'));
});

test('W4 set: sample-data captures are W4 files and carry their source line', () => {
  // W4's figures are one made-up dataset, so their captions must say "sample data", never "test calls".
  const w4 = Object.entries(captures).filter(([, c]) => /^\/shots\/\d\d[a-z]?-/.test(c.src));
  assert.ok(w4.length >= 10, 'W4 captures');
  for (const [id, c] of w4) assert.equal(c.set, 'sample', `${id}: W4 shot`);
  for (const [id, c] of Object.entries(captures)) if (c.set === 'sample') assert.ok(w4.some(([x]) => x === id), `${id}: only W4 shots are sample data`);
  assert.equal(captures[HERO].set, 'sample', 'the home hero is a W4 shot');
  for (const p of PAGES) assert.ok(text(html(p)).includes('Lab appliance, sample data.'), p);
});

test('a workflow waiting for its capture is not on any page', () => {
  const pending = workflows.filter((w) => !w.capture);
  for (const p of PAGES) {
    const h = html(p);
    for (const w of pending) {
      assert.doesNotMatch(h, new RegExp(`data-workflow="${w.id}"`), `${p}: ${w.id}`);
      assert.ok(!text(h).includes(w.title), `${p}: "${w.title}"`);
    }
    // A capability card drops out once its workflow is shown, so nothing is said twice.
    const shownIds = articles(h).map((a) => a.id);
    for (const f of moreFeatures.filter((x) => x.coveredBy && shownIds.includes(x.coveredBy))) assert.ok(!text(h).includes(f.text), `${p}: ${f.title}`);
  }
});

test('the non-AI workflows come before Ask', () => {
  for (const p of PAGES) {
    const order = articles(html(p)).map((a) => workflows.find((w) => w.id === a.id));
    const firstAi = order.findIndex((w) => w.ai);
    assert.ok(firstAi > 0, `${p}: a non-AI workflow comes first`);
    assert.ok(order.slice(firstAi).every((w) => w.ai), `${p}: ${order.map((w) => w.id).join(', ')}`);
  }
});

test('hero: Book a demo first, See pricing second, then the tour link (D4)', () => {
  const hero = html('index.html').match(/<section class="hero"[\s\S]*?<\/section>/)[0];
  const links = [...hero.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ cls: attr(m[0], 'class'), href: attr(m[0], 'href'), t: text(m[2]) }));
  const btns = links.filter((l) => /\bbtn\b/.test(l.cls ?? ''));
  assert.deepEqual(btns.map((b) => [b.cls, b.href, b.t]), [['btn', demoUrl, 'Book a demo'], ['btn ghost', '/pricing/', 'See pricing']]);
  assert.ok(links.some((l) => l.href === '/product/' && /Take the 2-minute tour/.test(l.t)), 'tour link');
  assert.match(text(hero), /FortiVoice/);
  assert.match(hero, /<figure class="product-capture"/, 'the capture is beside the headline');
});

test('architecture diagram: accessible, and its labels are the words of flows.ts', () => {
  const h = html('index.html');
  const fig = h.match(/<figure class="arch"[\s\S]*?<\/figure>/)[0];
  const svgs = [...fig.matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/g)].map((m) => m[0]);
  assert.equal(svgs.length, 2, 'wide and tall drawings');
  const OUT = ['License check and health report', 'Ask (optional AI questions)', 'Email', 'Backups'];
  for (const svg of svgs) {
    const open = svg.match(/<svg\b[^>]*>/)[0];
    assert.equal(attr(open, 'role'), 'img');
    const [t, d] = attr(open, 'aria-labelledby').split(' ');
    const title = svg.match(new RegExp(`<title id="${t}"[^>]*>([^<]+)</title>`));
    const desc = svg.match(new RegExp(`<desc id="${d}"[^>]*>([^<]+)</desc>`));
    assert.ok(title && desc, 'title and desc are the ones named');
    assert.match(decode(title[1]), /How Amplytx CC Studio connects/);
    for (const name of ['FortiVoice', 'Amplytx CC Studio', 'Browsers and TVs']) assert.ok(text(svg).includes(name), name);
    for (const flow of OUT) {
      assert.ok(flows.some((r) => r.flow === flow), `${flow} is a row of flows.ts`);
      assert.ok(text(svg).includes(flow), `drawn: ${flow}`);
      assert.ok(decode(desc[1]).includes(flow), `described: ${flow}`);
    }
    assert.ok((svg.match(/class="edge out"/g) ?? []).length >= OUT.length, 'dashed outbound lines');
    assert.equal((svg.match(/class="edge"/g) ?? []).length, 2, 'two solid lines: FortiVoice to the appliance to browsers');
  }
  // The same in text, with each destination exactly as the table says it.
  const list = text(fig.match(/<ul class="arch-list"[\s\S]*?<\/ul>/)[0]);
  for (const flow of OUT) {
    const row = flows.find((r) => r.flow === flow);
    assert.ok(list.includes(`${flow}: ${row.to}`), `listed: ${flow}`);
  }
  assert.match(fig, /href="\/security\/#leaves"/);
  // Only the wide drawing shows on wide screens and only the tall one on phones.
  assert.match(h, /\.arch\[data-astro-cid-[a-z0-9]+\] \.arch-wide\[data-astro-cid-[a-z0-9]+\]\{[^}]*display:none/, "wide drawing hidden on phones");
});

test('product feature blocks (AC1-T160): three thumbnails link up to their workflow; People and access has its own capture', () => {
  const h = html('product/index.html');
  const ids = articles(h).map((a) => a.id);
  const thumbs = [...h.matchAll(/<a class="feature-thumb"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ a: m[0].match(/<a\b[^>]*>/)[0], img: m[1].match(/<img\b[^>]*>/)[0], label: text(m[1]) }));
  assert.deepEqual(thumbs.map((t) => attr(t.a, 'href')), ['#display-links', '#standard-reports', '#ask-widget']);
  for (const t of thumbs) {
    const id = attr(t.a, 'href').slice(1);
    assert.ok(ids.includes(id), `${id}: the thumbnail's workflow is on the page`);
    assert.ok(h.indexOf(`id="${id}"`) < h.indexOf(t.a), `${id}: the workflow is above its thumbnail`);
    const c = captures[workflows.find((w) => w.id === id).capture];
    assert.equal(attr(t.img, 'src'), c.src, `${id}: the thumbnail is the workflow's lead capture`);
    assert.equal(attr(t.img, 'srcset'), srcset(c), `${id} srcset`);
    assert.equal(attr(t.img, 'width'), String(c.width), `${id} width`);
    assert.equal(attr(t.img, 'height'), String(c.height), `${id} height`);
    assert.equal(attr(t.img, 'alt'), '', `${id}: the link text names it, so the image is decorative`);
    assert.equal(attr(t.img, 'loading'), 'lazy', `${id}: lazy`);
    assert.match(t.label, /^See .+ above/, `${id}: link text "${t.label}"`);
  }
  assert.equal(new Set(thumbs.map((t) => t.label)).size, thumbs.length, 'each thumbnail link has its own text');
  // People and access: the Users page capture, after the tour, captioned with its source line.
  const people = figures(h).find((f) => f.id === 'users-roles');
  assert.ok(people, 'People and access capture');
  assert.ok(h.indexOf('data-capture="users-roles"') > h.indexOf('<section id="tour"'), 'after the tour');
  assert.ok(people.caption.endsWith('Lab appliance, sample data.'), people.caption);
  assertShows('users-roles', people.caption, 'People and access caption');
  // The new shot shows no address, version or real account.
  for (const t of [captures['users-roles'].alt, captures['users-roles'].caption]) assert.doesNotMatch(t, /10\.10\.|\br\d{4}\b|version|@(?!example\.com)/i);
});
