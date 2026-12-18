// C: turns one confirmed request into one Zoho Billing quote, or hands it to staff.
// Order (R3, section 4): claim the confirmation once and take a quote slot in the same D1 batch;
// reserve the business in D1; read every Zoho customer and match locally; create the customer;
// draft the quote with send=false and reference AMP-<request ID>; read it back and compare every
// figure; only then email it. The state is saved before each Zoho write and the returned ID after.
// A write whose answer is lost is looked up, never repeated; anything unclear goes to staff.
import { companyKey, emailDomain, easternDate, isFreeMail, COUNTRIES, type InvoiceRequest, type Price } from './invoice.ts';
import { takeSlot, type D1 } from './db.ts';
import { Zoho, Uncertain, Refused, type ZohoEnv, type ZohoQuote } from './zoho.ts';
import { yearlyQuote } from '../../src/lib/pricing.js';

export interface QuoteEnv extends ZohoEnv {
  ZOHO_PAYMENT_TERMS?: string;        // days; 30 by default (live stores "Net 30" as 29: set it to match)
  ZOHO_PAYMENT_TERMS_LABEL?: string;  // "Net 30" by default
}

export type Row = {
  id: string; org: string; status: string; reason: string | null; email: string; domain: string; company_key: string;
  data: string; agents: number; total_cents: number; zoho_customer_id: string | null; zoho_quote_id: string | null; zoho_quote_number: string | null;
  expires_at: number; updated_at: number;
};

export type Outcome =
  | { kind: 'sent'; quoteNumber: string }
  | { kind: 'staff'; reason: string; detail?: string }
  | { kind: 'busy' }
  | { kind: 'expired' }
  | { kind: 'invalid' };

export const QUOTE_NOTES = (agents: number) =>
  `${agents} agent seats. The agent quantity must match your FortiVoice call center agent license count. ` +
  'Payment terms: Net 30. After you accept this quote, your subscription starts and your registration code is emailed; the license runs for 30 days while the invoice is open. ' +
  'If the invoice is not paid within 30 days, the license ends and nothing is owed. Once it is paid, the license runs for the full year.';
export const QUOTE_TERMS =
  'Amplytx CC Studio is a brand of Amplifire, Inc. This quote is governed by the Amplytx CC Studio terms of service at https://amplytx.com/terms/.';

const ACTIVE = ['claimed', 'creating_customer', 'drafting', 'verifying', 'sending'];

async function setStatus(db: D1, id: string, status: string, extra: Record<string, string | null> = {}) {
  const cols = Object.keys(extra);
  const sql = `UPDATE quote_request SET status = ?, updated_at = ?${cols.map((c) => `, ${c} = ?`).join('')} WHERE id = ?`;
  await db.prepare(sql).bind(status, Date.now(), ...cols.map((c) => extra[c]), id).run();
}

/**
 * Claims a confirmation: exactly one caller turns a valid, unused, unexpired link into 'claimed',
 * and the quote slot is taken in the same batch only if this caller's claim landed.
 */
export async function claim(db: D1, id: string, tokenHash: string, day: string, cap: number): Promise<{ claimed: boolean; slot: boolean }> {
  const nonce = crypto.randomUUID();
  const now = Date.now();
  const res = await db.batch([
    db.prepare(`UPDATE quote_request SET status = 'claimed', claim = ?, updated_at = ? WHERE id = ? AND token_hash = ? AND status = 'pending' AND expires_at > ?`)
      .bind(nonce, now, id, tokenHash, now),
    db.prepare(
      `INSERT INTO counter (org, day, key, n)
       SELECT org, ?, 'quote', 1 FROM quote_request WHERE id = ? AND claim = ? AND ? > 0
       ON CONFLICT (org, day, key) DO UPDATE SET n = n + 1 WHERE n < ?`,
    ).bind(day, id, nonce, cap, cap),
  ]);
  return { claimed: res[0].meta.changes === 1, slot: res[1].meta.changes === 1 };
}

/** What a second click, or a click on an old link, should show. */
export function outcomeOf(row: Row | null, tokenOk: boolean): Outcome {
  if (!row || !tokenOk) return { kind: 'invalid' };
  if (row.status === 'sent') return { kind: 'sent', quoteNumber: row.zoho_quote_number ?? '' };
  if (row.status === 'staff') return { kind: 'staff', reason: row.reason ?? '' };
  if (row.status === 'pending' && row.expires_at <= Date.now()) return { kind: 'expired' };
  if (row.status === 'expired') return { kind: 'expired' };
  if (ACTIVE.includes(row.status)) return { kind: 'busy' };
  return { kind: 'invalid' };
}

/** Runs a claimed request to a sent quote or to staff. Never throws. */
export async function runClaimed(db: D1, env: QuoteEnv, row: Row, slot: boolean): Promise<Outcome> {
  const req = JSON.parse(row.data) as InvoiceRequest;
  const staff = async (reason: string, detail?: string): Promise<Outcome> => {
    await setStatus(db, row.id, 'staff', { reason: detail ? `${reason}: ${detail}`.slice(0, 500) : reason });
    return { kind: 'staff', reason, detail };
  };
  if (!slot) return staff('the daily limit of automatic quotes is reached');
  const price = priceFromAgents(req.agentsN, row.total_cents);
  if (!price) return staff('the website price changed between the request and its confirmation');

  // 1. Reserve the business in D1 before any Zoho call. A key already held by another request
  //    (an earlier automatic quote, or one being made now) sends this one to staff.
  const keys: [string, string][] = [['email', req.email], ['company', companyKey(req.company)]];
  if (!isFreeMail(req.email)) keys.push(['domain', emailDomain(req.email)]);
  const now = Date.now();
  await db.batch(keys.map(([k, v]) =>
    db.prepare('INSERT INTO reservation (org, kind, key, request_id, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (org, kind, key) DO NOTHING')
      .bind(row.org, k, v, row.id, now)));
  for (const [k, v] of keys) {
    const held = await db.prepare('SELECT request_id FROM reservation WHERE org = ? AND kind = ? AND key = ?').bind(row.org, k, v).first<{ request_id: string }>();
    if (held?.request_id !== row.id) return staff('an earlier website request used the same ' + k, `request ${held?.request_id ?? '?'}`);
  }

  let zoho: Zoho;
  try { zoho = new Zoho(env, db); } catch (e) { return staff('Zoho settings are not valid', String((e as Error).message)); }

  try {
    // 2. Existing customer? Read the whole list now (no daily index: Pages has no schedule, and at
    //    pilot volume a fresh complete read is both stricter and cheap, about 5 calls per 1,000 customers).
    const all = await zoho.allCustomers();
    if (!all) return staff('the Zoho customer list could not be read to its end');
    const domain = emailDomain(req.email);
    const free = isFreeMail(req.email);
    const ck = companyKey(req.company);
    const hit = all.find((c) =>
      c.email === req.email || (!free && c.email && emailDomain(c.email) === domain) || (ck && (companyKey(c.company) === ck || companyKey(c.display) === ck)));
    if (hit) return staff('this business may already be a customer', `Zoho customer ${hit.id} (${hit.display || hit.company}, ${hit.email || 'no email'})`);

    // 3. Create the customer, once.
    await setStatus(db, row.id, 'creating_customer');
    const [first, ...rest] = req.name.split(' ');
    let customerId: string;
    try {
      customerId = await zoho.createCustomer({
        display_name: req.company,
        company_name: req.company,
        first_name: first,
        last_name: rest.join(' ') || first,
        email: req.email,
        ...(req.phone ? { phone: req.phone } : {}),
        payment_terms: Number(env.ZOHO_PAYMENT_TERMS || '30'),
        payment_terms_label: env.ZOHO_PAYMENT_TERMS_LABEL || 'Net 30',
        billing_address: {
          attention: req.name, street: req.street, street2: req.street2, city: req.city, state: req.state, zip: req.zip,
          country: COUNTRIES[req.country] ?? req.country,
        },
        notes: `Created by the amplytx.com pay-by-invoice form, request ${row.id}.` + (req.techEmail ? ` Technical contact: ${req.techEmail}.` : ''),
      });
    } catch (e) {
      if (!(e instanceof Uncertain)) throw e;
      // The answer was lost: find the customer by its email in a fresh full list.
      const again = await zoho.allCustomers();
      const mine = again?.filter((c) => c.email === req.email) ?? [];
      if (mine.length !== 1) return staff('the customer may or may not have been created in Zoho', `request ${row.id}, ${req.email}`);
      customerId = mine[0].id;
    }
    await setStatus(db, row.id, 'drafting', { zoho_customer_id: customerId });

    // 4. Draft the quote, once.
    const ref = `AMP-${row.id}`;
    const expiry = easternDate(Date.now(), 30);
    let quote: { id: string; number: string };
    try {
      quote = await zoho.createQuote({
        customer_id: customerId,
        estimate_type: 'new_subscription',
        auto_collect: false,
        reference_number: ref,
        date: easternDate(Date.now()),
        expiry_date: expiry,
        line_items: [
          { item_id: env.ZOHO_PLAN_ITEM_ID, quantity: 1, rate: price.platformFeeCents / 100 },
          { item_id: env.ZOHO_SEAT_ITEM_ID, quantity: price.agents, rate: price.seatRateCents / 100 },
        ],
        notes: QUOTE_NOTES(price.agents),
        terms: QUOTE_TERMS,
      });
    } catch (e) {
      if (!(e instanceof Uncertain)) throw e;
      let found: Awaited<ReturnType<Zoho['quotesByReference']>> = [];
      for (let i = 0; i < 3 && found.length === 0; i++) {
        if (i) await new Promise((r) => setTimeout(r, 2000));
        found = await zoho.quotesByReference(ref);
      }
      const mine = found.filter((q) => q.customer_id === customerId);
      if (found.length !== 1 || mine.length !== 1) return staff('the quote may or may not have been drafted in Zoho', `reference ${ref}, ${found.length} found`);
      quote = { id: mine[0].estimate_id, number: mine[0].estimate_number };
    }
    await setStatus(db, row.id, 'verifying', { zoho_quote_id: quote.id, zoho_quote_number: quote.number });

    // 5. Read it back and compare every figure before anyone sees it.
    const q = await zoho.getQuote(quote.id);
    const problems = checkDraft(q, { customerId, ref, email: req.email, expiry, price, env });
    if (problems.length) return staff('the drafted quote did not match the website price (left unsent as a draft)', `${quote.number}: ${problems.join('; ')}`);

    // 6. Email it, once. Zoho's own quote email carries the link where the customer accepts.
    await setStatus(db, row.id, 'sending');
    try {
      await zoho.emailQuote(quote.id, req.email);
    } catch (e) {
      if (e instanceof Uncertain) return staff('the quote email may or may not have gone out (check the quote history before sending)', quote.number);
      throw e;
    }
    await setStatus(db, row.id, 'sent', { reason: null });
    return { kind: 'sent', quoteNumber: quote.number };
  } catch (e) {
    const err = e as Error;
    if (err instanceof Refused && (err.status === 429 || err.code === 44 || err.code === 45 || err.code === 1070)) {
      return staff('Zoho API limit reached', err.message);
    }
    return staff('Zoho refused a step', err.message);
  }
}

/** The price from the seats alone; null when it no longer equals the total stored with the request. */
export function priceFromAgents(agents: number, storedTotal: number): Price | null {
  const q = yearlyQuote({ agents });
  if (q.totalCents !== storedTotal) return null;
  return { agents, platformFeeCents: q.platformFeeCents, seatRateCents: q.seatYearlyRateCents, seatsCents: q.seatsCents, volumePercent: q.volumePercent, totalCents: q.totalCents };
}

const cents = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 100) : NaN);

/** Every difference between the draft Zoho made and what the website priced. Empty when it matches. */
export function checkDraft(q: ZohoQuote, want: { customerId: string; ref: string; email: string; expiry: string; price: Price; env: ZohoEnv }): string[] {
  const p: string[] = [];
  const { price, env } = want;
  if (q.status !== 'draft') p.push(`status ${q.status}`);
  if (String(q.customer_id) !== want.customerId) p.push('customer');
  if (q.reference_number !== want.ref) p.push('reference');
  if (q.estimate_type !== 'new_subscription') p.push(`type ${q.estimate_type}`);
  if (q.auto_collect !== false) p.push('auto collect is on');
  if (q.currency_code !== 'USD') p.push(`currency ${q.currency_code}`);
  if (q.expiry_date !== want.expiry) p.push(`expiry ${q.expiry_date}`);
  const lines = q.line_items ?? [];
  const plan = lines.filter((l) => String(l.item_id) === env.ZOHO_PLAN_ITEM_ID);
  const seat = lines.filter((l) => String(l.item_id) === env.ZOHO_SEAT_ITEM_ID);
  if (lines.length !== 2 || plan.length !== 1 || seat.length !== 1) p.push(`${lines.length} lines`);
  else {
    if (plan[0].quantity !== 1 || cents(plan[0].rate) !== price.platformFeeCents) p.push(`platform ${plan[0].quantity} x ${plan[0].rate}`);
    if (seat[0].quantity !== price.agents || cents(seat[0].rate) !== price.seatRateCents) p.push(`seats ${seat[0].quantity} x ${seat[0].rate}`);
    if (cents(seat[0].item_total) !== price.seatsCents) p.push(`seat total ${seat[0].item_total}`);
  }
  if (cents(q.tax_total) !== 0) p.push(`tax ${q.tax_total}`);
  if (q.discount_total && cents(q.discount_total) !== 0) p.push(`discount ${q.discount_total}`);
  if (q.adjustment && cents(q.adjustment) !== 0) p.push(`adjustment ${q.adjustment}`);
  if (cents(q.total) !== price.totalCents) p.push(`total ${q.total}`);
  const primary = (q.contact_persons_details ?? []).find((c) => c.is_primary_contact)?.email?.toLowerCase();
  if (primary && primary !== want.email) p.push('recipient');
  return p;
}

/** Requests stopped part way (the function was cut off): hand them to staff. Returns them for the alert. */
export async function rescueStuck(db: D1, now: number): Promise<Row[]> {
  const rows = await db.prepare(
    `SELECT * FROM quote_request WHERE status IN ('claimed', 'creating_customer', 'drafting', 'verifying', 'sending') AND updated_at < ? LIMIT 20`,
  ).bind(now - 15 * 60_000).all<Row>();
  const out: Row[] = [];
  for (const r of rows.results) {
    const u = await db.prepare(`UPDATE quote_request SET status = 'staff', reason = ?, updated_at = ? WHERE id = ? AND status = ?`)
      .bind(`stopped part way at ${r.status}; check Zoho before doing anything`, now, r.id, r.status).run();
    if (u.meta.changes === 1) out.push(r);
  }
  return out;
}

export { takeSlot };
