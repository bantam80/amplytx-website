// Tests for src/lib/pricing.js. Run with `npm test` (node --test, no dependencies).
//
// tests/quotes.json is COPIED from the Fortivoice CC Studio repo,
// cloud/internal/pricing/testdata/quotes.json (the licensing service's golden vectors, written by
// `go test -run TestGolden -update` there). Re-copy it here whenever that file changes, so the
// website and the licensing service keep giving the same numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  yearlyQuote, volumePercent, seatYearlyRateCents, platformFeeCents, taxable, divRound, dollars, checkoutUrl,
} from '../src/lib/pricing.js';

const golden = JSON.parse(readFileSync(new URL('./quotes.json', import.meta.url), 'utf8'));

test('golden vectors from the licensing service', () => {
  assert.ok(golden.length > 100, 'quotes.json has the golden cases');
  for (const c of golden) {
    const q = yearlyQuote({
      agents: c.agents, reseller: c.reseller, standby: c.standby, state: c.state,
      taxExempt: c.taxExempt, taxRateBasisPoints: c.taxRateBasisPoints,
    });
    const got = {
      volumePercent: q.volumePercent, seatYearlyRateCents: q.seatYearlyRateCents, platformFeeCents: q.platformFeeCents,
      seatsCents: q.seatsCents, standbyCents: q.standbyCents, subtotalCents: q.subtotalCents, taxCents: q.taxCents, totalCents: q.totalCents,
    };
    const want = {
      volumePercent: c.volumePercent, seatYearlyRateCents: c.seatYearlyRateCents, platformFeeCents: c.platformFeeCents,
      seatsCents: c.seatsCents, standbyCents: c.standbyCents, subtotalCents: c.subtotalCents, taxCents: c.taxCents, totalCents: c.totalCents,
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
  // 520 agents = 20%.
  assert.equal(yearlyQuote({ agents: 520 }).volumePercent, 20);
  assert.equal(platformFeeCents(30), 175_000);
  assert.equal(seatYearlyRateCents(1, 0), 3600);
});

test('tax applies in Georgia only and not when exempt', () => {
  assert.equal(taxable('GA', false), true);
  assert.equal(taxable(' ga ', false), true);
  assert.equal(taxable('GA', true), false);
  assert.equal(taxable('NY', false), false);
  assert.equal(taxable('', false), false);
});

test('rejects bad input', () => {
  for (const agents of [0, -1, 1.5, 100_001, Number.NaN]) {
    assert.throws(() => yearlyQuote({ agents }), RangeError, `agents ${agents}`);
  }
  assert.throws(() => yearlyQuote({ agents: 10, reseller: 15 }), RangeError);
  assert.throws(() => yearlyQuote({ agents: 10, taxRateBasisPoints: 2_001 }), RangeError);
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
  planCode: 'ccs-platform', seatAddonCode: 'ccs-agent-seat', standbyAddonCode: 'ccs-standby',
  seatCodeParam: 'addon_code[0]', seatQuantityParam: 'addon_quantity[0]',
  standbyCodeParam: 'addon_code[1]', standbyQuantityParam: 'addon_quantity[1]',
  taxExemptParam: 'cf_tax_exempt',
};

test('checkout URL carries the plan, seats, standby and tax exempt flag', () => {
  const u = new URL(checkoutUrl(cfg, { agents: 120 }));
  assert.equal(u.origin + u.pathname, 'https://billing.example.com/subscribe/abc123/ccs-platform');
  assert.equal(u.searchParams.get('addon_code[0]'), 'ccs-agent-seat');
  assert.equal(u.searchParams.get('addon_quantity[0]'), '120');
  assert.equal(u.searchParams.has('addon_code[1]'), false);
  assert.equal(u.searchParams.has('cf_tax_exempt'), false);

  const s = new URL(checkoutUrl(cfg, { agents: 7, standby: true, taxExempt: true }));
  assert.equal(s.searchParams.get('addon_code[1]'), 'ccs-standby');
  assert.equal(s.searchParams.get('addon_quantity[1]'), '1');
  assert.equal(s.searchParams.get('cf_tax_exempt'), 'yes');
});

test('checkout URL encodes values and refuses bad agent counts', () => {
  const u = checkoutUrl({ ...cfg, planCode: 'a b/c?', seatAddonCode: 'x&y=z' }, { agents: 3 });
  assert.ok(u.includes('/a%20b%2Fc%3F?'), u);
  assert.equal(new URL(u).searchParams.get('addon_code[0]'), 'x&y=z');
  assert.throws(() => checkoutUrl(cfg, { agents: 0 }), RangeError);
});
