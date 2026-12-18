-- Cloudflare D1 schema for automatic pay-by-invoice quotes (C, AC1-T156).
-- Apply with: npx wrangler d1 migrations apply <database> [--local | --remote]
-- Every row carries the Zoho organization ID, so Beta (923871168) and live (665827946) never mix.

-- One row per request that went the automatic route. Unconfirmed rows are deleted after their
-- 24-hour link expires; personal fields of finished rows are blanked after 30 days.
CREATE TABLE quote_request (
  id TEXT PRIMARY KEY,                 -- random request ID, also the quote reference AMP-<id>
  org TEXT NOT NULL,                   -- Zoho Billing organization ID
  created_at INTEGER NOT NULL,         -- Unix ms
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,         -- confirmation link expiry
  token_hash TEXT NOT NULL UNIQUE,     -- SHA-256 of the confirmation secret; the secret is never stored
  sends INTEGER NOT NULL DEFAULT 1,    -- confirmation emails sent for this request
  claim TEXT,                          -- random value of the confirmation that claimed it
  status TEXT NOT NULL,                -- pending, claimed, creating_customer, drafting, verifying, sending, sent, staff, expired
  reason TEXT,                         -- why it went to staff, or the last error
  email TEXT NOT NULL,
  domain TEXT NOT NULL,
  company_key TEXT NOT NULL,
  data TEXT NOT NULL,                  -- the validated form as JSON (name, address, phone, ...)
  agents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  pricing_version TEXT NOT NULL,
  zoho_customer_id TEXT,               -- Zoho IDs are kept as opaque strings
  zoho_quote_id TEXT,
  zoho_quote_number TEXT
);
CREATE INDEX quote_request_email ON quote_request (org, email, created_at);
CREATE INDEX quote_request_status ON quote_request (status, updated_at);

-- Counters per day (America/New_York) for rate limits and the daily quote cap.
-- key examples: quote (quotes allowed today), submit:ip:<ip>, submit:email:<email>, oauth:<10-minute bucket>
CREATE TABLE counter (
  org TEXT NOT NULL,
  day TEXT NOT NULL,
  key TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (org, day, key)
);

-- Businesses the website has claimed: an email, a business domain or a company, once claimed by a
-- confirmed request, is never automatic again for anyone else (repeat free use goes to staff).
CREATE TABLE reservation (
  org TEXT NOT NULL,
  kind TEXT NOT NULL,                  -- email, domain, company
  key TEXT NOT NULL,
  request_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (org, kind, key)
);

-- Zoho OAuth access token cache, so every isolate shares one token and refreshes stay within
-- Zoho's 10 per 10 minutes. lock_until coordinates one refresh at a time.
CREATE TABLE oauth_token (
  org TEXT PRIMARY KEY,
  access_token TEXT,
  expires_at INTEGER NOT NULL DEFAULT 0,
  lock_until INTEGER NOT NULL DEFAULT 0
);
