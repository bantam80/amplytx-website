// The wallboard and reporting landing pages and the resources (W6, 2026-12-18). Run `npm run build` first.
// - Claims check, as on home and /product/ (tests/captures.test.mjs): a workflow's heading, text and
//   caption may use a product term (TERMS in src/data/captures.ts) only if its capture shows it.
// - The facts no capture shows are checked against r1040's source in src/data/landing.ts; here the
//   tests pin them: the widget names, display link rotation, the standard report titles, the schedule
//   sentence (plan 2.4: admin-only, the customer's SMTP, no "eligible" list) and privacy mode.
// - "Calls by queue and hour" has no abandon-rate column, and no standard report has the average
//   wait before abandoning (plan 2.4), so neither page may say otherwise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { captures, TERMS, SOURCE, srcset } from '../src/data/captures.ts';
import { WALLBOARD_HERO, wallboardWorkflows, reportingWorkflows, widgets, standardReports, SCHEDULE } from '../src/data/landing.ts';
import { MASK } from '../src/data/flows.ts';

const dist = new URL('../dist/', import.meta.url);
const html = (p) => readFileSync(new URL(p, dist), 'utf8');
const decode = (s) => s.replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
const text = (h) => decode(h.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? decode(m[1]) : null; };
const config = readFileSync(new URL('../src/config.ts', import.meta.url), 'utf8');
const demoUrl = config.match(/demoBookingUrl: '([^']+)'/)[1];

const WALLBOARD = 'fortivoice-wallboard/index.html';
const REPORTING = 'fortivoice-call-center-reporting/index.html';
const PAGES = { [WALLBOARD]: wallboardWorkflows, [REPORTING]: reportingWorkflows };

const termsIn = (t) => Object.entries(TERMS).filter(([, re]) => re.test(t)).map(([k]) => k);
const assertShows = (id, t, where) => {
  for (const term of termsIn(t)) assert.ok(captures[id].shows.includes(term), `${where}: says "${t.match(TERMS[term])[0]}" (${term}), which capture ${id} does not show`);
};
const figures = (h) => [...h.matchAll(/<figure class="product-capture"[^>]*data-capture="([^"]+)"[^>]*>([\s\S]*?)<\/figure>/g)].map((m) => ({
  id: m[1], img: m[2].match(/<img\b[^>]*>/)[0], caption: text(m[2].match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)[1]),
}));
const articles = (h) => [...h.matchAll(/<article[^>]*data-workflow="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map((m) => ({ id: m[1], body: m[2] }));
const hero = (h) => h.match(/<section class="hero"[\s\S]*?<\/section>/)[0];

test('landing pages: captures with their source line, sized images, only the first one eager', () => {
  for (const p of Object.keys(PAGES)) {
    const figs = figures(html(p));
    assert.ok(figs.length >= 5, `${p}: captures`);
    figs.forEach((f, i) => {
      const c = captures[f.id];
      assert.ok(c, `${p}: unknown capture ${f.id}`);
      assert.ok(f.caption.endsWith(`${SOURCE[c.set]}.`), `${p} ${f.id}: caption "${f.caption}"`);
      assert.equal(attr(f.img, 'src'), c.src);
      assert.equal(attr(f.img, 'width'), String(c.width));
      assert.equal(attr(f.img, 'height'), String(c.height));
      assert.equal(attr(f.img, 'alt'), c.alt);
      assert.equal(attr(f.img, 'srcset'), srcset(c));
      assert.equal(attr(f.img, 'loading'), i === 0 ? 'eager' : 'lazy', `${p} ${f.id} loading`);
      assert.equal(attr(f.img, 'fetchpriority'), i === 0 ? 'high' : null, `${p} ${f.id} fetchpriority`);
    });
    const ids = figs.map((f) => f.id);
    assert.equal(new Set(ids).size, ids.length, `${p}: a capture shown twice: ${ids}`);
  }
  assert.equal(figures(html(WALLBOARD))[0].id, WALLBOARD_HERO);
});

test('landing pages: each workflow says only what its capture shows', () => {
  for (const [p, list] of Object.entries(PAGES)) {
    const shown = articles(html(p));
    assert.deepEqual(shown.map((a) => a.id), list.filter((w) => !w.ai).concat(list.filter((w) => w.ai)).map((w) => w.id), `${p}: every workflow, non-AI first`);
    for (const a of shown) {
      const w = list.find((x) => x.id === a.id);
      const figs = figures(a.body);
      assert.equal(figs[0].id, w.capture, `${p} ${a.id}: its own capture`);
      assertShows(w.capture, text(a.body.replace(/<figure[\s\S]*?<\/figure>/g, ' ')), `${p} ${a.id}`);
      for (const f of figs) assertShows(f.id, f.caption, `${p} ${a.id} caption of ${f.id}`);
    }
  }
  // The wallboard headline and lead beside the hero capture.
  assertShows(WALLBOARD_HERO, text(hero(html(WALLBOARD)).replace(/<figure[\s\S]*?<\/figure>/g, ' ')), 'wallboard hero');
});

test('the landing claims check catches copy the capture does not show', () => {
  assert.throws(() => assertShows('report-hourly-summary', 'Admins can email it on a schedule.', 'probe'));
  assert.throws(() => assertShows('report-abandoned', 'And how long each caller waited.', 'probe'));
  assert.throws(() => assertShows('display-links', 'Calls waiting per queue.', 'probe'));
  assert.throws(() => assertShows('queue-tile', 'Revoke its display link.', 'probe'));
  assert.doesNotThrow(() => assertShows('report-abandoned-calls', 'How long each caller waited before hanging up.', 'probe'));
});

test('landing heroes: Book a demo first, See pricing second, no product mock', () => {
  for (const p of Object.keys(PAGES)) {
    const h = hero(html(p));
    const btns = [...h.matchAll(/<a\b[^>]*class="btn[^"]*"[^>]*>[\s\S]*?<\/a>/g)].map((m) => [attr(m[0], 'class'), attr(m[0], 'href'), text(m[0])]);
    assert.deepEqual(btns, [['btn', demoUrl, 'Book a demo'], ['btn ghost', '/pricing/', 'See pricing']], p);
    assert.match(text(h), /FortiVoice/, p);
    assert.doesNotMatch(html(p), /class="mock\b|product-mock/, `${p}: the old mock`);
  }
  // ProductMock.astro has no users left (deleting it needs the owner's OK).
  const pages = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter((f) => /\.(astro|ts)$/.test(f) && !/ProductMock\.astro$/.test(f));
  for (const f of pages) assert.doesNotMatch(readFileSync(new URL(`../src/${f.replaceAll('\\', '/')}`, import.meta.url), 'utf8'), /import ProductMock/, f);
});

test('wallboard page: the widgets that exist, display links with rotation and revoke', () => {
  const t = text(html(WALLBOARD));
  // The five the brief names, with catalog.ts's exact labels; the gauge's goal is 80%.
  for (const name of ['Calls waiting', 'Longest wait', 'Agents available', 'Service level today', 'Service level gauge']) assert.ok(widgets.slice(0, 5).some((w) => w.name === name), name);
  for (const w of widgets) assert.ok(t.includes(`${w.name} ${w.text}`), `widget: ${w.name}`);
  assert.match(t, /Service level gauge Today's service level on a gauge, against an 80% goal\./);
  assert.match(t, /every 10 to 3600 seconds/);
  assert.match(t, /can only view wallboards/);
  assert.match(t, /Revoke it to stop the display at once\./);
  assert.match(t, /Display link or staff sign-in/);
  assert.ok(t.includes('Your own sign-in (passwords, AD/LDAP, Microsoft, Google or OIDC)'));
  assert.match(html(WALLBOARD), /href="\/security\/#leaves"/);
  assert.match(html(WALLBOARD), /href="\/docs\/install\/"/);
});

test('reporting page: the standard reports of r1040, saved reports, schedules and privacy mode', () => {
  const h = html(REPORTING);
  const t = text(h);
  // probe/internal/reports/catalogue.go at f82b06e (r1040), in order.
  const R1040 = ['Service level and wait by queue and hour', 'Abandoned calls', 'Calls by queue and hour', 'Calls by queue and day', 'Longest waits',
    'Agent performance', 'Agent performance by day', 'Agent and queue status now', 'Recent calls', 'Call history', 'Call summary',
    'Calls by day (call records)', 'Calls by hour and outcome (call records)'];
  assert.deepEqual(standardReports.flatMap((g) => g.reports.map((r) => r.name)), R1040);
  for (const g of standardReports) for (const r of g.reports) assert.ok(t.includes(`${r.name} ${r.text}`), r.name);
  const def = (name) => standardReports.flatMap((g) => g.reports).find((r) => r.name === name).text;
  // calls_by_hour: offered, answered, abandoned; no rate. abandoned: the rate and each call's wait.
  assert.match(def('Calls by queue and hour'), /offered, answered and abandoned/);
  assert.doesNotMatch(def('Calls by queue and hour'), /rate/);
  assert.match(def('Abandoned calls'), /Abandon rate/);
  assert.match(def('Abandoned calls'), /how long the caller waited/);
  assert.match(t, /This report has no abandon-rate column; the Abandoned calls report below gives the rate\./);
  // Nothing says the hourly report has a rate, and nothing offers the average wait before abandoning.
  assert.doesNotMatch(t, /Calls by queue and hour[^.]*(with|and|plus) (an |the )?abandon rate/i);
  assert.doesNotMatch(t, /average (time to abandon|abandon(ed)? wait|wait before (abandon|hanging up))/i);
  // Saved reports, Run again, Schedule (admin-only, the customer's SMTP; no "eligible" list).
  assert.match(t, /My reports/);
  assert.match(t, /Run again/);
  assert.ok(t.includes(SCHEDULE));
  assert.match(SCHEDULE, /^Admins can email any saved report on a schedule\./);
  assert.match(SCHEDULE, /SMTP/);
  assert.match(t, /Schedule \(administrators only\)/);
  assert.doesNotMatch(t, /eligible/i);
  // Ask: optional, privacy mode on by default.
  assert.ok(t.includes(MASK));
  assert.doesNotMatch(t, /average speed of answer/i);
});

test('every page has its own title and description', () => {
  const pages = readdirSync(dist, { recursive: true }).filter((f) => f.endsWith('index.html')).map((f) => f.replaceAll('\\', '/'));
  const seen = { title: new Map(), description: new Map() };
  for (const p of pages) {
    const h = html(p);
    if (/<meta name="robots" content="noindex/.test(h)) continue;
    const title = decode(h.match(/<title>([^<]*)<\/title>/)[1]);
    const description = attr(h.match(/<meta name="description"[^>]*>/)[0], 'content');
    for (const [k, v] of Object.entries({ title, description })) {
      assert.ok(!seen[k].has(v), `${p} and ${seen[k].get(v)} share the ${k} "${v}"`);
      seen[k].set(v, p);
    }
  }
  assert.ok(seen.title.size >= 15, 'pages checked');
});

test('resources: guides end with an example and a next step; the index links the install guide and the security table', () => {
  const idx = html('resources/index.html');
  assert.match(idx, /href="\/docs\/install\/"/);
  assert.match(idx, /href="\/security\/#leaves"/);
  for (const p of ['/fortivoice-wallboard/', '/fortivoice-call-center-reporting/', '/product/']) assert.match(idx, new RegExp(`href="${p}"`), p);
  const guides = ['contact-center-kpis-explained', 'how-to-build-a-wallboard', 'what-to-report-on-a-call-queue'];
  for (const g of guides) {
    const body = html(`resources/${g}/index.html`).match(/<article[\s\S]*?<\/article>/)[0];
    assert.match(body, /<h2[^>]*>An example<\/h2>/, g);
    const tail = body.slice(body.indexOf('An example'));
    assert.match(tail, /sample/, `${g}: the example says its figures are sample data`);
    assert.match(tail, /href="\/(fortivoice-wallboard|fortivoice-call-center-reporting)\/"/, `${g}: links the product view`);
    assert.match(tail, /href="\/resources\/[a-z-]+\/"/, `${g}: next guide`);
  }
  for (const p of ['resources/index.html', ...guides.map((g) => `resources/${g}/index.html`)]) {
    assert.doesNotMatch(text(html(p)), /coming soon|to be announced|to be confirmed|\bTBA\b|\bTBD\b/i, p);
  }
});
