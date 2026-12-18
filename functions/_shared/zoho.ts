// Zoho Billing client for automatic quotes (C). Its OAuth grant should carry only
// ZohoSubscriptions.customers.READ/CREATE and ZohoSubscriptions.quotes.READ/CREATE (R3).
// It never updates or deletes anything, and never accepts a quote: this file has no call for it.
// Every write is made once; when its answer is lost the caller looks the record up instead of
// writing again, and sends the case to staff when the lookup is not conclusive.
import { allowedBase } from './mail.ts';
import type { D1 } from './db.ts';

export interface ZohoEnv {
  ZOHO_ORG_ID?: string;
  ZOHO_CLIENT_ID?: string;
  ZOHO_CLIENT_SECRET?: string;
  ZOHO_REFRESH_TOKEN?: string;
  ZOHO_API_BASE?: string;       // https://www.zohoapis.com/billing/v1 by default
  ZOHO_ACCOUNTS_URL?: string;   // https://accounts.zoho.com by default
  ZOHO_PLAN_ITEM_ID?: string;   // item ID of plan ccs-platform in that organization
  ZOHO_SEAT_ITEM_ID?: string;   // item ID of add-on ccs-agent-seat in that organization
}

export function zohoConfigured(env: ZohoEnv): boolean {
  return !!(env.ZOHO_ORG_ID && env.ZOHO_CLIENT_ID && env.ZOHO_CLIENT_SECRET && env.ZOHO_REFRESH_TOKEN && env.ZOHO_PLAN_ITEM_ID && env.ZOHO_SEAT_ITEM_ID);
}

/** A Zoho call whose outcome is unknown (timeout, network error, 5xx): never repeat the write. */
export class Uncertain extends Error {}
/** Zoho answered with an error: nothing was written. */
export class Refused extends Error {
  status: number;
  code: number | undefined;
  constructor(message: string, status: number, code?: number) { super(message); this.status = status; this.code = code; }
}

const TIMEOUT_MS = 15_000;

export class Zoho {
  env: ZohoEnv;
  db: D1;
  org: string;
  base: string;
  calls = 0;

  constructor(env: ZohoEnv, db: D1) {
    this.env = env;
    this.db = db;
    this.org = env.ZOHO_ORG_ID!;
    this.base = (env.ZOHO_API_BASE || 'https://www.zohoapis.com/billing/v1').replace(/\/+$/, '');
    if (!allowedBase(this.base)) throw new Error('ZOHO_API_BASE must be https');
  }

  /**
   * Access token shared through D1: reused until five minutes before expiry; one refresh at a time
   * across isolates; at most 8 refreshes per 10 minutes (Zoho allows 10).
   */
  async token(force = false): Promise<string> {
    const now = Date.now();
    await this.db.prepare('INSERT OR IGNORE INTO oauth_token (org) VALUES (?)').bind(this.org).run();
    for (let i = 0; i < 8; i++) {
      const row = await this.db.prepare('SELECT access_token, expires_at, lock_until FROM oauth_token WHERE org = ?').bind(this.org).first<{ access_token: string | null; expires_at: number; lock_until: number }>();
      if (!force && row?.access_token && row.expires_at > Date.now() + 300_000) return row.access_token;
      const lock = await this.db.prepare('UPDATE oauth_token SET lock_until = ? WHERE org = ? AND lock_until < ?').bind(Date.now() + 20_000, this.org, Date.now()).run();
      if (lock.meta.changes === 1) {
        try {
          return await this.refresh(now);
        } finally {
          await this.db.prepare('UPDATE oauth_token SET lock_until = 0 WHERE org = ?').bind(this.org).run();
        }
      }
      force = false; // another caller is refreshing; use its token
      await new Promise((r) => setTimeout(r, 750));
    }
    throw new Uncertain('could not get a Zoho token');
  }

  private async refresh(now: number): Promise<string> {
    const bucket = `oauth:${Math.floor(now / 600_000)}`;
    const ok = await this.db.prepare(
      `INSERT INTO counter (org, day, key, n) VALUES (?, 'oauth', ?, 1)
       ON CONFLICT (org, day, key) DO UPDATE SET n = n + 1 WHERE n < 8`,
    ).bind(this.org, bucket).run();
    if (ok.meta.changes !== 1) throw new Refused('Zoho token refresh limit reached', 429);
    const accounts = (this.env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.com').replace(/\/+$/, '');
    if (!allowedBase(accounts)) throw new Error('ZOHO_ACCOUNTS_URL must be https');
    const body = new URLSearchParams({
      refresh_token: this.env.ZOHO_REFRESH_TOKEN!, client_id: this.env.ZOHO_CLIENT_ID!, client_secret: this.env.ZOHO_CLIENT_SECRET!, grant_type: 'refresh_token',
    });
    let r: Response;
    try {
      r = await fetch(`${accounts}/oauth/v2/token`, { method: 'POST', body, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new Uncertain('Zoho token request failed');
    }
    const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
    if (!r.ok || !j.access_token) throw new Refused(`Zoho token refused${j.error ? `: ${j.error}` : ''}`, r.status);
    const expires = Date.now() + Math.max(60, Math.min(j.expires_in ?? 3600, 3600)) * 1000;
    await this.db.prepare('UPDATE oauth_token SET access_token = ?, expires_at = ? WHERE org = ?').bind(j.access_token, expires, this.org).run();
    return j.access_token;
  }

  /** One API call. A 401 gets one fresh token and one more try (reads only: a write is never retried). */
  async call<T>(method: 'GET' | 'POST', path: string, body?: unknown, retryAuth = method === 'GET'): Promise<T> {
    const tok = await this.token();
    this.calls++;
    let r: Response;
    try {
      r = await fetch(`${this.base}${path}`, {
        method,
        headers: {
          authorization: `Zoho-oauthtoken ${tok}`,
          'X-com-zoho-subscriptions-organizationid': this.org,
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      if (method === 'GET') throw new Refused(`Zoho ${method} ${path.split('?')[0]} did not answer`, 0);
      throw new Uncertain(`Zoho ${method} ${path.split('?')[0]} did not answer`);
    }
    const j = (await r.json().catch(() => null)) as ({ code?: number; message?: string } & T) | null;
    if (r.status === 401 && retryAuth) {
      await this.token(true);
      return this.call<T>(method, path, body, false);
    }
    if (r.status >= 500 && method === 'POST') throw new Uncertain(`Zoho ${method} ${path.split('?')[0]} answered ${r.status}`);
    if (!r.ok || !j || j.code !== 0) throw new Refused(`Zoho ${method} ${path.split('?')[0]} refused: ${r.status} ${j?.code ?? ''} ${(j?.message ?? '').slice(0, 200)}`, r.status, j?.code);
    return j;
  }

  /**
   * Every customer of the organization, all statuses, 200 a page. Zoho's email and company filters
   * are ignored (tested in Beta 2026-12-17), so matching is done here. Returns null when the list
   * could not be read to its end within maxPages: the caller must treat that as "unknown".
   */
  async allCustomers(maxPages = 25): Promise<{ id: string; email: string; company: string; display: string }[] | null> {
    const out: { id: string; email: string; company: string; display: string }[] = [];
    for (let page = 1; page <= maxPages; page++) {
      type Page = { customers?: { customer_id: string; email?: string; company_name?: string; display_name?: string }[]; page_context?: { has_more_page?: boolean; page?: number } };
      const j = await this.call<Page>('GET', `/customers?filter_by=Status.All&per_page=200&page=${page}`);
      if (!Array.isArray(j.customers) || !j.page_context || j.page_context.page !== page) return null;
      for (const c of j.customers) out.push({ id: String(c.customer_id), email: (c.email ?? '').toLowerCase(), company: c.company_name ?? '', display: c.display_name ?? '' });
      if (j.page_context.has_more_page === false) return out;
      if (j.page_context.has_more_page !== true) return null;
    }
    return null;
  }

  async createCustomer(c: Record<string, unknown>): Promise<string> {
    const j = await this.call<{ customer?: { customer_id?: string } }>('POST', '/customers', c);
    const id = j.customer?.customer_id;
    if (!id) throw new Uncertain('Zoho created a customer without an ID in its answer');
    return String(id);
  }

  /** Draft only (send=false). */
  async createQuote(q: Record<string, unknown>): Promise<{ id: string; number: string }> {
    const j = await this.call<{ estimate?: { estimate_id?: string; estimate_number?: string } }>('POST', '/estimates?send=false', q);
    if (!j.estimate?.estimate_id) throw new Uncertain('Zoho created a quote without an ID in its answer');
    return { id: String(j.estimate.estimate_id), number: String(j.estimate.estimate_number ?? '') };
  }

  async getQuote(id: string): Promise<ZohoQuote> {
    const j = await this.call<{ estimate: ZohoQuote }>('GET', `/estimates/${encodeURIComponent(id)}`);
    return j.estimate;
  }

  /** Quotes carrying exactly this reference number (Zoho's reference_number filter works). */
  async quotesByReference(ref: string): Promise<{ estimate_id: string; estimate_number: string; customer_id: string; reference_number: string; status: string }[]> {
    const j = await this.call<{ estimates?: { estimate_id: string; estimate_number: string; customer_id: string; reference_number: string; status: string }[] }>(
      'GET', `/estimates?reference_number=${encodeURIComponent(ref)}&per_page=200`,
    );
    return (j.estimates ?? []).filter((e) => e.reference_number === ref);
  }

  /** Zoho's own quote email (its default template carries the link where the customer accepts). */
  async emailQuote(id: string, to: string): Promise<void> {
    await this.call('POST', `/estimates/${encodeURIComponent(id)}/email`, { to_mail_ids: [to] });
  }
}

export type ZohoQuote = {
  estimate_id: string;
  estimate_number: string;
  status: string;
  customer_id: string;
  reference_number: string;
  estimate_type: string;
  auto_collect: boolean;
  currency_code: string;
  total: number;
  sub_total: number;
  tax_total: number;
  discount_total?: number;
  adjustment?: number;
  expiry_date: string;
  payment_terms?: number;
  contact_persons_details?: { email?: string; is_primary_contact?: boolean }[];
  line_items: { item_id: string; quantity: number; rate: number; item_total: number; discount_amount?: number }[];
};
