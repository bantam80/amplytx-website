// Cloudflare Pages Function: POST /api/invoice-request, the "Pay by invoice" form (/buy/invoice).
//
// A (always available): the request is checked, priced on the server from the agent count alone,
// and emailed to staff. The visitor sees "sent" only when ZeptoMail accepted that email; nothing
// goes to the generic lead webhook.
// C (only when QUOTE_AUTOMATION is "on", the D1 binding DB exists and the Zoho settings are all
// set): a request that passes every check gets a confirmation email instead, and the quote is made
// when the visitor confirms (functions/api/invoice-confirm.ts). Anything that fails a check goes to
// staff as in A, so turning C off at any time falls back to A.
//
// Settings (Pages variables and secrets):
//   TURNSTILE_SECRET (secret, required)  TURNSTILE_HOSTNAMES (variable, default: the request host)
//   ZEPTOMAIL_TOKEN (secret, required), MAIL_FROM, ZEPTOMAIL_URL, CONFIRM_ZEPTOMAIL_TOKEN (optional)
//   INVOICE_TO (variable) staff inbox, support@amplifiresolutions.com by default
//   QUOTE_AUTOMATION=on, QUOTE_MAX_SEATS (100), QUOTE_DAILY_CAP (5), QUOTE_COUNTRIES (US),
//   ZOHO_* (see functions/_shared/zoho.ts and quote.ts)
// Secrets are never logged or put in a response.
import { parseRequest, priceFor, staffReason, staffText, policyFrom, randomToken, requestId, sha256Hex, easternDate, emailDomain, companyKey, PRICING_VERSION, EMAIL_RE } from '../_shared/invoice.ts';
import { sendMail, verifyTurnstile, type MailEnv, type TurnstileEnv } from '../_shared/mail.ts';
import { takeSlot, sweep, type D1 } from '../_shared/db.ts';
import { rescueStuck, type QuoteEnv } from '../_shared/quote.ts';
import { zohoConfigured } from '../_shared/zoho.ts';
import { dollars } from '../../src/lib/pricing.js';

export interface Env extends MailEnv, TurnstileEnv, QuoteEnv {
  DB?: D1;
  INVOICE_TO?: string;
  QUOTE_AUTOMATION?: string;
  QUOTE_MAX_SEATS?: string;
  QUOTE_DAILY_CAP?: string;
  QUOTE_COUNTRIES?: string;
}

export const STAFF_INBOX = 'support@amplifiresolutions.com';
export const staffInbox = (env: Env) => (env.INVOICE_TO && EMAIL_RE.test(env.INVOICE_TO.trim()) ? env.INVOICE_TO.trim() : STAFF_INBOX);
export const automatic = (env: Env): env is Env & { DB: D1 } => env.QUOTE_AUTOMATION === 'on' && !!env.DB && zohoConfigured(env);

const text = (status: number, body: string) =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
const back = (request: Request, sent: string) => Response.redirect(new URL(`/buy/invoice?sent=${sent}`, request.url).href, 303);
const fallback = (status: number) => text(status, `We could not send your request. Please email ${STAFF_INBOX} instead, or use the contact form.`);

type Ctx = { request: Request & { cf?: { country?: string } }; env: Env; waitUntil(p: Promise<unknown>): void };

export const onRequestPost = async ({ request, env, waitUntil }: Ctx) => {
  if (Number(request.headers.get('content-length') ?? '0') > 32_000) return text(413, 'The request is too large.');
  let form: FormData;
  try { form = await request.formData(); } catch { return text(400, 'Please go back and send the form again.'); }
  if (String(form.get('website') ?? '') !== '') return back(request, 'staff'); // honeypot: look sent, do nothing

  const ip = request.headers.get('cf-connecting-ip');
  const host = new URL(request.url).hostname;
  if (!(await verifyTurnstile(env, String(form.get('cf-turnstile-response') ?? ''), ip, 'invoice_request', host))) {
    return text(400, 'We could not verify the form. Please go back, wait for the check to finish, and send it again.');
  }
  const parsed = parseRequest(form);
  if (!parsed.ok) return text(400, `Please go back and correct the form:\n- ${parsed.errors.join('\n- ')}`);
  const req = parsed.req;
  const price = priceFor(req);
  const now = Date.now();

  const toStaff = async (route: string, id?: string) => {
    const ok = await sendMail(env, {
      to: staffInbox(env),
      subject: `Pay by invoice: ${req.company}, ${req.agentsN} agents, ${dollars(price.totalCents)}`,
      text: staffText(req, price, { id, route, ip: ip ?? undefined, country: request.cf?.country }),
      replyTo: { address: req.email, name: req.name },
    });
    if (!ok) console.error('invoice-request: staff email failed');
    return ok;
  };

  if (!automatic(env)) {
    return (await toStaff('make a quote by hand (automatic quotes are off).')) ? back(request, 'staff') : fallback(502);
  }

  const db = env.DB;
  const org = env.ZOHO_ORG_ID!;
  waitUntil(housekeeping(env, db, now));
  const day = easternDate(now);
  // Rate limits before anything else is stored or sent: per address, per IP and overall.
  const limited =
    !(await takeSlot(db, org, day, 'submit:all', 100)) ||
    (ip && !(await takeSlot(db, org, day, `submit:ip:${ip}`, 8))) ||
    !(await takeSlot(db, org, day, `submit:email:${req.email}`, 3)) ||
    !(await takeSlot(db, org, day, `submit:domain:${emailDomain(req.email)}`, 6));
  if (limited) return text(429, `We have received several requests from you today. Please email ${STAFF_INBOX} and we will help.`);

  const reason = staffReason(req, policyFrom(env));
  if (reason) return (await toStaff(`make a quote by hand (${reason}).`)) ? back(request, 'staff') : fallback(502);

  // Automatic route: store the request, email a single-use confirmation link. A second request
  // from the same address replaces the earlier link (at most 3 emails a day for one address).
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const data = JSON.stringify(req);
  const existing = await db.prepare(`SELECT id FROM quote_request WHERE org = ? AND email = ? AND status = 'pending' AND expires_at > ?`)
    .bind(org, req.email, now).first<{ id: string }>();
  let id: string;
  if (existing) {
    id = existing.id;
    await db.prepare(`UPDATE quote_request SET token_hash = ?, sends = sends + 1, expires_at = ?, updated_at = ?, data = ?, agents = ?, total_cents = ?, company_key = ?, pricing_version = ? WHERE id = ? AND status = 'pending'`)
      .bind(tokenHash, now + 86_400_000, now, data, req.agentsN, price.totalCents, companyKey(req.company), PRICING_VERSION, id).run();
  } else {
    id = requestId();
    await db.prepare(
      `INSERT INTO quote_request (id, org, created_at, updated_at, expires_at, token_hash, status, email, domain, company_key, data, agents, total_cents, pricing_version)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, org, now, now, now + 86_400_000, tokenHash, req.email, emailDomain(req.email), companyKey(req.company), data, req.agentsN, price.totalCents, PRICING_VERSION).run();
  }
  const link = `${new URL(request.url).origin}/buy/invoice-confirm#r=${id}&t=${token}`;
  const sent = await sendMail(env, {
    to: req.email,
    subject: 'Confirm your Amplytx CC Studio quote request',
    fromName: 'Amplytx',
    text: [
      `Hello ${req.name},`,
      '',
      `We received a request for an Amplytx CC Studio quote for ${req.company}: ${req.agentsN} agents, ${dollars(price.totalCents)} a year.`,
      '',
      'To get your quote, open this link and select Confirm:',
      link,
      '',
      'The link works once, for 24 hours. Your quote then arrives by email from our billing system, Zoho Billing.',
      'If you did not ask for this, ignore this email and nothing will happen.',
      '',
      `Questions? Reply to this email or write to ${STAFF_INBOX}.`,
      '',
      'Amplytx, a brand of Amplifire, Inc.',
    ].join('\n'),
    replyTo: { address: staffInbox(env), name: 'Amplytx' },
  }, 'customer');
  if (!sent) {
    // The confirmation could not go out: hand the request to staff rather than lose it.
    await db.prepare(`UPDATE quote_request SET status = 'staff', reason = 'confirmation email failed', updated_at = ? WHERE id = ?`).bind(Date.now(), id).run();
    return (await toStaff('make a quote by hand (the confirmation email to the customer failed).', id)) ? back(request, 'staff') : fallback(502);
  }
  return back(request, 'confirm');
};

/** Deletes expired data and hands requests stopped part way to staff. Runs after the response. */
export async function housekeeping(env: Env, db: D1, now: number): Promise<void> {
  try {
    await sweep(db, now);
    const stuck = await rescueStuck(db, now);
    for (const r of stuck) {
      await sendMail(env, {
        to: staffInbox(env),
        subject: `Pay by invoice: request ${r.id} stopped part way`,
        text: `Automatic quote request ${r.id} (${r.email}) stopped at step "${r.status}".\nZoho customer: ${r.zoho_customer_id ?? '(none recorded)'}\nZoho quote: ${r.zoho_quote_number ?? r.zoho_quote_id ?? '(none recorded)'} (reference AMP-${r.id})\n\nCheck Zoho Billing for the customer and the quote before doing anything; do not create them again.`,
      });
    }
  } catch (e) {
    console.error('invoice-request: housekeeping failed', (e as Error).message);
  }
}
