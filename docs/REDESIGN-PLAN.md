# Amplytx website redesign and go-to-market plan

Written 2026-11-21 (web developer and SEO view). Status: proposal for owner approval. Nothing here is built yet except the icon set (Phase 0).

## 1. Goal and constraints

Make amplytx.com look and behave like a real SaaS product site, stay small, rank for FortiVoice contact-centre searches, and be easy to point to from every forum, partner page and directory where FortiVoice, UC and contact-centre people gather.

Hard constraints (these keep it small and fast):

- About 12 core pages plus a handful of articles. Static HTML from Astro on Cloudflare Pages. No framework on the client, no third-party scripts.
- Page weight under 150 KB, no layout shift, Lighthouse 95+ on all four scores, WCAG 2.2 AA.
- One brand: the logo in `brand/amplytx-logo.png` (blue and orange). Product name **Amplytx CC Studio**. Company **Amplytx**.
- Every claim must be true of what is tested. See section 7.

## 2. Positioning

- **Who it is for**: FortiVoice administrators and IT managers who need real wallboards and reports; contact-centre managers; FortiVoice resellers and MSPs who need to give their customers reporting.
- **One-line promise**: Live wallboards and reports for FortiVoice, running on your own network. Your call data never leaves it.
- **Three proof points**: live (sub-second to a few seconds, per the data source); private (appliance-first, data stays on your VM); simple to buy (one platform fee plus a small per-agent price, volume discounts).
- **Tone**: plain, specific, no buzzwords. Show the product, not stock photos.

## 3. Information architecture (small)

| Page | Purpose | Primary search intent |
|---|---|---|
| `/` Home | Pitch, product shot, three proof points, pricing teaser, CTA | brand and "FortiVoice wallboard" |
| `/product` | Wallboards, reports, Ask (plain-language questions), SSO, roles | "FortiVoice reporting software" |
| `/fortivoice-wallboard` | Landing page for the main keyword | "FortiVoice wallboard", "real-time dashboard" |
| `/fortivoice-call-center-reporting` | Historical reports, SLA, abandon rate, agent activity | "FortiVoice call centre reports" |
| `/compatibility` | Honest matrix: FortiVoice versions and platforms, what is tested | "FortiVoice 7.4 reporting" |
| `/security` | Data stays on the appliance, what the portal sees, sign-in, hosting | trust and procurement |
| `/pricing` | Plans, calculator, buy button | "FortiVoice reporting pricing" |
| `/partners` | Reseller and MSP programme (10/20/30% tiers), co-marketing kit | partner acquisition |
| `/resources` and `/resources/<slug>` | Articles, KPI cheat sheet, install guide, FAQ | the long tail |
| `/contact`, `/demo` | Demo request and trial; lead goes to Zoho CRM | conversion |
| `/privacy`, `/terms` | Legal (privacy text already drafted) | trust |

## 4. Look and feel

- Dark-first with a light mode. Palette taken from the logo: blue `#2f55b8`-ish and orange `#f26a10`-ish (sample exact values from the master file), deep navy background, high-contrast text.
- Hero: a real wallboard screenshot from the lab appliance (no customer data), framed as a browser window, with a short looping video below the fold (MP4/WebM, lazy loaded).
- Sections in this order: hero, trust strip (compatible versions, "data stays on your network"), problem and solution, feature grid with screenshots, how it works in three steps, pricing teaser, FAQ, closing CTA, full footer with sitemap.
- Self-hosted variable font (Inter or system stack), CSS only, `<details>` for FAQ, no carousels.
- Components built once and reused: Section, FeatureGrid, ProductShot, PriceCard, Faq, CtaBand, Breadcrumbs.

## 5. SEO plan

**Keyword clusters** (volumes are unmeasured; validate in Search Console and a keyword tool before committing):
FortiVoice wallboard, FortiVoice real-time dashboard, FortiVoice call centre reporting, FortiVoice queue statistics, FortiVoice agent reports, FortiVoice CDR analytics, FortiVoice SLA report, FortiVoice ACD, FortiVoice contact centre.

**Technical**
- `@astrojs/sitemap`, `robots.txt`, canonical on every page, clean URLs, 301s for any change.
- Structured data: Organization, SoftwareApplication (with Offer), FAQPage, BreadcrumbList, Article.
- Open Graph and Twitter cards on every page (base set is done in Phase 0; add per-page images later).
- Images through Astro's built-in optimiser (AVIF/WebP, width and height set). Preload the hero image and the font.
- Caching headers in `_headers`; Cloudflare handles Brotli and HTTP/3.
- Add `llms.txt` and keep definitional, quotable answers at the top of each page (helps AI answer engines).
- Verify the domain in Google Search Console and Bing Webmaster Tools by DNS; submit the sitemap; use IndexNow.

**Content** (the long tail that brings the people who need us)
1. What reporting FortiVoice includes and what it does not.
2. How to build a FortiVoice wallboard.
3. Contact-centre KPIs explained: service level, abandon rate, average speed of answer, occupancy.
4. FortiVoice CDR fields reference.
5. FortiVoice call-queue reporting: a worked example.
6. Wallboard design best practices.
7. A guide for MSPs: reporting for FortiVoice customers.
8. Why reporting should stay on your network.
9. Migrating from another PBX to FortiVoice and what to report on.
10. A downloadable KPI cheat sheet (the lead magnet).

**Measurement**: Search Console, Cloudflare Web Analytics (cookieless). The privacy policy currently says the site uses no analytics, so the text must be updated first if analytics are added.

## 6. Distribution: where to market it

Verified in research on 2026-11-21: the official **Fortinet Community** has a FortiVoice board where administrators ask the exact questions this product answers ([community.fortinet.com](https://community.fortinet.com/t5/Support-Forum/bd-p/fortinet-discussion)). Fortinet also runs a technology-partner programme ([Open Ecosystem Partners](https://www.fortinet.com/partners/technology-alliances)); the search did not return its entry requirements, so ask a Fortinet partner manager. FortiVoice is also sold through distributors such as Carahsoft (government). Everything else below is a target to confirm, not a verified listing.

**Fortinet ecosystem**
- Fortinet Community FortiVoice board and Support Forum: answer questions helpfully and disclose affiliation; no drive-by promotion.
- Fortinet technology-partner / Fabric-Ready / Open Ecosystem programme: apply once the compatibility matrix is solid.
- Fortinet distributors and resellers: the partner programme and co-marketing kit on `/partners`.
- Fortinet events and regional partner days; FortiVoice customer-reference programme.

**UC and contact-centre media and events**: No Jitter, UC Today, CX Today, Channel Futures, CRN, ICMI, Contact Center Pipeline; Enterprise Connect and Customer Contact Week as event targets. Offer byline articles and data-backed stories, not press releases.

**Communities** (read each one's self-promotion rules first): r/sysadmin, r/voip, r/msp, Spiceworks, MSP Slack and Discord groups, LinkedIn groups for UC and contact centre. I could not confirm a FortiVoice-specific subreddit.

**Marketplaces and directories**: G2, Capterra and Software Advice and GetApp, TrustRadius, SourceForge, AlternativeTo, SaaSHub, Product Hunt. Later and optional: AWS and Azure marketplaces for the appliance image.

**Paid, small and exact**: Google Ads on exact-match FortiVoice terms; LinkedIn by job title (telecom manager, IT director, contact-centre manager).

**Operating rules**
- One tagged landing URL per channel (`?utm_source=...`), all feeding the same Zoho lead record.
- Reviews: ask the first real customers for G2 and Capterra reviews.
- Video: a two-minute demo on YouTube, embedded on the site with a lightweight facade.

## 7. Risks and things that must be right first

1. **Trademark.** "FortiVoice" and the Fortinet logo belong to Fortinet. Their legal page says marks may not be used without written consent ([fortinet.com/legal](https://www.fortinet.com/legal)). Use "for FortiVoice" only to describe compatibility, never the Fortinet logo, never a name that implies we are Fortinet. Add the footer line "Amplytx is not affiliated with or endorsed by Fortinet." Ask brand@fortinet.com or the partner manager for written guidance. Have counsel review before launch.
2. **"All FortiVoice platforms."** The product is built and tested against FortiVoice 7.4.x on-premises systems. Claims about FortiVoice Cloud, hardware models, other versions or FortiVoice UC must not be made until tested. The `/compatibility` page states exactly what is tested; "planned" is allowed, "supported" is not.
3. **Real screenshots.** The redesign needs real wallboard and report screenshots from the lab appliance. No customer data.
4. **Open owner inputs**: Zoho checkout and portal URLs, lead webhook, partner terms, analytics decision, a recorded demo, first customer quotes.
5. **Product name**: the site now says Amplytx CC Studio (commit `343d2c6`); keep every page and image consistent.

## 8. Phases

| Phase | Work | Size |
|---|---|---|
| 0 | New logo everywhere (favicons, header, share image, manifest) | done 2026-11-21 |
| 1 | Design system, new Home, Product, Pricing, Security, Compatibility; sitemap, robots, structured data | about 3 to 4 days |
| 2 | Two landing pages for the main keywords, resources section, six articles, KPI cheat sheet | about 3 to 4 days |
| 3 | Partners page, demo and trial flow wired to Zoho, Turnstile on forms, video | about 2 days |
| 4 | Directory listings, Fortinet Community presence, media outreach, Search Console review | ongoing |

## 9. Success measures (first 90 days)

Lighthouse 95+; all core pages indexed; rankings for the exact-match FortiVoice terms in the top ten; a steady count of demo requests per month from tagged channels; at least five directory reviews; one partner or distributor conversation started.
