// Tests for src/lib/pricing.js. Run with `npm test` (node --test, no dependencies).
//
// tests/quotes.json is COPIED from the Fortivoice CC Studio repo,
// cloud/internal/pricing/testdata/quotes.json (the licensing service's golden vectors, written by
// `go test -run TestGolden -update` there). Re-copy it here whenever that file changes, so the
// website and the licensing service keep giving the same numbers. No sales tax is charged
// (owner decision 2026-12-13), so the copy here has the state/taxExempt/taxRateBasisPoints/taxCents
// fields stripped, the cases that differed only by tax removed, and totalCents equal to
// subtotalCents. Strip them the same way when re-copying, until the licensing service drops tax too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  yearlyQuote, volumePercent, seatYearlyRateCents, platformFeeCents, divRound, dollars, checkoutUrl, parseAgents, MAX_AGENTS,
} from '../src/lib/pricing.js';
import { parseRequest, priceFor } from '../functions/_shared/invoice.ts';

const golden = JSON.parse(readFileSync(new URL('./quotes.json', import.meta.url), 'utf8'));

test('golden vectors from the licensing service', () => {
  assert.ok(golden.length > 100, 'quotes.json has the golden cases');
  for (const c of golden) {
    const q = yearlyQuote({ agents: c.agents, reseller: c.reseller, standby: c.standby });
    const got = {
      volumePercent: q.volumePercent, seatYearlyRateCents: q.seatYearlyRateCents, platformFeeCents: q.platformFeeCents,
      seatsCents: q.seatsCents, standbyCents: q.standbyCents, subtotalCents: q.subtotalCents, totalCents: q.totalCents,
    };
    const want = {
      volumePercent: c.volumePercent, seatYearlyRateCents: c.seatYearlyRateCents, platformFeeCents: c.platformFeeCents,
      seatsCents: c.seatsCents, standbyCents: c.standbyCents, subtotalCents: c.subtotalCents, totalCents: c.totalCents,
    };
    assert.deepEqual(got, want, JSON.stringify(c));
  }
});

test('volume discount steps', () => {
  for (const [agents, want] of [[0, 0], [1, 0], [24, 0], [25, 1], [49, 1], [50, 2], [100, 4], [499, 19], [500, 20], [520, 20], [10_000, 20], [-5, 0]]) {
    assert.equal(volumePercent(agents), want, `agents ${agents}`);
  }
});

test('owner examples', () => {
  // 100 agents = 4% off all 100 seats; the platform fee is not discounted.
  const q = yearlyQuote({ agents: 100 });
  assert.equal(q.seatYearlyRateCents, 3456);
  assert.equal(q.seatsCents, 345_600);
  assert.equal(q.platformFeeCents, 250_000);
  assert.equal(q.subtotalCents, 595_600);
  // Standby doubles the subtotal.
  assert.equal(yearlyQuote({ agents: 100, standby: true }).subtotalCents, 2 * 595_600);
  // No sales tax: the total is the subtotal.
  assert.equal(q.totalCents, q.subtotalCents);
  // 520 agents = 20%.
  assert.equal(yearlyQuote({ agents: 520 }).volumePercent, 20);
  assert.equal(platformFeeCents(30), 175_000);
  assert.equal(seatYearlyRateCents(1, 0), 3600);
});

test('rejects bad input', () => {
  for (const agents of [0, -1, 1.5, 100_001, Number.NaN]) {
    assert.throws(() => yearlyQuote({ agents }), RangeError, `agents ${agents}`);
  }
  assert.throws(() => yearlyQuote({ agents: 10, reseller: 15 }), RangeError);
});

test('rounding is half away from zero', () => {
  assert.equal(divRound(5, 10), 1);
  assert.equal(divRound(4, 10), 0);
  assert.equal(divRound(-5, 10), -1);
  assert.equal(divRound(15, -10), -2);
});

test('dollars', () => {
  assert.equal(dollars(0), '$0.00');
  assert.equal(dollars(253_600), '$2,536.00');
  assert.equal(dollars(123_456_789), '$1,234,567.89');
  assert.equal(dollars(-5), '-$0.05');
});

const cfg = {
  baseUrl: 'https://billing.example.com/subscribe/abc123',
  planCode: 'ccs-platform', seatAddonCode: 'ccs-agent-seat',
  seatCodeParam: 'addon_code[0]', seatQuantityParam: 'addon_quantity[0]',
};

test('checkout URL carries the plan and seats, one appliance only', () => {
  const u = new URL(checkoutUrl(cfg, { agents: 120 }));
  assert.equal(u.origin + u.pathname, 'https://billing.example.com/subscribe/abc123/ccs-platform');
  assert.equal(u.searchParams.get('addon_code[0]'), 'ccs-agent-seat');
  assert.equal(u.searchParams.get('addon_quantity[0]'), '120');
  assert.equal([...u.searchParams.keys()].length, 2);
  // A standby flag, if a caller still passes one, adds nothing (standby is not sold yet).
  assert.equal(checkoutUrl(cfg, /** @type {any} */ ({ agents: 7, standby: true })), checkoutUrl(cfg, { agents: 7 }));
});

test('checkout URL encodes values and refuses bad agent counts', () => {
  const u = checkoutUrl({ ...cfg, planCode: 'a b/c?', seatAddonCode: 'x&y=z' }, { agents: 3 });
  assert.ok(u.includes('/a%20b%2Fc%3F?'), u);
  assert.equal(new URL(u).searchParams.get('addon_code[0]'), 'x&y=z');
  assert.throws(() => checkoutUrl(cfg, { agents: 0 }), RangeError);
});

// ---------- W3 QA table (owner decision D8, 2026-12-18: keep the all-seat discount) ----------
// The volume step applies to every seat, so from 100 agents each 25-seat step makes the total
// fall; below 100 it still rises. These are the figures /pricing/ shows.

const total = (agents) => dollars(yearlyQuote({ agents }).subtotalCents);
const step = (from, to) => dollars(yearlyQuote({ agents: to }).subtotalCents - yearlyQuote({ agents: from }).subtotalCents);

test('QA table: one seat and the 25-seat steps', () => {
  assert.equal(total(1), '$2,536.00');
  const rows = [
    // [from, to, total before, total after, change]
    [24, 25, '$3,364.00', '$3,391.00', '$27.00'],
    [49, 50, '$4,246.36', '$4,264.00', '$17.64'],
    [50, 100, '$4,264.00', '$5,956.00', '$1,692.00'],
    [99, 100, '$5,957.08', '$5,956.00', '-$1.08'],
    [124, 125, '$6,785.44', '$6,775.00', '-$10.44'],
    [499, 500, '$17,050.84', '$16,900.00', '-$150.84'],
  ];
  for (const [from, to, before, after, change] of rows) {
    assert.equal(total(from), before, `${from} agents`);
    assert.equal(total(to), after, `${to} agents`);
    assert.equal(step(from, to), change, `${from} -> ${to}`);
  }
});

test('QA table: below 100 a step raises the total, from 100 to 500 every step lowers it', () => {
  for (let n = 25; n <= 500; n += 25) {
    const d = yearlyQuote({ agents: n }).subtotalCents - yearlyQuote({ agents: n - 1 }).subtotalCents;
    if (n < 100) assert.ok(d > 0, `${n - 1} -> ${n}: ${d}`);
    else assert.ok(d < 0, `${n - 1} -> ${n}: ${d}`);
  }
  // Past the 20% cap the price rises seat by seat again.
  assert.equal(step(500, 501), '$28.80');
});

test('QA table: 100,000 agents accepted, 100,001 refused', () => {
  assert.equal(MAX_AGENTS, 100_000);
  assert.equal(total(100_000), '$2,882,500.00');
  assert.throws(() => yearlyQuote({ agents: 100_001 }), RangeError);
  assert.equal(parseAgents('100000'), 100_000);
  assert.equal(parseAgents('100001'), null);
});

test('parseAgents takes only a whole number from 1 to MAX_AGENTS', () => {
  for (const [raw, want] of [['1', 1], ['50', 50], [' 25 ', 25], ['007', 7], ['100000', 100_000]]) {
    assert.equal(parseAgents(raw), want, JSON.stringify(raw));
  }
  for (const raw of ['', ' ', '0', '000', '-1', '+5', '1.5', '1.0', '1e3', '0x10', '100001', '1000000', '5 agents', '5,000', 'NaN', null, undefined, 5, ['5']]) {
    assert.equal(parseAgents(raw), null, JSON.stringify(raw));
  }
});

test('the /buy/invoice server price equals the pricing page price', () => {
  const form = (agents) => {
    const f = new FormData();
    const v = {
      name: 'Pat Example', email: 'pat@acme-widgets.com', company: 'Acme Widgets, Inc.', street: '1 Main St',
      city: 'Atlanta', state: 'GA', zip: '30301', country: 'US', agents: String(agents), seatsMatch: 'yes',
    };
    for (const [k, x] of Object.entries(v)) f.set(k, x);
    return f;
  };
  for (const agents of [1, 25, 50, 99, 100, 500, 501]) {
    const r = parseRequest(form(agents));
    assert.ok(r.ok, `${agents}: ${JSON.stringify(r)}`);
    const server = priceFor(r.req);
    const page = yearlyQuote({ agents });
    assert.equal(server.totalCents, page.subtotalCents, `${agents} agents`);
    assert.equal(server.seatRateCents, page.seatYearlyRateCents, `${agents} agents`);
  }
});
