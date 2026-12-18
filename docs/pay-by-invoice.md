# Pay by invoice (AC1-T156)

The form at `/buy/invoice` lets a buyer ask to pay by invoice (Net 30) instead of by card. The plan
and the architect's reviews (R2, R3) are in the product repo: `plan/reports/quote-automation-plan-2026-12-17.md`.

| Piece | What it does | Files |
|---|---|---|
| A | Checks the request, prices it on the server from the agent count alone, emails staff. | `functions/api/invoice-request.ts`, `src/pages/buy/invoice.astro` |
| C | For a request that passes every check: emails a single-use confirmation link; on Confirm, creates the Zoho customer and a draft subscription quote, compares it with the website price, then has Zoho email it. Anything else goes to staff as in A. | `functions/api/invoice-confirm.ts`, `functions/_shared/*.ts`, `migrations/0001_quote_automation.sql`, `src/pages/buy/invoice-confirm.astro` |

Turning C off (`QUOTE_AUTOMATION` not `on`) falls back to A at once; a confirmation link clicked
after that also goes to staff. Nothing in C accepts a quote or converts it to a subscription:
staff convert accepted quotes until the Beta acceptance tests prove automatic conversion is safe.

## Settings

Plain variables and the D1 binding are in `wrangler.toml`; secrets (encrypted) are set in the Pages dashboard and kept in Infisical.

| Name | Kind | Needed for | Value |
|---|---|---|---|
| `turnstileSiteKey` in `src/config.ts` | public | A | Site key of a Turnstile widget for amplytx.com and www.amplytx.com. Empty: the form is not offered and the pricing page keeps linking to the contact form. |
| `TURNSTILE_SECRET` | secret | A | That widget's secret key. |
| `TURNSTILE_HOSTNAMES` | variable | A | Optional, e.g. `amplytx.com,www.amplytx.com`. Default: the request's own host. |
| `ZEPTOMAIL_TOKEN`, `MAIL_FROM` | secret, variable | A | Already set for the contact form. |
| `INVOICE_TO` | variable | A | Staff inbox. Default `support@amplifiresolutions.com`. |
| `CONFIRM_ZEPTOMAIL_TOKEN` | secret | C, optional | Token of a separate ZeptoMail Mail Agent for confirmation emails (R3). Default: `ZEPTOMAIL_TOKEN`. |
| D1 binding `DB` | binding | C | A D1 database with `migrations/0001_quote_automation.sql` applied. |
| `QUOTE_AUTOMATION` | variable | C | `on` to enable C. Anything else: A only. |
| `QUOTE_MAX_SEATS`, `QUOTE_DAILY_CAP`, `QUOTE_COUNTRIES` | variable | C | Defaults 100, 5, `US`. Above the seat cap, outside the countries, over the daily cap: staff. |
| `ZOHO_ORG_ID` | variable | C | `665827946` live, `923871168` Beta. |
| `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` | secret | C | A Zoho Self Client grant with only `ZohoSubscriptions.customers.READ,ZohoSubscriptions.customers.CREATE,ZohoSubscriptions.quotes.READ,ZohoSubscriptions.quotes.CREATE`. |
| `ZOHO_PLAN_ITEM_ID`, `ZOHO_SEAT_ITEM_ID` | variable | C | Item IDs of plan `ccs-platform` and add-on `ccs-agent-seat` in that org (Beta: `120129000000133010`, `120129000000133018`). |
| `ZOHO_PAYMENT_TERMS`, `ZOHO_PAYMENT_TERMS_LABEL` | variable | C | Default `30`, `Net 30`. Live stores its Net 30 as 29 days: compare a generated due date before choosing. |
| `ZOHO_API_BASE`, `ZOHO_ACCOUNTS_URL` | variable | C | Defaults `https://www.zohoapis.com/billing/v1`, `https://accounts.zoho.com`. |

## Checks a request goes through

- Server: body size, field lengths, whole-number seats, a country from the list, the seat-count
  confirmation, no control or direction-changing characters, no links or markup in names and
  addresses, honeypot, Turnstile with hostname and action `invoice_request`.
- Price: `yearlyQuote` from `src/lib/pricing.js`, seats only; nothing about money from the browser is used.
- To staff instead of automatic (C): more seats than `QUOTE_MAX_SEATS`, a country outside
  `QUOTE_COUNTRIES`, free or disposable mail, notes, a purchase order number, the daily cap, an
  earlier website request for the same email, domain or company (D1 reservation), any match with an
  existing Zoho customer by email, email domain or company name, a customer list that could not be
  read to its end, any Zoho answer that was lost or refused, and a draft whose figures differ.
- Rate limits (C): per address 3, per domain 6, per IP 8, overall 100 submissions a day.
- Confirmation: the link's secret is after `#` (never in a log or Referer), opening it changes
  nothing, a same-origin POST claims it once in D1 with the quote slot in the same batch, a second
  submission replaces the earlier link, links expire after 24 hours.
- Zoho: one shared token in D1 (at most 8 refreshes per 10 minutes), the full customer list read at
  confirmation (about 5 calls per 1,000 customers; Zoho's email and company filters are ignored, so
  matching is done here), customer and quote created once each, a lost answer looked up (customer by
  email, quote by reference `AMP-<request ID>`) and never repeated.

One change from R3: R3 proposed a daily customer index refreshed on a schedule. Pages Functions have
no schedule, and at pilot volume a complete read at each confirmation is fresher and cheap, so C reads
the whole list every time and keeps only its own reservations in D1.

## Owner steps before going live

`wrangler.toml` is the source of truth for this Pages project, so plain variables and the D1
binding live there (already filled in for the live org, with `QUOTE_AUTOMATION = "off"`).
Only secrets go in the dashboard. Secrets are typed by the owner, never by an agent.

1. **Turnstile widget (blocks A, and so C).** Cloudflare dashboard, Amplifire account >
   Turnstile > Add widget. Name `amplytx.com pay by invoice`; hostnames `amplytx.com` and
   `www.amplytx.com`; mode Managed; Create. Then:
   - send the **Site Key** to the agent (it is public; it goes in `src/config.ts`);
   - copy the **Secret Key**: Workers & Pages > amplytx-website > Settings > Variables and
     Secrets > Add > Type **Secret**, name `TURNSTILE_SECRET`, paste, Save (Production). Keep a
     copy in Infisical.
2. **D1 database (blocks C).** Either give the website deploy token D1 rights (My Profile >
   API Tokens > the amplytx-website deploy token > Edit > Add permission: Account, D1, Edit >
   Continue to summary > Update token), and the agent creates the database and applies the
   migration; or create it yourself: Storage & Databases > D1 SQL Database > Create, name
   `amplytx-quotes`, Create, and send the agent its Database ID.
3. **Zoho Self Client (blocks C).** https://api-console.zoho.com > Add Client > Self Client >
   Create. Generate Code tab: Scope
   `ZohoSubscriptions.customers.READ,ZohoSubscriptions.customers.CREATE,ZohoSubscriptions.quotes.READ,ZohoSubscriptions.quotes.CREATE`,
   duration 10 minutes, description `amplytx website quotes`, Create, choose the Amplifire Zoho
   Billing organization, copy the code. Within 10 minutes, in PowerShell:
   `Invoke-RestMethod -Method Post -Uri https://accounts.zoho.com/oauth/v2/token -Body @{grant_type='authorization_code'; client_id='<Client ID>'; client_secret='<Client Secret>'; code='<code>'}`
   It answers with a `refresh_token`. Add three Secrets as in step 1: `ZOHO_CLIENT_ID`,
   `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`. Keep copies in Infisical.
4. **Day-30 list (B).** Zoho's API refused to create a schedule (even a one-line one), so it is
   made in Zoho Billing itself, live org: Settings > Developer Data > Connections > Create
   Connection > Zoho Billing (Zoho OAuth) > name `amplytx_billing_read`, scopes
   `ZohoSubscriptions.invoices.READ` and `ZohoSubscriptions.subscriptions.READ` only > Create
   and Connect > Accept. Then Settings > Automation > Schedules > New Schedule: name
   `Amplytx day-30 list`, daily, 07:30, starting tomorrow; paste the script from the product
   repo `plan/reports/day30-candidate-report.deluge`; Save; Execute once to see the email reach
   support@amplifiresolutions.com.
5. **API usage alerts.** Zoho Billing > Settings > Developer Data > API Usage > Notifications:
   add a monitored recipient, thresholds 50%, 70% and 90% (or keep 80% and 100%), Save.

After 1, the agent puts the site key in `src/config.ts` and deploys: A is live. After 2 and 3,
the agent uncomments the D1 binding, sets `QUOTE_AUTOMATION = "on"`, deploys, and runs one test
from the live site with a test company and the owner's test inbox.

## Tests

`npm test` runs `tests/invoice.test.mjs`: the D1 conditions on node:sqlite with the real migration,
and the Zoho flow and both endpoints against a fake Zoho, ZeptoMail and Turnstile.
