// Pay by invoice: the parts of the request that need no network, shared by
// functions/api/invoice-request.ts and functions/api/invoice-confirm.ts and tested by
// tests/invoice.test.mjs (node runs this file directly, so only erasable TypeScript here:
// no enums, namespaces or parameter properties).
//
// Plan: Fortivoice CC Studio repo, plan/reports/quote-automation-plan-2026-12-17.md, and the
// architect's review R3 (AC1-T156). A: every valid request reaches staff with a server price.
// C: a request that passes every check gets a Zoho Billing quote without staff; anything else
// goes to staff as in A.
import { yearlyQuote, dollars, MAX_AGENTS } from '../../src/lib/pricing.js';

/** Bumped whenever src/lib/pricing.js changes what a quote costs; stored with each request. */
export const PRICING_VERSION = '2026-12-13';

export const EMAIL_RE = /^[^@\s<>",;()\[\]\\]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

// Control characters (C0 except tab/newline, DEL, C1) and Unicode bidi overrides and
// zero-width characters, which can make text read differently from what it is.
const BAD_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩﻿]/;

/** The form's fields, their limits, and whether they are required. */
export const FIELDS = {
  name: { max: 120, required: true },
  email: { max: 200, required: true },
  phone: { max: 40, required: false },
  company: { max: 160, required: true },
  street: { max: 200, required: true },
  street2: { max: 200, required: false },
  city: { max: 100, required: true },
  state: { max: 100, required: false },
  zip: { max: 20, required: true },
  country: { max: 2, required: true },
  agents: { max: 6, required: true },
  po: { max: 60, required: false },
  techEmail: { max: 200, required: false },
  notes: { max: 2000, required: false },
} as const;

export type FieldName = keyof typeof FIELDS;
export type InvoiceRequest = { [K in FieldName]: string } & { agentsN: number; seatsMatch: boolean };

/** ISO 3166-1 alpha-2 countries the form offers; anything else is refused. */
export const COUNTRIES: Record<string, string> = {
  US: 'United States', CA: 'Canada', MX: 'Mexico', GB: 'United Kingdom', IE: 'Ireland', AU: 'Australia', NZ: 'New Zealand',
  DE: 'Germany', FR: 'France', NL: 'Netherlands', BE: 'Belgium', ES: 'Spain', IT: 'Italy', PT: 'Portugal', CH: 'Switzerland',
  AT: 'Austria', SE: 'Sweden', NO: 'Norway', DK: 'Denmark', FI: 'Finland', PL: 'Poland', CZ: 'Czechia', IL: 'Israel',
  AE: 'United Arab Emirates', SA: 'Saudi Arabia', ZA: 'South Africa', IN: 'India', SG: 'Singapore', JP: 'Japan', KR: 'South Korea',
  BR: 'Brazil', AR: 'Argentina', CL: 'Chile', CO: 'Colombia', PR: 'Puerto Rico', OTHER: 'Another country',
};

export type ParseResult = { ok: true; req: InvoiceRequest } | { ok: false; errors: string[] };

/**
 * Validates the posted form. Text is trimmed and runs of whitespace collapse to one space
 * (notes keep line breaks); text with control or direction-changing characters is refused rather
 * than cleaned, so what staff and Zoho see is what was typed.
 */
export function parseRequest(form: { get(name: string): unknown }): ParseResult {
  const errors: string[] = [];
  const out: Record<string, string> = {};
  for (const [k, spec] of Object.entries(FIELDS)) {
    const raw = form.get(k);
    let v = typeof raw === 'string' ? raw : '';
    v = k === 'notes' ? v.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : v.replace(/\s+/g, ' ').trim();
    if (BAD_CHARS.test(v)) { errors.push(`${k} has characters we cannot accept`); v = ''; }
    if (v.length > spec.max) errors.push(`${k} is too long`);
    if (spec.required && !v) errors.push(`${k} is required`);
    out[k] = v.slice(0, spec.max);
  }
  out.email = out.email.toLowerCase();
  out.techEmail = out.techEmail.toLowerCase();
  out.country = out.country.toUpperCase();
  if (out.email && !EMAIL_RE.test(out.email)) errors.push('email is not a valid address');
  if (out.techEmail && !EMAIL_RE.test(out.techEmail)) errors.push('techEmail is not a valid address');
  if (out.country && !(out.country in COUNTRIES)) errors.push('country is not one we offer');
  // Phone: digits and the usual separators only.
  if (out.phone && !/^[+()0-9 .\-x]{5,40}$/i.test(out.phone)) errors.push('phone is not a phone number');
  // A name, company or address of only punctuation is not one.
  for (const k of ['name', 'company', 'street', 'city'] as const) {
    if (out[k] && !/\p{L}|\p{N}/u.test(out[k])) errors.push(`${k} is not valid`);
  }
  // Links and markup do not belong in a name, company or address; they are how phishing text
  // rides on our emails and Zoho's.
  for (const k of ['name', 'company', 'street', 'street2', 'city', 'state', 'zip', 'po'] as const) {
    if (/https?:|www\.|[<>{}]/i.test(out[k])) errors.push(`${k} cannot contain links or markup`);
  }
  const agentsN = /^\d{1,6}$/.test(out.agents) ? Number(out.agents) : NaN;
  if (!(Number.isInteger(agentsN) && agentsN >= 1 && agentsN <= MAX_AGENTS)) errors.push('agents must be a whole number from 1');
  const seatsMatch = form.get('seatsMatch') === 'yes';
  if (!seatsMatch) errors.push('confirm that the agent count matches your FortiVoice agent licenses');
  if (errors.length) return { ok: false, errors };
  return { ok: true, req: { ...(out as { [K in FieldName]: string }), agentsN, seatsMatch } };
}

/** Free and disposable mailbox providers: a business quote needs a business address. */
export const FREE_MAIL = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'rocketmail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
  'aol.com', 'icloud.com', 'me.com', 'mac.com', 'proton.me', 'protonmail.com', 'pm.me', 'gmx.com', 'gmx.net', 'gmx.de', 'mail.com',
  'yandex.com', 'yandex.ru', 'zohomail.com', 'tutanota.com', 'tuta.io', 'hey.com', 'fastmail.com', 'qq.com', '163.com', '126.com',
  'att.net', 'comcast.net', 'verizon.net', 'sbcglobal.net', 'bellsouth.net', 'cox.net', 'charter.net', 'earthlink.net', 'juno.com',
  'web.de', 'mail.ru', 'inbox.com', 'hushmail.com', 'mailinator.com', 'guerrillamail.com', 'sharklasers.com', '10minutemail.com',
  'temp-mail.org', 'tempmail.com', 'yopmail.com', 'trashmail.com', 'getnada.com', 'dispostable.com', 'maildrop.cc', 'throwawaymail.com',
]);

export function emailDomain(email: string): string {
  return email.slice(email.lastIndexOf('@') + 1).toLowerCase();
}

/** True for a free or disposable provider, including country variants such as yahoo.co.uk. */
export function isFreeMail(email: string): boolean {
  const d = emailDomain(email);
  if (FREE_MAIL.has(d)) return true;
  return /^(yahoo|hotmail|outlook|live|gmx|yandex|mail)\.[a-z.]{2,6}$/.test(d);
}

/** Company name reduced for matching: case, accents, punctuation and legal suffixes removed. */
export function companyKey(company: string): string {
  const base = company.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const words = base.split(' ').filter(Boolean);
  const suffixes = new Set(['inc', 'incorporated', 'llc', 'llp', 'lp', 'ltd', 'limited', 'corp', 'corporation', 'co', 'company', 'plc', 'gmbh', 'ag', 'sa', 'bv', 'pty', 'the']);
  while (words.length > 1 && suffixes.has(words[words.length - 1])) words.pop();
  if (words.length > 1 && words[0] === 'the') words.shift();
  return words.join(' ');
}

/** The settings that decide what is automatic; all come from Pages variables with safe defaults. */
export type Policy = { maxSeats: number; dailyCap: number; countries: Set<string> };

export function policyFrom(env: { QUOTE_MAX_SEATS?: string; QUOTE_DAILY_CAP?: string; QUOTE_COUNTRIES?: string }): Policy {
  const int = (v: string | undefined, d: number, lo: number, hi: number) => {
    const n = v && /^\d+$/.test(v.trim()) ? Number(v.trim()) : d;
    return Math.min(Math.max(n, lo), hi);
  };
  const countries = new Set((env.QUOTE_COUNTRIES ?? 'US').split(',').map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)));
  return { maxSeats: int(env.QUOTE_MAX_SEATS, 100, 1, 100_000), dailyCap: int(env.QUOTE_DAILY_CAP, 5, 0, 500), countries };
}

/**
 * Why a request must go to staff instead of an automatic quote, or null when it may be automatic.
 * Checks only what is in the request; the existing-customer check needs Zoho and D1 and runs at
 * confirmation.
 */
export function staffReason(req: InvoiceRequest, policy: Policy): string | null {
  if (req.agentsN > policy.maxSeats) return `more than ${policy.maxSeats} agents`;
  if (!policy.countries.has(req.country)) return `country ${req.country} is not set for automatic quotes`;
  if (isFreeMail(req.email)) return 'free or disposable email address';
  if (req.notes) return 'the request has notes for staff';
  if (req.po) return 'the request has a purchase order number';
  return null;
}

/** The server's price for the request: seats only; nothing the browser sent about money is used. */
export function priceFor(req: InvoiceRequest) {
  const q = yearlyQuote({ agents: req.agentsN });
  return {
    agents: q.agents,
    platformFeeCents: q.platformFeeCents,
    seatRateCents: q.seatYearlyRateCents,
    seatsCents: q.seatsCents,
    volumePercent: q.volumePercent,
    totalCents: q.totalCents,
  };
}

export type Price = ReturnType<typeof priceFor>;

/** Plain-text summary of a request for staff email. */
export function staffText(req: InvoiceRequest, price: Price, extra: { id?: string; route: string; ip?: string; country?: string }): string {
  const addr = [req.street, req.street2, [req.city, req.state, req.zip].filter(Boolean).join(', '), COUNTRIES[req.country] ?? req.country].filter(Boolean);
  return [
    `Pay by invoice request from amplytx.com${extra.id ? ` (request ${extra.id})` : ''}`,
    '',
    `What happens next: ${extra.route}`,
    '',
    `Company: ${req.company}`,
    `Billing contact: ${req.name} <${req.email}>`,
    `Phone: ${req.phone || '(not given)'}`,
    'Billing address:',
    ...addr.map((l) => `  ${l}`),
    `Purchase order: ${req.po || '(none)'}`,
    `Technical contact for the appliance: ${req.techEmail || '(same as billing contact)'}`,
    '',
    `Agents: ${price.agents} (the customer confirmed this matches their FortiVoice agent licenses)`,
    `Price (website calculator, pricing ${PRICING_VERSION}):`,
    `  Platform fee: ${dollars(price.platformFeeCents)}`,
    `  ${price.agents} agents at ${dollars(price.seatRateCents)} a year (${price.volumePercent}% volume discount): ${dollars(price.seatsCents)}`,
    `  Total per year: ${dollars(price.totalCents)} (no sales tax)`,
    '',
    'Notes from the customer:',
    req.notes || '(none)',
    '',
    `Sent from ${extra.ip ? `IP ${extra.ip}` : 'an unknown IP'}${extra.country ? `, Cloudflare country ${extra.country}` : ''}.`,
    ...(extra.route.startsWith('make a quote')
      ? ['Make it a subscription quote: plan ccs-platform plus add-on ccs-agent-seat at the agent count, customer payment terms Net 30, Collect payment offline.']
      : []),
    'Reply to this email to answer the customer.',
  ].join('\n');
}

/** Random URL-safe secret; 32 bytes. */
export function randomToken(bytes = 32): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Short random request ID, readable on the phone: 16 characters of Crockford base 32. */
export function requestId(): string {
  const alphabet = '0123456789abcdefghjkmnpqrstvwxyz';
  const b = crypto.getRandomValues(new Uint8Array(16));
  let s = '';
  for (const x of b) s += alphabet[x & 31];
  return s;
}

export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Date as YYYY-MM-DD in America/New_York, the billing organization's time zone. */
export function easternDate(ms: number, addDays = 0): string {
  const d = new Date(ms + addDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
