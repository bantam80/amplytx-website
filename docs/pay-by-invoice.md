# Pay by invoice (AC1-T156)

A buyer who wants to pay by invoice (Net 30) instead of by card asks for it with the form at
`/buy/invoice`. The plan and the architect's reviews (R2, R3) are in the product repo:
`plan/reports/quote-automation-plan-2026-12-17.md`.

Everything below is live in the Zoho Billing org Amplifire (665827946) since 2026-12-18 and was
tested end to end there (last run: quote EST-054181, subscription SUB-00010, invoice INV-004547,
all deleted after the test).

## The flow

1. **Form (A).** The buyer fills in `/buy/invoice`. The server checks the request, prices it from the
   agent count alone, and emails staff every detail.
2. **Automatic quote (C).** If the request passes every check, the buyer gets a single-use
   confirmation link. On Confirm, the website creates the Zoho customer (Net 30) and a subscription
   quote (reference `AMP-<request ID>`), compares it with the website price, and has Zoho email it.
   Anything that fails a check goes to staff as in A.
3. **Customer accepts the quote** on Zoho's quote page.
4. **Accepted quote to subscription (Zoho workflow).** A Zoho Billing workflow creates the
   subscription and puts the Amplytx notes and terms on its invoice. Zoho emails the Net 30 invoice.
5. **License.** The licensing webhook on the portal gives a provisional 30-day license (shown as
   Trial, Pending Payment) and emails the registration code. Payment moves the license to the full
   year.
6. **Day-30 list (B).** A daily read-only Zoho schedule emails staff the first invoices that are
   still unpaid 30 days after the invoice date. Staff void those invoices and cancel the
   subscriptions; nothing is owed and the license ends.

| Piece | Where it runs | Source |
|---|---|---|
| A, form | this website (Pages Functions) | `functions/api/invoice-request.ts`, `src/pages/buy/invoice.astro` |
| C, automatic quote | this website, D1 `amplytx-quotes` | `functions/api/invoice-confirm.ts`, `functions/_shared/*.ts`, `migrations/0001_quote_automation.sql`, `src/pages/buy/invoice-confirm.astro` |
| Accepted quote to subscription | Zoho Billing workflow | product repo `plan/reports/quote-accepted-subscription.deluge` |
| B, day-30 list | Zoho Billing schedule | product repo `plan/reports/day30-candidate-report.deluge` |
| License | portal (`ccs-api` billing webhook) | product repo `cloud/internal/billing/` |

The two Deluge scripts are on the product repo branch `claude/quote-automation-explore-682588`
until it is merged. The copy saved in Zoho is the one that runs; keep the repo copy the same.

## Turning pieces off

| To stop | Do this | What happens instead |
|---|---|---|
| Automatic quotes (C) | Set `QUOTE_AUTOMATION` to anything but `on` in `wrangler.toml` and deploy. | Every request goes to staff as in A. A confirmation link clicked later also goes to staff. |
| Automatic subscriptions | Zoho Billing > Settings > Automation > Workflow Rules: mark "Amplytx quote accepted to subscription" inactive. | Accepted quotes wait for staff: open the quote, Convert to Subscription, collect payment offline. |
| Day-30 list (B) | Zoho Billing > Settings > Automation > Schedules: mark "Amplytx day-30 list" inactive. | Staff look for unpaid first invoices by hand. |

## Website settings (A and C)

Plain variables and the D1 binding are in `wrangler.toml`, the source of truth for this Pages
project. Secrets (encrypted) are set in the Pages dashboard by the owner, never by an agent.

| Name | Kind | Needed for | Value |
|---|---|---|---|
| `turnstileSiteKey` in `src/config.ts` | public | A | Site key of the Turnstile widget "amplytx.com pay by invoice" (amplytx.com, www.amplytx.com). Empty: the form is not offered and the pricing page links to the contact form. |
| `TURNSTILE_SECRET` | secret | A | That widget's secret key. |
| `TURNSTILE_HOSTNAMES` | variable | A | Optional, e.g. `amplytx.com,www.amplytx.com`. Default: the request's own host. |
| `ZEPTOMAIL_TOKEN`, `MAIL_FROM` | secret, variable | A | Shared with the contact form. When the ZeptoMail account runs out of credits, A and C answer 502 and nothing is created. |
| `INVOICE_TO` | variable | A | Staff inbox. Default `support@amplifiresolutions.com`. |
| `CONFIRM_ZEPTOMAIL_TOKEN` | secret | C, optional | Token of a separate ZeptoMail Mail Agent for confirmation emails (R3). Default: `ZEPTOMAIL_TOKEN`. |
| D1 binding `DB` | binding | C | D1 `amplytx-quotes` (`db730f1e-9a49-473c-a7be-5570a9d220c9`), migration `0001_quote_automation.sql` applied. |
| `QUOTE_AUTOMATION` | variable | C | `on` (live). Anything else: A only. |
| `QUOTE_MAX_SEATS`, `QUOTE_DAILY_CAP`, `QUOTE_COUNTRIES` | variable | C | `100`, `5`, `US`. Above the seat cap, outside the countries, over the daily cap: staff. |
| `ZOHO_ORG_ID` | variable | C | `665827946` live (`923871168` is Beta). |
| `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` | secret | C | A Zoho Self Client grant with only `ZohoSubscriptions.customers.READ,ZohoSubscriptions.customers.CREATE,ZohoSubscriptions.quotes.READ,ZohoSubscriptions.quotes.CREATE`. These exist only as Pages secrets; Cloudflare never shows them again, so keep copies in Infisical ("Amplytx Website", prod). |
| `ZOHO_PLAN_ITEM_ID`, `ZOHO_SEAT_ITEM_ID` | variable | C | Live: `1294623000012452010` (plan `ccs-platform`), `1294623000012452018` (add-on `ccs-agent-seat`). |
| `ZOHO_PAYMENT_TERMS`, `ZOHO_PAYMENT_TERMS_LABEL` | variable | C | Default `30`, `Net 30`. |
| `ZOHO_API_BASE`, `ZOHO_ACCOUNTS_URL` | variable | C | Defaults `https://www.zohoapis.com/billing/v1`, `https://accounts.zoho.com`. |

The website deploy token has no D1 rights. D1 changes (migrations, test cleanup) are run in the
Cloudflare dashboard: Storage & Databases > D1 > amplytx-quotes > Console.

## Checks a request goes through (A and C)

- Server: body size, field lengths, whole-number seats, a country from the list, the seat-count
  confirmation, no control or direction-changing characters, no links or markup in names and
  addresses, honeypot, Turnstile with hostname and action `invoice_request`.
- Price: `yearlyQuote` from `src/lib/pricing.js`, seats only; nothing about money from the browser is used.
- To staff instead of automatic (C): more seats than `QUOTE_MAX_SEATS`, a country outside
  `QUOTE_COUNTRIES`, free or disposable mail, any text in "Anything else" (notes), a purchase order
  number, the daily cap, an earlier website request for the same email, domain or company (D1
  reservation), any match with an existing Zoho customer by email, email domain or company name, a
  customer list that could not be read to its end, any Zoho answer that was lost or refused, and a
  draft whose figures differ.
- Rate limits: per address 3, per domain 6, per IP 8, overall 100 submissions per Eastern day.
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

## Accepted quote to subscription (Zoho workflow)

Zoho raises the Net 30 invoice only when an accepted quote becomes a subscription, and the org's
auto-convert setting is off (it is org-wide and would also convert Amplifire's own quotes). This
workflow converts only the website's quotes.

| Item | Live value |
|---|---|
| Workflow rule | "Amplytx quote accepted to subscription", ID `1294623000012452195`, active |
| Trigger | Module Quote, rule type Edit, field Status changed; criteria status is accepted AND reference number starts with `AMP-`; runs only the first time a quote meets it |
| Custom function | `amplytx_quote_accepted_subscription`, ID `1294623000012452192` |
| Connection | `amplytx_billing_convert` (Zoho OAuth), scopes `ZohoSubscriptions.quotes.READ`, `ZohoSubscriptions.subscriptions.CREATE`, `ZohoSubscriptions.invoices.READ`, `ZohoSubscriptions.invoices.UPDATE`, nothing else |
| Staff email | `support@amplifiresolutions.com` (Beta runs mail the operator and add `[BETA]`) |

### What the function does

1. Reads the quote again and converts it only if it is clean: status accepted, reference `AMP-`,
   a new-subscription quote, USD, Net 30, exactly two lines (plan `ccs-platform` x1 and 1 to 100
   agent seats). A quote that already has a subscription or invoice is left alone without an email.
2. Creates the subscription from the quote (`subscription_estimate_id`), plan `ccs-platform` x1,
   the agent seats as add-on `ccs-agent-seat` (Zoho drops the quote's add-on lines otherwise; the
   volume price applies), `auto_collect` false, reference ID = the quote's `AMP-` reference.
3. Replaces the invoice's notes and terms. Zoho gives an API-made subscription's invoice the org's
   default notes and terms, which are Amplifire's (amplifiresolutions.com/legal). The function sets:
   - Customer Notes: "<n> agent seats. The agent quantity must match your FortiVoice call center
     agent license count. Payment terms: Net 30. Your license runs for 30 days while this invoice
     is open. If it is not paid within 30 days, the license ends and nothing is owed. Once it is
     paid, the license runs for the full year."
   - Terms & Conditions: "Amplytx CC Studio is a brand of Amplifire, Inc. This invoice is governed
     by the Amplytx CC Studio terms of service at https://amplytx.com/terms/."

   Only notes, terms and a reason are sent; lines and totals stay as Zoho made them.
4. Compares the subscription amount with the quote total.
5. Emails staff (below).

A lost answer from Zoho is checked on the quote and never repeated, so a retry cannot make a
second subscription.

### Staff emails and what to do

| Subject starts with | Meaning | Staff action |
|---|---|---|
| "Amplytx quote EST-… accepted: subscription SUB-… created" | Converted, totals match, Amplytx notes and terms on the invoice. | None, unless the invoice shows up on the day-30 list. |
| the same, ending "(invoice terms need staff)" | Converted, but the invoice still has the Amplifire notes and terms. | Edit the invoice in Billing and paste the notes and terms the email quotes. |
| "… subscription created (answer lost, checked)" | Zoho's answer was lost but the quote now has a subscription. | Check the subscription and its invoice, and set the Amplytx terms on the invoice. |
| "Amplytx quote accepted, needs staff: EST-…" | A check failed, Zoho refused, or the subscription amount differs from the quote. | Read the reasons. If no subscription was made and the quote is right: open the quote, Convert to Subscription, collect payment offline, then check the seats and set the Amplytx notes and terms on the invoice. If a subscription was made with the wrong amount: fix or void its invoice and correct the subscription before the customer pays. |

### Limits

- Zoho emails the invoice the moment the subscription is created, before the function changes the
  notes and terms. That first email (and any PDF attached to it) may still show the Amplifire text;
  the online invoice and later PDFs show the Amplytx text.
- Renewal, seat-addition and card-checkout invoices are not made by this function and still get the
  org's default (Amplifire) notes and terms.
- Zoho syncs each new Billing customer to Zoho CRM (an account and a contact).

### Changing the function

Edit `plan/reports/quote-accepted-subscription.deluge` in the product repo, then paste it into
the custom function `amplytx_quote_accepted_subscription` (Zoho Billing > Settings > Automation >
Workflow Rules > the rule > its action) and Save, or save it through the Zoho Billing connector. Keep these Deluge rules in mind:

- The connection name must be written out in each `invokeurl` (`connection:"amplytx_billing_convert"`);
  Deluge refuses a name held in a variable.
- A new scope needs the owner: Settings > Developer Data > Connections > `amplytx_billing_convert`
  > Edit, add the scope, Save, then Connect again and Accept.

## Day-30 list (B)

| Item | Live value |
|---|---|
| Schedule | "Amplytx day-30 list", ID `1294623000012452164`, daily 07:30 America/New_York, weekends included |
| Function | `amplytx_day_30_list`, ID `1294623000012452162` |
| Connection | `amplytx_billing_read`, scopes `ZohoSubscriptions.invoices.READ` and `ZohoSubscriptions.subscriptions.READ` only |
| Email | to `support@amplifiresolutions.com`, subject "Daily day-30 list …" |

It is read-only: it never voids, cancels or changes anything. The email has two lists:

- **Candidates:** the first invoice of a new subscription (Zoho `transaction_type` "new"), plan
  `ccs-platform`, `auto_collect` false, invoice date 30 or more days ago, nothing paid, no ACH
  payment in progress. Staff action: void the invoice, then cancel the subscription now (not at
  term end). Nothing is owed; the provisional 30-day license has already ended.
- **Look at these by hand:** close but not clean (partly paid, ACH in progress, several
  subscriptions, missing fields, a subscription no longer live). Decide case by case.

Renewal, upgrade, seat-addition and one-time invoices, card subscriptions and the trial plan are
never listed. In the live org the age limit cannot go below 30 days, whatever the script says.

## Testing in the live org and cleaning up

A live test creates real records. Run it only with the owner's go-ahead, and delete the records
only on the owner's OK.

1. Submit `/buy/invoice` from a normal browser (Turnstile needs a person) with a test company,
   a test inbox on a domain that is not free mail and not an existing Zoho customer, and nothing in
   "Anything else" (any note sends the request to staff). Expect `?sent=confirm`.
2. Click Confirm in the email, then accept the quote from Zoho's quote email.
3. Check: the quote (reference `AMP-…`), the subscription (live, Net 30, `auto_collect` false, the
   right seats and total), the invoice (Amplytx notes and terms), the staff email, and in the
   portal log `subscription_created` applied with "provisional license: waiting for invoice … to be paid".

Cleanup, in this order (Zoho refuses most deletes otherwise):

1. Zoho Billing: cancel the subscription now, void its invoice, delete the invoice, delete the
   subscription, delete the quote, delete the customer.
2. Zoho CRM: delete the synced contact and account (they go to the CRM recycle bin).
3. Portal: check `subscription_cancelled` was applied, then remove the test tenant and its license
   (keep a CSV copy first).
4. D1 `amplytx-quotes` (dashboard Console): delete the test `quote_request` rows, the
   `reservation` rows for the test email, domain and company (while they stay, any new request
   from that domain goes to staff), and that day's `counter` rows.

## Setup record

All of this was done on 2026-12-18. It is kept so the setup can be rebuilt.

1. **Turnstile widget (A).** Cloudflare dashboard > Turnstile > Add widget: name
   `amplytx.com pay by invoice`, hostnames `amplytx.com` and `www.amplytx.com`, mode Managed. The
   site key goes in `src/config.ts`; the secret key is the Pages secret `TURNSTILE_SECRET`.
2. **D1 database (C).** Storage & Databases > D1 > Create, name `amplytx-quotes`; apply
   `migrations/0001_quote_automation.sql` in its Console (the deploy token has no D1 rights).
3. **Zoho Self Client (C).** https://api-console.zoho.com > Add Client > Self Client. Generate
   Code with scope
   `ZohoSubscriptions.customers.READ,ZohoSubscriptions.customers.CREATE,ZohoSubscriptions.quotes.READ,ZohoSubscriptions.quotes.CREATE`,
   the Amplifire Billing organization, 10 minutes. Within 10 minutes, in PowerShell:
   `Invoke-RestMethod -Method Post -Uri https://accounts.zoho.com/oauth/v2/token -Body @{grant_type='authorization_code'; client_id='<Client ID>'; client_secret='<Client Secret>'; code='<code>'}`
   The answer has a `refresh_token`. Add the Pages secrets `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`,
   `ZOHO_REFRESH_TOKEN`.
4. **Day-30 list (B).** Zoho Billing > Settings > Developer Data > Connections > Create
   Connection > Zoho Billing (Zoho OAuth): name `amplytx_billing_read`, the two read scopes, Create
   and Connect, Accept. Then Settings > Automation > Schedules > New Schedule: name
   `Amplytx day-30 list`, daily, 07:30; paste `plan/reports/day30-candidate-report.deluge`; Save.
5. **Accepted quote to subscription.** Connections > Create Connection > Zoho Billing (Zoho
   OAuth): name `amplytx_billing_convert`, the four scopes above, Create and Connect, Accept (if it
   stays "disconnected", press Connect again). Then Settings > Automation > Workflow Rules > New
   Rule: module Quote, Edit, Status changed, the criteria above, first time only, action a custom
   function with `plan/reports/quote-accepted-subscription.deluge`; Save and activate.
6. **API usage alerts.** Zoho Billing > Settings > Developer Data > API Usage > Notifications:
   thresholds 50%, 80% and 100% to the Admin role. The live allowance is 50,000 calls a day.

## Tests

`npm test` runs `tests/invoice.test.mjs`: the D1 conditions on node:sqlite with the real migration,
and the Zoho flow and both endpoints against a fake Zoho, ZeptoMail and Turnstile. The Zoho workflow
and the day-30 list have no automated tests; they are checked with a live test as above.
