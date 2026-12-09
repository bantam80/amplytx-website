// @ts-check
// Price calculator for Amplytx CC Studio. It mirrors the licensing service's calculator
// (Fortivoice CC Studio repo, cloud/internal/pricing/pricing.go) and is tested against the same
// golden vectors (tests/quotes.json), so the website and the licensing service give the same
// numbers. Zoho Billing charges the money; this is only what the site shows.
//
// Owner's rules: one plan with every feature, a platform fee of $2,500 a year per appliance plus
// $3.00 per agent per month, billed together yearly ($36 per agent per year). Volume discount on
// the seats: 1% for every full 25 agents, on all seats, capped at 20% from 500 agents; the
// platform fee is never volume-discounted. Reseller price lists are 10%, 20% and 30% off list
// (the public site sells direct, reseller 0). A standby appliance is sold at twice the price: the
// standby add-on charges the platform fee and seats once more. Sales tax in Georgia only, and not
// for a tax-exempt customer.
//
// Plain JavaScript with JSDoc types so `node --test` runs it without a build step and Astro
// bundles it as is. Every amount is in US cents, integers only.

/** Yearly platform fee per appliance, in cents ($2,500). */
export const PLATFORM_FEE_CENTS = 250_000;
/** List price of one agent seat a month, in cents ($3.00). */
export const SEAT_MONTHLY_CENTS = 300;
/** List price of one agent seat a year, in cents ($36.00). */
export const SEAT_YEARLY_CENTS = 12 * SEAT_MONTHLY_CENTS;
/** Volume discount: VOLUME_STEP_PERCENT for every full VOLUME_STEP_AGENTS, at most VOLUME_MAX_PERCENT. */
export const VOLUME_STEP_AGENTS = 25;
export const VOLUME_STEP_PERCENT = 1;
export const VOLUME_MAX_PERCENT = 20;
/** The most seats a licence carries. */
export const MAX_AGENTS = 100_000;
/** Reseller price lists, percent off list. 0 is a direct sale. */
export const RESELLER_TIERS = /** @type {const} */ ([0, 10, 20, 30]);

/**
 * Integer division rounded half away from zero.
 * @param {number} n
 * @param {number} d
 */
export function divRound(n, d) {
  if (d < 0) { n = -n; d = -d; }
  if (n >= 0) return Math.floor((n + Math.floor(d / 2)) / d);
  return -Math.floor((-n + Math.floor(d / 2)) / d);
}

/**
 * Volume discount percent on every seat for a seat count.
 * @param {number} agents
 */
export function volumePercent(agents) {
  if (!(agents > 0)) return 0;
  return Math.min(Math.floor(agents / VOLUME_STEP_AGENTS) * VOLUME_STEP_PERCENT, VOLUME_MAX_PERCENT);
}

/**
 * Yearly rate of one seat in cents: list less the volume discount, then less the reseller
 * discount, rounded to the cent once (Zoho stores a unit rate).
 * @param {number} agents
 * @param {number} [reseller]
 */
export function seatYearlyRateCents(agents, reseller = 0) {
  const v = volumePercent(agents);
  return divRound(SEAT_YEARLY_CENTS * (100 - v) * (100 - reseller), 10_000);
}

/**
 * Yearly platform fee in cents for a reseller tier (never volume-discounted).
 * @param {number} [reseller]
 */
export function platformFeeCents(reseller = 0) {
  return divRound(PLATFORM_FEE_CENTS * (100 - reseller), 100);
}

/**
 * Whether sales tax applies: Georgia only, and not for a tax-exempt customer.
 * @param {string | undefined} state
 * @param {boolean | undefined} taxExempt
 */
export function taxable(state, taxExempt) {
  return String(state ?? '').trim().toUpperCase() === 'GA' && !taxExempt;
}

/**
 * @typedef {object} QuoteInput
 * @property {number} agents Agent seats, a whole number from 1 to MAX_AGENTS.
 * @property {number} [reseller] Reseller tier, 0, 10, 20 or 30. 0 (direct) by default.
 * @property {boolean} [standby] Add a standby appliance (the yearly price once more).
 * @property {string} [state] Customer's US state, two letters.
 * @property {boolean} [taxExempt] The customer's answer to "are you tax exempt?".
 * @property {number} [taxRateBasisPoints] Combined Georgia rate in hundredths of a percent
 *   (700 = 7%). Zoho computes the real tax; this is for estimates and tests.
 */

/**
 * @typedef {object} Quote
 * @property {number} agents
 * @property {number} volumePercent
 * @property {number} resellerPercent
 * @property {number} platformFeeCents
 * @property {number} seatListYearlyCents
 * @property {number} seatYearlyRateCents
 * @property {number} seatsCents
 * @property {number} standbyCents The platform fee and seats once more; 0 without standby.
 * @property {number} subtotalCents
 * @property {boolean} taxable
 * @property {number} taxCents
 * @property {number} totalCents
 * @property {number} listCents Subtotal before any discount.
 */

/**
 * Prices one yearly invoice. Throws RangeError on input the calculator does not accept.
 * @param {QuoteInput} input
 * @returns {Quote}
 */
export function yearlyQuote({ agents, reseller = 0, standby = false, state = '', taxExempt = false, taxRateBasisPoints = 0 }) {
  if (!Number.isInteger(agents) || agents < 1 || agents > MAX_AGENTS) {
    throw new RangeError(`agents must be a whole number from 1 to ${MAX_AGENTS}`);
  }
  if (!RESELLER_TIERS.includes(/** @type {any} */ (reseller))) {
    throw new RangeError('reseller tier must be 0, 10, 20 or 30');
  }
  if (!Number.isInteger(taxRateBasisPoints) || taxRateBasisPoints < 0 || taxRateBasisPoints > 2_000) {
    throw new RangeError('tax rate must be 0 to 2000 basis points');
  }
  const fee = platformFeeCents(reseller);
  const rate = seatYearlyRateCents(agents, reseller);
  const seats = rate * agents;
  const standbyCents = standby ? fee + seats : 0;
  const subtotal = fee + seats + standbyCents;
  const isTaxable = taxable(state, taxExempt);
  const tax = isTaxable ? divRound(subtotal * taxRateBasisPoints, 10_000) : 0;
  const list = (PLATFORM_FEE_CENTS + SEAT_YEARLY_CENTS * agents) * (standby ? 2 : 1);
  return {
    agents,
    volumePercent: volumePercent(agents),
    resellerPercent: reseller,
    platformFeeCents: fee,
    seatListYearlyCents: SEAT_YEARLY_CENTS,
    seatYearlyRateCents: rate,
    seatsCents: seats,
    standbyCents,
    subtotalCents: subtotal,
    taxable: isTaxable,
    taxCents: tax,
    totalCents: subtotal + tax,
    listCents: list,
  };
}

/**
 * Formats cents as $1,234.56.
 * @param {number} cents
 */
export function dollars(cents) {
  const neg = cents < 0;
  const c = Math.abs(cents);
  const whole = Math.floor(c / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}$${whole}.${String(c % 100).padStart(2, '0')}`;
}

/**
 * @typedef {object} CheckoutConfig Zoho Billing hosted checkout settings (src/config.ts `zohoCheckout`).
 * @property {string} baseUrl Hosted page URL up to the plan code; the plan code is appended.
 * @property {string} planCode
 * @property {string} seatAddonCode
 * @property {string} standbyAddonCode
 * @property {string} seatCodeParam
 * @property {string} seatQuantityParam
 * @property {string} standbyCodeParam
 * @property {string} standbyQuantityParam
 * @property {string} taxExemptParam
 */

/**
 * Builds the Zoho hosted checkout URL with the plan, the seat add-on at the agent count, the
 * standby add-on when chosen, and the tax-exempt flag when the customer said yes. Every value is
 * encoded by URL/URLSearchParams.
 * @param {CheckoutConfig} cfg
 * @param {{ agents: number, standby?: boolean, taxExempt?: boolean }} order
 */
export function checkoutUrl(cfg, { agents, standby = false, taxExempt = false }) {
  if (!Number.isInteger(agents) || agents < 1 || agents > MAX_AGENTS) {
    throw new RangeError(`agents must be a whole number from 1 to ${MAX_AGENTS}`);
  }
  const base = cfg.baseUrl.endsWith('/') ? cfg.baseUrl : `${cfg.baseUrl}/`;
  const url = new URL(encodeURIComponent(cfg.planCode), base);
  url.searchParams.set(cfg.seatCodeParam, cfg.seatAddonCode);
  url.searchParams.set(cfg.seatQuantityParam, String(agents));
  if (standby) {
    url.searchParams.set(cfg.standbyCodeParam, cfg.standbyAddonCode);
    url.searchParams.set(cfg.standbyQuantityParam, '1');
  }
  if (taxExempt) url.searchParams.set(cfg.taxExemptParam, 'yes');
  return url.href;
}
