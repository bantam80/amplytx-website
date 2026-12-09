// Single place for every outward link and number the site uses.
// Every value containing REPLACE is a placeholder for the owner to fill in; scripts/deploy.mjs
// refuses to deploy while any built page still contains REPLACE.
export const site = {
  company: 'Amplytx',
  product: 'Amplytx CC Studio',
  tagline: 'Live contact centre wallboards and reports for FortiVoice, on a box in your own network.',
  url: 'https://amplytx.com',
  portalUrl: 'https://portal.amplytx.com',
  // Zoho Billing customer portal, where customers see invoices, change the payment method and
  // renew. Zoho Billing > Settings > Customer Portal shows the URL. REPLACE with it.
  zohoCustomerPortalUrl: 'https://billing.zoho.com/portal/REPLACE_WITH_ZOHO_PORTAL_NAME',
  // Where customers download the appliance (VM image) after buying. REPLACE with the real link.
  applianceDownloadUrl: 'https://REPLACE_WITH_APPLIANCE_DOWNLOAD_URL/',
  // Sender of the registration code email after payment.
  registrationEmailFrom: 'no-reply@mail.amplytx.com',
  contactEmail: 'sales@amplytx.com',
};

// Zoho Billing hosted checkout. The Buy button on /pricing goes to
// baseUrl + planCode + ?<seat add-on and quantity>[&<standby add-on>][&<tax exempt flag>],
// built by checkoutUrl() in src/lib/pricing.js. In Zoho, set the hosted page's redirect URL to
// https://amplytx.com/buy/thank-you.
export const zohoCheckout = {
  // Hosted payment page URL up to (not including) the plan code, ending in '/'.
  // Zoho Billing > Settings > Hosted Pages shows it. REPLACE with it.
  baseUrl: 'https://billing.zoho.com/subscribe/REPLACE_WITH_HOSTED_PAGE_ID/',
  // Plan and add-on codes. The licensing service maps these exact codes; do not rename them.
  planCode: 'ccs-platform',
  seatAddonCode: 'ccs-agent-seat',
  standbyAddonCode: 'ccs-standby', // added with quantity 1 when the customer asks for a standby
  // Query parameter names the hosted page reads to preselect add-ons and their quantities.
  // Check Zoho's hosted page documentation (possibly addon_code[0] / addon_quantity[0] for the
  // seat add-on and addon_code[1] / addon_quantity[1] for standby). REPLACE each with the real name.
  seatCodeParam: 'REPLACE_addon_code[0]',
  seatQuantityParam: 'REPLACE_addon_quantity[0]',
  standbyCodeParam: 'REPLACE_addon_code[1]',
  standbyQuantityParam: 'REPLACE_addon_quantity[1]',
  // Parameter that tells checkout the customer said they are tax exempt (sent as =yes), for
  // example a hosted page custom field such as cf_tax_exempt. REPLACE with the real name.
  taxExemptParam: 'REPLACE_cf_tax_exempt',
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

// Facts the privacy policy needs. Empty strings render as a highlighted gap marked data-missing,
// and scripts/deploy.mjs refuses to deploy while any page still has one.
export const legal = {
  entityName: 'Amplifire, Inc.', // registered legal name of the company, e.g. "Amplytx LLC"
  postalAddress: '2100 Westshore Dr #1016, Cumming, GA 30041', // postal address for privacy requests
  privacyEmail: 'support@amplifiresolutions.com', // inbox that handles privacy requests
  effectiveDate: '18 November 2026', // set when the owner approves the text, e.g. "1 December 2026"
  securityLogRetentionDays: 90, // approved with the policy text 2026-11-18
  requestResponseDays: 30, // approved with the policy text 2026-11-18
};

// Placeholders the owner will fill in after the redesign is published. Empty means "show the
// friendly coming-soon version"; nothing here blocks a deploy.
export const placeholders = {
  demoVideoUrl: '', // YouTube/Vimeo embed URL or an MP4 in /public
  partnerBadgeUrl: '', // Fortinet partner badge image (owner has the right to use it), e.g. '/fortinet-partner.png'
  partnerStatement: 'Amplytx is a Fortinet partner.',
  screenshots: [] as string[], // real wallboard screenshots from the lab appliance, e.g. '/shots/wallboard.png'
  trialAvailable: false, // switch to true once a trial exists
};
