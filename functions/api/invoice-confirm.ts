// Cloudflare Pages Function: POST /api/invoice-confirm, the Confirm button on /buy/invoice-confirm.
// Opening the emailed link only shows that page (mail scanners that open links change nothing); the
// link's secret sits after # so it never reaches a server log or a Referer. A deliberate
// same-origin POST claims it once; a repeated click shows what already happened.
import { sha256Hex, staffText, easternDate, policyFrom, type InvoiceRequest } from '../_shared/invoice.ts';
import { sendMail } from '../_shared/mail.ts';
import { claim, outcomeOf, runClaimed, priceFromAgents, type Row, type Outcome } from '../_shared/quote.ts';
import { automatic, staffInbox, housekeeping, type Env } from './invoice-request.ts';

type Ctx = { request: Request; env: Env; waitUntil(p: Promise<unknown>): void };

const to = (request: Request, s: string, quoteNumber?: string) =>
  new Response(null, { status: 303, headers: { location: new URL(`/buy/invoice-confirm?s=${s}${quoteNumber ? `&q=${encodeURIComponent(quoteNumber)}` : ''}`, request.url).href, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });

export const onRequestPost = async ({ request, env, waitUntil }: Ctx) => {
  const origin = new URL(request.url).origin;
  // Same-origin POST only: the Origin header, or where a browser sends "null" (strict referrer
  // policies), its Sec-Fetch-Site header.
  const o = request.headers.get('origin');
  const sameSite = o === origin || ((o === null || o === 'null') && request.headers.get('sec-fetch-site') === 'same-origin');
  if (!sameSite) return new Response('Forbidden', { status: 403 });
  let form: FormData;
  try { form = await request.formData(); } catch { return to(request, 'invalid'); }
  const id = String(form.get('r') ?? '');
  const token = String(form.get('t') ?? '');
  if (!/^[0-9a-z]{16}$/.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(token)) return to(request, 'invalid');
  if (!env.DB) return to(request, 'invalid');
  const db = env.DB;
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  waitUntil(housekeeping(env, db, now));

  // Off switch: with C turned off a confirmation still claims its request, which then goes to staff.
  const on = automatic(env);
  const cap = on ? policyFrom(env).dailyCap : 0;
  const c = await claim(db, id, tokenHash, easternDate(now), cap);
  const row = await db.prepare('SELECT * FROM quote_request WHERE id = ?').bind(id).first<Row & { token_hash: string }>();
  if (!c.claimed || !row) {
    const o = outcomeOf(row, !!row && row.token_hash === tokenHash);
    return to(request, o.kind, o.kind === 'sent' ? o.quoteNumber : undefined);
  }

  let outcome: Outcome;
  if (on) {
    outcome = await runClaimed(db, env, row, c.slot);
  } else {
    await db.prepare(`UPDATE quote_request SET status = 'staff', reason = 'automatic quotes are off', updated_at = ? WHERE id = ?`).bind(Date.now(), id).run();
    outcome = { kind: 'staff', reason: 'automatic quotes are off' };
  }

  const req = JSON.parse(row.data) as InvoiceRequest;
  const ip = request.headers.get('cf-connecting-ip') ?? undefined;
  const price = priceFromAgents(req.agentsN, row.total_cents) ?? { agents: req.agentsN, platformFeeCents: 0, seatRateCents: 0, seatsCents: 0, volumePercent: 0, totalCents: row.total_cents };
  if (outcome.kind === 'sent') {
    await sendMail(env, {
      to: staffInbox(env),
      subject: `Automatic quote ${outcome.quoteNumber} sent: ${req.company}, ${req.agentsN} agents`,
      text: staffText(req, price, { id, ip, route: `nothing. Quote ${outcome.quoteNumber} (reference AMP-${id}) was created in Zoho Billing and emailed to the customer automatically. Convert it to a subscription when the customer accepts.` }),
      replyTo: { address: req.email, name: req.name },
    });
  } else if (outcome.kind === 'staff') {
    const ok = await sendMail(env, {
      to: staffInbox(env),
      subject: `Pay by invoice: ${req.company}, ${req.agentsN} agents, quote needed from staff`,
      text: staffText(req, price, { id, ip, route: `make a quote by hand. The customer confirmed their email address, but the automatic quote stopped: ${outcome.reason}${outcome.detail ? ` (${outcome.detail})` : ''}. The customer was told we will email the quote within one business day.` }),
      replyTo: { address: req.email, name: req.name },
    });
    if (!ok) console.error(`invoice-confirm: staff email failed for request ${id}`);
  }
  return to(request, outcome.kind, outcome.kind === 'sent' ? outcome.quoteNumber : undefined);
};
