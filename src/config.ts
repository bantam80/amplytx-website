// Single place for every outward link and number the site uses.
// Zoho and portal URLs are placeholders until the owner supplies the real ones.
export const site = {
  company: 'Amplytx',
  product: 'Amplytx CC Studio',
  tagline: 'Live contact centre wallboards and reports for FortiVoice, on a box in your own network.',
  url: 'https://amplytx.com',
  portalUrl: 'https://portal.amplytx.com',
  // Zoho hosted pages (Billing checkout, customer portal). Replace with the real URLs.
  zohoCheckoutUrl: 'https://portal.amplytx.com/buy',
  zohoCustomerPortalUrl: 'https://portal.amplytx.com',
  contactEmail: 'sales@amplytx.com',
};

export const pricing = {
  platformPerYear: 2500,
  perAgentPerMonth: 3,
  // 1% off per 25 agents, capped at 20%.
  discountPer25Agents: 0.01,
  maxDiscount: 0.2,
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
