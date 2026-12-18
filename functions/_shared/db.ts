// The small part of Cloudflare's D1 API the pay-by-invoice functions use, so they need no
// type package; tests pass an in-memory stand-in with the same shape.

export interface D1Result<T = unknown> { results: T[]; meta: { changes: number } }
export interface D1Stmt {
  bind(...v: unknown[]): D1Stmt;
  run(): Promise<D1Result>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}
export interface D1 {
  prepare(sql: string): D1Stmt;
  batch(stmts: D1Stmt[]): Promise<D1Result[]>;
}

/**
 * Adds one to a daily counter only while it is below `limit`. True when this call got a slot.
 * Conditional in the database, so two callers can never both take the last slot.
 */
export async function takeSlot(db: D1, org: string, day: string, key: string, limit: number): Promise<boolean> {
  if (limit <= 0) return false;
  const r = await db.prepare(
    `INSERT INTO counter (org, day, key, n) VALUES (?, ?, ?, 1)
     ON CONFLICT (org, day, key) DO UPDATE SET n = n + 1 WHERE n < ?`,
  ).bind(org, day, key, limit).run();
  return r.meta.changes === 1;
}

/** Retention (R3 proposal, owner to approve): unconfirmed requests 24 hours, personal data 30 days after the request ends. */
export async function sweep(db: D1, now: number): Promise<void> {
  await db.batch([
    db.prepare(`DELETE FROM quote_request WHERE status = 'pending' AND expires_at < ?`).bind(now),
    db.prepare(`UPDATE quote_request SET data = '{}' WHERE status IN ('sent', 'staff', 'expired') AND updated_at < ? AND data <> '{}'`).bind(now - 30 * 86_400_000),
    db.prepare(`DELETE FROM counter WHERE day <> 'oauth' AND day < ?`).bind(new Date(now - 8 * 86_400_000).toISOString().slice(0, 10)),
    db.prepare(`DELETE FROM counter WHERE day = 'oauth' AND key < ?`).bind(`oauth:${Math.floor(now / 600_000) - 6}`),
  ]);
}
