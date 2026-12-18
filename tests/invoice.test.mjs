// Tests for the "Pay by invoice" functions (functions/_shared/*.ts, functions/api/invoice-*.ts).
// Run with `npm test`. Node runs the TypeScript directly (type stripping); D1 is stood in for by
// node:sqlite with the real migration, and Zoho, ZeptoMail and Turnstile by a fake fetch.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { parseRequest, isFreeMail, companyKey, staffReason, policyFrom, priceFor, easternDate, sha256Hex } from '../functions/_shared/invoice.ts';
import { takeSlot } from '../functions/_shared/db.ts';
import { claim, runClaimed, checkDraft, outcomeOf, rescueStuck } from '../functions/_shared/quote.ts';
import { onRequestPost as submit } from '../functions/api/invoice-request.ts';
import { onRequestPost as confirm } from '../functions/api/invoice-confirm.ts';

const schema = readFileSync(new URL('../migrations/0001_quote_automation.sql', import.meta.url), 'utf8');

/** D1 stand-in on node:sqlite; batch runs in one transaction like D1. */
function memoryD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const stmt = (sql, params = []) => ({
    bind: (...v) => stmt(sql, v),
    exec: () => db.prepare(sql).run(...params),
    run: async () => ({ results: [], meta: { changes: Number(db.prepare(sql).run(...params).changes) } }),
    first: async () => db.prepare(sql).get(...params) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...params), meta: { changes: 0 } }),
  });
  return {
    raw: db,
    prepare: (sql) => stmt(sql),
    batch: async (stmts) => {
      db.exec('BEGIN');
      try {
        const out = stmts.map((s) => ({ results: [], meta: { changes: Number(s.exec().changes) } }));
        db.exec('COMMIT');
        return out;
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}

const goodForm = (over = {}) => {
  const f = new FormData();
  const v = {
    name: 'Pat Example', email: 'pat@acme-widgets.com', phone: '+1 404 555 0100', company: 'Acme Widgets, Inc.',
    street: '1 Main St', street2: '', city: 'Atlanta', state: 'GA', zip: '30301', country: 'US', agents: '30',
    po: '', techEmail: '', notes: '', seatsMatch: 'yes', 'cf-turnstile-response': 'ok-token', ...over,
  };
  for (const [k, x] of Object.entries(v)) if (x !== undefined) f.set(k, x);
  return f;
};

// ---------- pure checks ----------

test('parseRequest accepts a good form and prices from seats only', () => {
  const f = goodForm({ total: '1', price: '1', discount: '99' });
  const r = parseRequest(f);
  assert.ok(r.ok);
  assert.equal(r.req.agentsN, 30);
  assert.equal(r.req.email, 'pat@acme-widgets.com');
  const p = priceFor(r.req);
  assert.equal(p.totalCents, 356_920); // QT-000002/3 in Beta: $3,569.20
  assert.equal(p.seatRateCents, 3564);
});

test('parseRequest refuses bad input', () => {
  const bad = [
    { agents: '0' }, { agents: '1.5' }, { agents: '-3' }, { agents: '100001' }, { agents: '3e2' },
    { email: 'not-an-email' }, { email: 'a@b' }, { country: 'XX' }, { seatsMatch: undefined },
    { name: 'Pat‮evil' }, { company: 'Acme\u0007' }, { company: 'Visit https://evil.example' }, { street: '<b>1 Main</b>' },
    { name: '' }, { company: '!!!' }, { phone: 'call me maybe' }, { company: 'x'.repeat(161) },
  ];
  for (const over of bad) {
    const f = goodForm(over);
    if (over.seatsMatch === undefined && 'seatsMatch' in over) f.delete('seatsMatch');
    assert.equal(parseRequest(f).ok, false, JSON.stringify(over));
  }
});

test('international names and addresses are accepted', () => {
  const r = parseRequest(goodForm({ name: 'José Ñúñez-O\'Brien', company: 'Société Générale Ltée', city: 'Montréal', country: 'CA', zip: 'H2X 1Y4' }));
  assert.ok(r.ok, JSON.stringify(r));
});

test('free mail and company keys', () => {
  for (const e of ['a@gmail.com', 'a@yahoo.co.uk', 'a@outlook.de', 'a@mailinator.com', 'a@proton.me']) assert.ok(isFreeMail(e), e);
  for (const e of ['a@acme.com', 'a@mail.acme.com']) assert.ok(!isFreeMail(e), e);
  assert.equal(companyKey('Acme Widgets, Inc.'), 'acme widgets');
  assert.equal(companyKey('ACME WIDGETS LLC'), 'acme widgets');
  assert.equal(companyKey('The Acme Widgets Company'), 'acme widgets');
  assert.equal(companyKey('Société Générale'), 'societe generale');
  assert.equal(companyKey('A & B Co'), 'a and b');
});

test('staff routing rules', () => {
  const pol = policyFrom({});
  const req = (over) => parseRequest(goodForm(over)).req;
  assert.equal(staffReason(req({}), pol), null);
  assert.match(staffReason(req({ agents: '101' }), pol), /more than 100/);
  assert.equal(staffReason(req({ agents: '100' }), pol), null);
  assert.match(staffReason(req({ country: 'CA' }), pol), /country CA/);
  assert.match(staffReason(req({ email: 'pat@gmail.com' }), pol), /free/);
  assert.match(staffReason(req({ notes: 'call me' }), pol), /notes/);
  assert.match(staffReason(req({ po: 'PO-1' }), pol), /purchase order/);
  assert.equal(staffReason(req({ country: 'CA' }), policyFrom({ QUOTE_COUNTRIES: 'US,CA' })), null);
  assert.equal(policyFrom({ QUOTE_DAILY_CAP: 'abc' }).dailyCap, 5);
});

test('seat-count boundaries are priced to the cent', () => {
  // Same totals as the licensing service's golden vectors (tests/quotes.json). Note 100 agents
  // cost less than 99: the 4% step applies to every seat.
  const want = { 24: 336_400, 25: 339_100, 49: 424_636, 50: 426_400, 74: 511_072, 75: 511_900, 99: 595_708, 100: 595_600, 101: 599_056 };
  for (const [a, cents] of Object.entries(want)) {
    assert.equal(priceFor(parseRequest(goodForm({ agents: a })).req).totalCents, cents, `agents ${a}`);
  }
});

// ---------- D1 conditions ----------

test('the last daily slot goes to exactly one caller', async () => {
  const db = memoryD1();
  const got = await Promise.all(Array.from({ length: 6 }, () => takeSlot(db, 'o', '2026-12-18', 'quote', 5)));
  assert.equal(got.filter(Boolean).length, 5);
  assert.equal(await takeSlot(db, 'o', '2026-12-18', 'quote', 0), false);
});

async function pendingRow(db, { id = 'aaaaaaaaaaaaaaaa', token = 'T'.repeat(43), email = 'pat@acme-widgets.com', company = 'Acme Widgets, Inc.', agents = 30, expires = Date.now() + 86_400_000 } = {}) {
  const req = parseRequest(goodForm({ email, company, agents: String(agents) })).req;
  const price = priceFor(req);
  db.raw.prepare(`INSERT INTO quote_request (id, org, created_at, updated_at, expires_at, token_hash, status, email, domain, company_key, data, agents, total_cents, pricing_version)
    VALUES (?, 'org1', 0, 0, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, 'v')`).run(id, expires, await sha256Hex(token), email, email.split('@')[1], companyKey(company), JSON.stringify(req), agents, price.totalCents);
  return { id, token };
}

test('a confirmation is claimed once; repeat clicks and wrong tokens claim nothing', async () => {
  const db = memoryD1();
  const { id, token } = await pendingRow(db);
  const h = await sha256Hex(token);
  const a = await claim(db, id, h, 'd', 5);
  const b = await claim(db, id, h, 'd', 5);
  assert.deepEqual(a, { claimed: true, slot: true });
  assert.deepEqual(b, { claimed: false, slot: false });
  assert.equal(db.raw.prepare(`SELECT n FROM counter WHERE key = 'quote'`).get().n, 1, 'the repeat click took no slot');
  const { id: id2 } = await pendingRow(db, { id: 'bbbbbbbbbbbbbbbb', token: 'U'.repeat(43), email: 'x@other.com', company: 'Other' });
  assert.deepEqual(await claim(db, id2, h, 'd', 5), { claimed: false, slot: false }, 'wrong token');
});

test('an expired link cannot be claimed and shows as expired', async () => {
  const db = memoryD1();
  const { id, token } = await pendingRow(db, { expires: Date.now() - 1 });
  const h = await sha256Hex(token);
  assert.equal((await claim(db, id, h, 'd', 5)).claimed, false);
  const row = db.raw.prepare('SELECT * FROM quote_request WHERE id = ?').get(id);
  assert.equal(outcomeOf(row, true).kind, 'expired');
  assert.equal(outcomeOf(row, false).kind, 'invalid');
});

test('two confirmations racing for the last quote slot: one gets it', async () => {
  const db = memoryD1();
  db.raw.prepare(`INSERT INTO counter VALUES ('org1', 'd', 'quote', 4)`).run();
  const r1 = await pendingRow(db);
  const r2 = await pendingRow(db, { id: 'bbbbbbbbbbbbbbbb', token: 'U'.repeat(43), email: 'x@other.com', company: 'Other' });
  const [a, b] = await Promise.all([claim(db, r1.id, await sha256Hex(r1.token), 'd', 5), claim(db, r2.id, await sha256Hex(r2.token), 'd', 5)]);
  assert.ok(a.claimed && b.claimed);
  assert.equal([a.slot, b.slot].filter(Boolean).length, 1);
});

// ---------- the Zoho flow with a fake Zoho ----------

const ZENV = {
  ZOHO_ORG_ID: 'org1', ZOHO_CLIENT_ID: 'cid', ZOHO_CLIENT_SECRET: 'csec', ZOHO_REFRESH_TOKEN: 'rt',
  ZOHO_API_BASE: 'https://zoho.test/billing/v1', ZOHO_ACCOUNTS_URL: 'https://accounts.zoho.test',
  ZOHO_PLAN_ITEM_ID: 'plan1', ZOHO_SEAT_ITEM_ID: 'seat1',
};

/** Fake Zoho Billing, ZeptoMail and Turnstile. */
function fakeWorld(opts = {}) {
  const w = {
    customers: opts.customers ?? [{ customer_id: 'c-old', email: 'someone@elsewhere.com', company_name: 'Elsewhere', display_name: 'Elsewhere' }],
    quotes: [], calls: [], mails: [], tokens: 0, emailed: [],
    pageSize: opts.pageSize ?? 200,
  };
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    const method = init.method ?? 'GET';
    w.calls.push(`${method} ${u.pathname}`);
    if (u.hostname === 'challenges.cloudflare.com') return json(200, { success: opts.turnstile !== false, hostname: 'amplytx.com', action: 'invoice_request' });
    if (u.hostname === 'api.zeptomail.com') { w.mails.push(JSON.parse(init.body)); return json(opts.mailFails ? 500 : 201, {}); }
    if (u.hostname === 'accounts.zoho.test') { w.tokens++; return json(200, { access_token: `tok${w.tokens}`, expires_in: 3600 }); }
    assert.equal(u.hostname, 'zoho.test');
    const p = u.pathname.replace('/billing/v1', '');
    if (method === 'GET' && p === '/customers') {
      if (opts.customersFail) return json(500, { code: 1, message: 'boom' });
      const page = Number(u.searchParams.get('page'));
      const slice = w.customers.slice((page - 1) * w.pageSize, page * w.pageSize);
      return json(200, { code: 0, customers: slice, page_context: { page, has_more_page: opts.endlessPages ? true : page * w.pageSize < w.customers.length } });
    }
    if (method === 'POST' && p === '/customers') {
      const b = JSON.parse(init.body);
      const id = `c${w.customers.length + 1}`;
      w.customers.push({ customer_id: id, email: b.email, company_name: b.company_name, display_name: b.display_name });
      if (opts.loseCustomerAnswer) throw new TypeError('network lost');
      return json(201, { code: 0, customer: { customer_id: id } });
    }
    if (method === 'POST' && p === '/estimates') {
      assert.equal(u.searchParams.get('send'), 'false');
      const b = JSON.parse(init.body);
      const id = `q${w.quotes.length + 1}`;
      const lines = b.line_items.map((l) => ({ ...l, item_total: Math.round(l.rate * l.quantity * 100) / 100 }));
      if (opts.tamper) lines[1].rate = 35;
      const total = lines.reduce((s, l) => s + Math.round(l.rate * l.quantity * 100), 0) / 100;
      const cust = w.customers.find((c) => c.customer_id === b.customer_id);
      w.quotes.push({ estimate_id: id, estimate_number: `QT-${100 + w.quotes.length}`, status: 'draft', customer_id: b.customer_id, reference_number: b.reference_number,
        estimate_type: b.estimate_type, auto_collect: b.auto_collect, currency_code: 'USD', total, sub_total: total, tax_total: 0, discount_total: 0, adjustment: 0,
        expiry_date: b.expiry_date, line_items: lines, contact_persons_details: [{ email: cust?.email, is_primary_contact: true }] });
      if (opts.loseQuoteAnswer) return json(502, { code: 1 });
      return json(201, { code: 0, estimate: { estimate_id: id, estimate_number: w.quotes.at(-1).estimate_number } });
    }
    if (method === 'GET' && p === '/estimates') {
      const ref = u.searchParams.get('reference_number');
      return json(200, { code: 0, estimates: w.quotes.filter((q) => q.reference_number === ref) });
    }
    const m = p.match(/^\/estimates\/([^/]+)(\/email)?$/);
    if (m && method === 'GET') return json(200, { code: 0, estimate: w.quotes.find((q) => q.estimate_id === m[1]) });
    if (m && m[2] && method === 'POST') { w.emailed.push({ id: m[1], ...JSON.parse(init.body) }); return json(200, { code: 0, message: 'sent' }); }
    if (method === 'POST' && /\/(accept|approve|status)/.test(p)) throw new Error(`the website must never call ${p}`);
    return json(404, { code: 1 });
  };
  return w;
}

async function claimedRow(db, over) {
  const r = await pendingRow(db, over);
  const c = await claim(db, r.id, await sha256Hex(r.token), 'd', 5);
  return { row: db.raw.prepare('SELECT * FROM quote_request WHERE id = ?').get(r.id), slot: c.slot };
}

test('a clean request becomes one verified, emailed draft quote', async () => {
  const db = memoryD1();
  const w = fakeWorld();
  const { row, slot } = await claimedRow(db);
  const out = await runClaimed(db, ZENV, row, slot);
  assert.equal(out.kind, 'sent', JSON.stringify(out));
  assert.equal(w.quotes.length, 1);
  const q = w.quotes[0];
  assert.equal(q.reference_number, `AMP-${row.id}`);
  assert.equal(q.estimate_type, 'new_subscription');
  assert.equal(q.auto_collect, false);
  assert.equal(q.total, 3569.2);
  assert.equal(q.expiry_date, easternDate(Date.now(), 30));
  assert.deepEqual(w.emailed.map((e) => e.to_mail_ids), [['pat@acme-widgets.com']]);
  assert.equal(w.tokens, 1, 'one token for the whole flow');
  const after = db.raw.prepare('SELECT status, zoho_customer_id, zoho_quote_id, zoho_quote_number FROM quote_request').get();
  assert.deepEqual({ ...after }, { status: 'sent', zoho_customer_id: 'c2', zoho_quote_id: 'q1', zoho_quote_number: 'QT-100' });
});

test('an existing customer (email, domain or company) goes to staff and nothing is written', async () => {
  for (const existing of [
    { customer_id: 'c9', email: 'pat@acme-widgets.com', company_name: 'Whatever', display_name: 'Whatever' },
    { customer_id: 'c9', email: 'boss@acme-widgets.com', company_name: 'Whatever', display_name: 'Whatever' },
    { customer_id: 'c9', email: 'x@y.com', company_name: 'ACME WIDGETS LLC', display_name: 'Acme' },
  ]) {
    const db = memoryD1();
    const w = fakeWorld({ customers: [existing] });
    const { row, slot } = await claimedRow(db);
    const out = await runClaimed(db, ZENV, row, slot);
    assert.equal(out.kind, 'staff');
    assert.match(out.reason, /already be a customer/);
    assert.ok(!w.calls.some((c) => c.startsWith('POST /billing')), 'no Zoho write');
  }
});

test('the customer list is read to its end across pages, or the request goes to staff', async () => {
  const many = Array.from({ length: 450 }, (_, i) => ({ customer_id: `c${i}`, email: `u${i}@corp${i}.com`, company_name: `Corp ${i}`, display_name: `Corp ${i}` }));
  many[420] = { customer_id: 'late', email: 'pat@acme-widgets.com', company_name: 'x', display_name: 'x' };
  let db = memoryD1(); fakeWorld({ customers: many });
  let { row, slot } = await claimedRow(db);
  assert.equal((await runClaimed(db, ZENV, row, slot)).kind, 'staff', 'match on page 3 found');

  db = memoryD1(); fakeWorld({ endlessPages: true });
  ({ row, slot } = await claimedRow(db));
  const out = await runClaimed(db, ZENV, row, slot);
  assert.equal(out.kind, 'staff');
  assert.match(out.reason, /could not be read to its end/);

  db = memoryD1(); fakeWorld({ customersFail: true });
  ({ row, slot } = await claimedRow(db));
  assert.equal((await runClaimed(db, ZENV, row, slot)).kind, 'staff');
});

test('a second request from the same business goes to staff (D1 reservation)', async () => {
  const db = memoryD1();
  fakeWorld();
  const first = await claimedRow(db);
  assert.equal((await runClaimed(db, ZENV, first.row, first.slot)).kind, 'sent');
  const second = await claimedRow(db, { id: 'bbbbbbbbbbbbbbbb', token: 'U'.repeat(43), email: 'sam@acme-widgets.com', company: 'Acme Widgets Inc' });
  const out = await runClaimed(db, ZENV, second.row, second.slot);
  assert.equal(out.kind, 'staff');
  assert.match(out.reason, /earlier website request/);
});

test('no slot: staff, and no Zoho call at all', async () => {
  const db = memoryD1();
  const w = fakeWorld();
  const { row } = await claimedRow(db);
  const out = await runClaimed(db, ZENV, row, false);
  assert.match(out.reason, /daily limit/);
  assert.equal(w.calls.length, 0);
});

test('a lost quote answer is recovered by reference, never by a second create', async () => {
  const db = memoryD1();
  const w = fakeWorld({ loseQuoteAnswer: true });
  const { row, slot } = await claimedRow(db);
  const out = await runClaimed(db, ZENV, row, slot);
  assert.equal(out.kind, 'sent', JSON.stringify(out));
  assert.equal(w.calls.filter((c) => c === 'POST /billing/v1/estimates').length, 1);
  assert.equal(w.quotes.length, 1);
});

test('a lost customer answer is recovered by email, never by a second create', async () => {
  const db = memoryD1();
  const w = fakeWorld({ loseCustomerAnswer: true });
  const { row, slot } = await claimedRow(db);
  const out = await runClaimed(db, ZENV, row, slot);
  assert.equal(out.kind, 'sent', JSON.stringify(out));
  assert.equal(w.calls.filter((c) => c === 'POST /billing/v1/customers').length, 1);
});

test('a draft that differs from the website price stays unsent and goes to staff', async () => {
  const db = memoryD1();
  const w = fakeWorld({ tamper: true });
  const { row, slot } = await claimedRow(db);
  const out = await runClaimed(db, ZENV, row, slot);
  assert.equal(out.kind, 'staff');
  assert.match(out.detail, /seats 30 x 35/);
  assert.equal(w.emailed.length, 0);
});

test('checkDraft matches the real Beta quote QT-000003', () => {
  const beta = JSON.parse(readFileSync(new URL('./fixtures/beta-qt-000003.json', import.meta.url), 'utf8'));
  const price = priceFor(parseRequest(goodForm()).req);
  const env = { ZOHO_PLAN_ITEM_ID: '120129000000133010', ZOHO_SEAT_ITEM_ID: '120129000000133018' };
  assert.deepEqual(checkDraft(beta, { customerId: '120129000000144288', ref: 'QA quote-automation', email: 'qa-quote-automation@example.com', expiry: '2027-01-16', price, env }), []);
  assert.deepEqual(checkDraft({ ...beta, tax_total: 7 }, { customerId: '120129000000144288', ref: 'QA quote-automation', email: 'qa-quote-automation@example.com', expiry: '2027-01-16', price, env }), ['tax 7']);
});

test('requests stopped part way are handed to staff once', async () => {
  const db = memoryD1();
  const { id } = await pendingRow(db);
  db.raw.prepare(`UPDATE quote_request SET status = 'drafting', updated_at = ? WHERE id = ?`).run(Date.now() - 20 * 60_000, id);
  assert.equal((await rescueStuck(db, Date.now())).length, 1);
  assert.equal((await rescueStuck(db, Date.now())).length, 0);
  assert.equal(db.raw.prepare('SELECT status FROM quote_request').get().status, 'staff');
});

// ---------- the endpoints ----------

const post = (path, form, headers = {}) => new Request(`https://amplytx.com${path}`, { method: 'POST', body: form, headers: { origin: 'https://amplytx.com', 'cf-connecting-ip': '203.0.113.9', ...headers } });
const ctx = (request, env) => ({ request, env, waitUntil: () => {} });
const BASE_ENV = { TURNSTILE_SECRET: 'sec', ZEPTOMAIL_TOKEN: 'zm' };

test('A: with automation off, a valid request is emailed to staff with the server price', async () => {
  const w = fakeWorld();
  const r = await submit(ctx(post('/api/invoice-request', goodForm({ notes: 'hello' })), BASE_ENV));
  assert.equal(r.status, 303);
  assert.match(r.headers.get('location'), /sent=staff/);
  assert.equal(w.mails.length, 1);
  const m = w.mails[0];
  assert.equal(m.to[0].email_address.address, 'support@amplifiresolutions.com');
  assert.match(m.textbody, /Total per year: \$3,569\.20/);
  assert.match(m.textbody, /automatic quotes are off/);
  assert.equal(m.reply_to[0].address, 'pat@acme-widgets.com');
});

test('A: staff email failure is not reported as sent; Turnstile failure is refused', async () => {
  fakeWorld({ mailFails: true });
  assert.equal((await submit(ctx(post('/api/invoice-request', goodForm()), BASE_ENV))).status, 502);
  fakeWorld({ turnstile: false });
  assert.equal((await submit(ctx(post('/api/invoice-request', goodForm()), BASE_ENV))).status, 400);
  fakeWorld();
  assert.equal((await submit(ctx(post('/api/invoice-request', goodForm()), { ZEPTOMAIL_TOKEN: 'zm' }))).status, 400, 'no Turnstile secret: refused');
});

test('C end to end: submit, confirm once, quote sent; second click shows the same result', async () => {
  const db = memoryD1();
  const w = fakeWorld();
  const env = { ...BASE_ENV, ...ZENV, DB: db, QUOTE_AUTOMATION: 'on' };
  const r = await submit(ctx(post('/api/invoice-request', goodForm()), env));
  assert.match(r.headers.get('location'), /sent=confirm/);
  const mail = w.mails.find((m) => m.to[0].email_address.address === 'pat@acme-widgets.com');
  const link = mail.textbody.match(/https:\/\/amplytx\.com\/buy\/invoice-confirm#r=([0-9a-z]{16})&t=([A-Za-z0-9_-]{43})/);
  assert.ok(link, 'confirmation link in the email');
  const f = () => { const x = new FormData(); x.set('r', link[1]); x.set('t', link[2]); return x; };
  assert.equal((await confirm(ctx(post('/api/invoice-confirm', f(), { origin: 'https://evil.example' }), env))).status, 403);
  assert.equal((await confirm(ctx(post('/api/invoice-confirm', f(), { origin: 'null', 'sec-fetch-site': 'cross-site' }), env))).status, 403);
  const c1 = await confirm(ctx(post('/api/invoice-confirm', f()), env));
  assert.match(c1.headers.get('location'), /s=sent&q=QT-100/);
  const c2 = await confirm(ctx(post('/api/invoice-confirm', f()), env));
  assert.match(c2.headers.get('location'), /s=sent&q=QT-100/);
  assert.equal(w.quotes.length, 1);
  assert.ok(w.mails.some((m) => /Automatic quote QT-100 sent/.test(m.subject)), 'staff told');
});

test('C: a second submission replaces the earlier link', async () => {
  const db = memoryD1();
  const w = fakeWorld();
  const env = { ...BASE_ENV, ...ZENV, DB: db, QUOTE_AUTOMATION: 'on' };
  await submit(ctx(post('/api/invoice-request', goodForm()), env));
  await submit(ctx(post('/api/invoice-request', goodForm()), env));
  const links = w.mails.map((m) => m.textbody.match(/#r=([0-9a-z]{16})&t=([A-Za-z0-9_-]{43})/)).filter(Boolean);
  assert.equal(links.length, 2);
  assert.equal(links[0][1], links[1][1], 'same request');
  const f = (l) => { const x = new FormData(); x.set('r', l[1]); x.set('t', l[2]); return x; };
  assert.match((await confirm(ctx(post('/api/invoice-confirm', f(links[0])), env))).headers.get('location'), /s=invalid/);
  assert.match((await confirm(ctx(post('/api/invoice-confirm', f(links[1])), env))).headers.get('location'), /s=sent/);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM quote_request').get().n, 1);
});

test('C off switch: a link confirmed after C is turned off goes to staff', async () => {
  const db = memoryD1();
  const w = fakeWorld();
  const env = { ...BASE_ENV, ...ZENV, DB: db, QUOTE_AUTOMATION: 'on' };
  await submit(ctx(post('/api/invoice-request', goodForm()), env));
  const l = w.mails[0].textbody.match(/#r=([0-9a-z]{16})&t=([A-Za-z0-9_-]{43})/);
  const f = new FormData(); f.set('r', l[1]); f.set('t', l[2]);
  const r = await confirm(ctx(post('/api/invoice-confirm', f), { ...env, QUOTE_AUTOMATION: 'off' }));
  assert.match(r.headers.get('location'), /s=staff/);
  assert.equal(w.quotes.length, 0);
  assert.ok(w.mails.some((m) => /quote needed from staff/.test(m.subject)));
});

test('C: free mail, notes or too many seats skip the confirmation and go straight to staff', async () => {
  for (const over of [{ email: 'pat@gmail.com' }, { notes: 'x' }, { agents: '250' }]) {
    const db = memoryD1();
    const w = fakeWorld();
    const env = { ...BASE_ENV, ...ZENV, DB: db, QUOTE_AUTOMATION: 'on' };
    const r = await submit(ctx(post('/api/invoice-request', goodForm(over)), env));
    assert.match(r.headers.get('location'), /sent=staff/, JSON.stringify(over));
    assert.equal(w.mails.length, 1);
    assert.equal(w.mails[0].to[0].email_address.address, 'support@amplifiresolutions.com');
  }
});

test('C: rate limits per address', async () => {
  const db = memoryD1();
  fakeWorld();
  const env = { ...BASE_ENV, ...ZENV, DB: db, QUOTE_AUTOMATION: 'on' };
  const codes = [];
  for (let i = 0; i < 4; i++) codes.push((await submit(ctx(post('/api/invoice-request', goodForm()), env))).status);
  assert.deepEqual(codes, [303, 303, 303, 429]);
});
