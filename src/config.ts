// Single place for every outward link and number the site uses.
// Every value containing REPLACE is a placeholder for the owner to fill in; scripts/deploy.mjs
// refuses to deploy while any built page still contains REPLACE.
export const site = {
  // Amplytx is a brand of Amplifire, Inc., not a company or legal entity of its own (owner,
  // 2026-12-16). Use `brand` for the name shown on the site and `legal.entityName` wherever a
  // company is meant: copyright, contracting party, data controller, schema.org Organization.
  brand: 'Amplytx',
  product: 'Amplytx CC Studio',
  tagline: 'Live contact center wallboards and reports for FortiVoice, on a box in your own network.',
  url: 'https://amplytx.com',
  portalUrl: 'https://portal.amplytx.com',
  // Zoho Billing customer portal of the LIVE organization (Amplifire 665827946), where customers
  // see invoices, change the payment method and renew. Zoho Billing > Settings > Customer Portal
  // shows the URL. The live org serves its pages on its own domain, billing.amplifiresolutions.com
  // (the Beta org on billing.zohosecure.com). The portal is the live org's existing one, shared
  // with Amplifire VoiceOS customers; the licensing service's CCS_ZOHO_PORTAL_URL is the same URL.
  // Sign-in page checked 2026-12-13. Never put the Beta org's here (Beta, for local tests only:
  // https://billing.zohosecure.com/portal/amplifirebetatest).
  zohoCustomerPortalUrl: 'https://billing.amplifiresolutions.com/portal/amplifireportal',
  // Where customers download the appliance after buying: the /download page, which lists the
  // image files of `appliance.version` below. The registration email links here too
  // (CCS_APPLIANCE_DOWNLOAD_URL in the licensing service).
  applianceDownloadUrl: 'https://amplytx.com/download/',
  // Sender of the registration code email after payment: the address the licensing service sends from
  // (verified in ZeptoMail). The website forms send from it too (functions/api/contact.ts DEFAULT_FROM).
  registrationEmailFrom: 'noreply@amplytx.com',
  // The one public contact address: a real, monitored Amplifire inbox (owner, 2026-12-16). There is
  // no other public inbox, and none on amplytx.com. The contact form delivers here too (functions/api/contact.ts).
  contactEmail: 'support@amplifiresolutions.com',
  // Amplifire's support ticket portal; support hours Monday to Friday, 8 AM to 5 PM Eastern (owner, 2026-12-16).
  supportPortalUrl: 'https://support.amplifiresolutions.com/',
  // Cloudflare Turnstile site key (public) of the widget on the "Pay by invoice" form, /buy/invoice.
  // Its secret is the Pages secret TURNSTILE_SECRET. Empty: the form is not offered and the pricing
  // page keeps linking "Ask for a quote" to the contact form. A build can set it with the
  // environment variable PUBLIC_TURNSTILE_SITE_KEY (local tests use Cloudflare's test key).
  turnstileSiteKey: '0x4AAAAAAG1MW3uj_D05F5rj',
  // Partner applications from /partners are emailed here by functions/api/partner.ts (owner, 2026-12-16).
  // Not shown on any page; PARTNER_TO (Pages variable) overrides it.
  partnerApplicationsTo: 'eday@amplifiresolutions.com',
  // Live demos: a 30-minute Microsoft Teams call booked through Calendly (owner, 2026-12-16).
  // Shown as a "Book a demo" link, never as the written-out address.
  demoBookingUrl: 'https://calendly.com/amplifiresupport/30min',
};

// Zoho Billing hosted checkout. The Buy button on /pricing goes to
// baseUrl + planCode + ?<seat add-on and quantity>, built by checkoutUrl() in src/lib/pricing.js.
// One appliance per order: a standby appliance is left for a later release (owner, 2026-12-13).
// The redirect after payment is set on the Zoho PRODUCT, not in Settings > Hosted Payment Pages:
// Product Catalog > Products > Amplytx CC Studio > Edit > Redirection URL =
// https://amplytx.com/buy/thank-you (set in the Beta and the live org, 2026-12-13).
export const zohoCheckout = {
  // The LIVE organization's (Amplifire 665827946) hosted payment page URL up to (not including)
  // the plan code, ending in '/': the ccs-platform plan > Share Hosted Payment Page link. The live
  // org serves it on its custom domain billing.amplifiresolutions.com; the domain is not fixed
  // anywhere else, so take it from Zoho as shown. Checked 2026-12-13 without paying:
  // ?addon_code[0]=ccs-agent-seat&addon_quantity[0]=30 shows 30 seats, $1,069.20, total $3,569.20.
  // Never put the Beta org's page here. Beta (Amplifire_Beta 923871168), for local tests only:
  // https://billing.zohosecure.com/subscribe/c5d0d63cf5b5447dcd3a0ae3dfda8f206a2bba0f6b053217afe8ded60e8a6aa6/
  baseUrl: 'https://billing.amplifiresolutions.com/subscribe/1a61e28303fa9e85cf67082958d199e38dcfc5faa1a502c5ad482bf477cf719e/',
  // Plan and add-on codes. The licensing service maps these exact codes; do not rename them.
  planCode: 'ccs-platform',
  seatAddonCode: 'ccs-agent-seat',
  // Query parameter names the hosted page reads to preselect the seat add-on and its quantity.
  // Checked 2026-12-13 on both the Beta and the live hosted page: ?addon_code[0]=ccs-agent-seat&
  // addon_quantity[0]=30 opens checkout with 30 seats at $35.64 ($3,569.20 with the platform fee).
  seatCodeParam: 'addon_code[0]',
  seatQuantityParam: 'addon_quantity[0]',
};

// Appliance images for /download, hosted in the Cloudflare R2 bucket behind downloadsBaseUrl
// (owner decision 2026-12-13, Zoho task AC1-T9). Each release is a folder named by its version,
// holding what infra/appliance/image/build.sh writes (Fortivoice CC Studio repo):
// ccs-appliance_<version>.{ova,qcow2,vhdx}, SHA256SUMS and SHA256SUMS.sig.
export const appliance = {
  downloadsBaseUrl: 'https://downloads.amplytx.com/',
  // Version of the release customers download: r1061 (product commit 30747f8), published to
  // stable and uploaded 2026-12-19 (replaces the launch image r910). Change it only after the new
  // release's folder is in the bucket and its SHA256SUMS.sig verifies against public/cosign.pub.
  version: '20261219.30747f804ffe-r1061',
  // The Amplytx release public key (AWS KMS alias/ccs-cosign, key ceremony 2026-12-14), the same
  // cosign.pub every image pins for updates. Served from this site, not from the downloads
  // bucket, so a copied bucket cannot swap it (product repo docs/install/verify-download.md and
  // docs/runbooks/tuf-keys.md step 9). keyFingerprint is the SHA-256 of its DER form:
  // openssl pkey -pubin -in cosign.pub -outform DER | sha256sum
  releaseKeyPath: '/cosign.pub',
  releaseKeyFingerprint: '837ce5f86934484cc5fd5afb57c3e6050d964729cbf820981c3c1b92e1805486',
  images: [
    { format: 'ova', label: 'VMware ESXi / vSphere (OVA)' },
    { format: 'vhdx', label: 'Microsoft Hyper-V, generation 2 (VHDX)' },
    { format: 'qcow2', label: 'Proxmox VE / KVM (QCOW2)' },
  ],
};

export const pricing = {
  platformPerYear: 2500,
  perAgentPerMonth: 3,
  // 1% off every seat for each full 25 agents, capped at 20% (from 500 agents). The live
  // estimate itself comes from src/lib/pricing.js, which is tested against the licensing service.
  discountPer25Agents: 0.01,
  maxDiscount: 0.2,
  maxDiscountFromAgents: 500,
  trialDays: 30,
};

// Facts the privacy policy and terms need. Empty strings render as a highlighted gap marked
// data-missing, and scripts/deploy.mjs refuses to deploy while any page still has one.
// Company facts come from Amplifire's own legal terms (https://amplifiresolutions.com/legal,
// Standard Terms REV 2026.02, effective 1 January 2026); never invent them here.
export const legal = {
  entityName: 'Amplifire, Inc.', // registered legal name of the company that owns the Amplytx brand
  dba: 'Amplifire Solutions', // Amplifire's trade name, as its Standard Terms give it
  // Postal address for privacy requests and legal notices, confirmed by the owner on 2026-12-16.
  // (Amplifire's own legal page still gives an older notice address; this one is current.)
  postalAddress: '2100 Westshore Dr #1016, Cumming, GA 30041',
  privacyEmail: 'support@amplifiresolutions.com', // inbox that handles privacy requests and legal-notice copies
  amplifireLegalUrl: 'https://amplifiresolutions.com/legal',
  // Governing law and courts: as in Amplifire's Standard Terms section 16.
  governingLaw: 'the State of Georgia, USA',
  venue: 'the state and federal courts located in Forsyth County, Georgia',
  effectiveDate: '16 December 2026', // privacy policy; set to the day the owner approves the text
  termsEffectiveDate: '16 December 2026', // terms; set to the day the owner approves the text
  securityLogRetentionDays: 90, // approved with the policy text 2026-11-18
  requestResponseDays: 30, // approved with the policy text 2026-11-18
};

// The 60-second product video on /product/ (W9). Its words, captions and transcript are in
// src/data/video.ts. The player loads nothing until a visitor presses Play (DemoVideo.astro).
// `src` is a placeholder until the recording is approved, so scripts/deploy.mjs refuses to deploy
// any build that shows the player. Then set it to the uploaded file, either in the downloads bucket
// (Cloudflare R2, https://downloads.amplytx.com/video/<name>.mp4, recommended: it keeps a large
// file out of the repo and under no Pages file-size limit) or in public/video/ ('/video/<name>.mp4').
// Either is allowed by the site's CSP media-src (public/_headers). Give each new cut a new file
// name, so no cache serves the old one. A build can set it with PUBLIC_W9_VIDEO_SRC to preview a
// local file.
export const video = {
  src: (import.meta as any).env?.PUBLIC_W9_VIDEO_SRC || 'REPLACE_W9_VIDEO_MP4',
  type: 'video/mp4',
  title: 'Amplytx CC Studio in 60 seconds',
  width: 1920,
  height: 1080,
  duration: 60, // seconds, as shown on the Play button; the last caption must end before it
  // Poster: the TV view from the W4 stills until a frame of the final cut replaces it (save it as
  // public/video/tour-poster.webp, 1920 x 1080, and change these three lines).
  poster: '/shots/04-tv-display-view.webp',
  posterWidth: 1350,
  posterHeight: 745,
  captions: '/video/tour.en.vtt', // built from src/data/video.ts by src/pages/video/tour.en.vtt.ts
};

// Placeholders the owner will fill in after the redesign is published. Empty means "show the
// friendly coming-soon version"; nothing here blocks a deploy.
export const placeholders = {
  partnerBadgeUrl: '', // Fortinet partner badge image (owner has the right to use it), e.g. '/fortinet-partner.png'
  partnerStatement: 'Amplytx is a brand of Amplifire, Inc., an authorized Fortinet partner.', // owner confirmed 2026-12-16; no claim that Fortinet endorses Amplytx
  screenshots: [] as string[], // real wallboard screenshots from the lab appliance, e.g. '/shots/wallboard.png'
  trialAvailable: true, // 30-day trial, self-installed (owner, 2026-12-16)
};
