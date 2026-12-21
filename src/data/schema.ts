// schema.org structured data shared by the pages (W10, 2026-12-21). Every value here must match what
// a visitor can see: the price comes from src/lib/pricing.js (the same constants the calculator and
// the licensing service use), the company from src/config.ts. tests/seo.test.mjs parses every block.
//
// Rules: no ratings and no reviews (there are none to show); FAQPage only where the FAQ is on the
// page (src/components/Faq.astro emits it with the questions it renders); BreadcrumbList only where
// the page shows breadcrumbs (Base.astro builds it from the same `crumbs` prop).
import { site, legal } from '../config';
import {
  PLATFORM_FEE_CENTS, SEAT_YEARLY_CENTS, VOLUME_STEP_AGENTS, VOLUME_STEP_PERCENT, VOLUME_MAX_PERCENT, dollars,
} from '../lib/pricing.js';

/** JSON for a <script type="application/ld+json"> (set:html is raw): "<" escaped so no value can close the tag. */
export const jsonLd = (data: object) => JSON.stringify(data).replace(/</g, '\\u003c');

export const ORG_ID = `${site.url}/#organization`;
export const WEBSITE_ID = `${site.url}/#website`;
export const SOFTWARE_ID = `${site.url}/#software`;

const usd = (cents: number) => (cents / 100).toFixed(2);
const whole = (cents: number) => dollars(cents).replace(/\.00$/, ''); // "$2,500"

/** Amplifire, Inc., the company; Amplytx is its brand, not a company of its own. */
export const organization = {
  '@type': 'Organization', name: legal.entityName, legalName: legal.entityName, '@id': ORG_ID,
  url: site.url, email: site.contactEmail,
  brand: { '@type': 'Brand', name: site.brand, logo: new URL('/logo.png', site.url).href },
};

export const website = {
  '@type': 'WebSite', name: site.product, '@id': WEBSITE_ID, url: `${site.url}/`, publisher: { '@id': ORG_ID },
};

/**
 * The product with its list price: the yearly platform fee per appliance plus a yearly price per
 * agent seat, billed together once a year. Only on pages that show the price (home in its FAQ,
 * /pricing/).
 */
export const softwareApplication = {
  '@type': 'SoftwareApplication', name: site.product, '@id': SOFTWARE_ID,
  applicationCategory: 'BusinessApplication', operatingSystem: 'Virtual appliance (VMware, Hyper-V, Proxmox)',
  description: site.tagline, url: `${site.url}/product/`, publisher: { '@id': ORG_ID }, brand: { '@type': 'Brand', name: site.brand },
  offers: {
    '@type': 'Offer', url: `${site.url}/pricing/`, priceCurrency: 'USD', price: usd(PLATFORM_FEE_CENTS),
    description: `${whole(PLATFORM_FEE_CENTS)} a year for the platform plus ${whole(SEAT_YEARLY_CENTS)} per agent a year, billed together yearly. ${VOLUME_STEP_PERCENT}% off every seat for each full ${VOLUME_STEP_AGENTS} agents, up to ${VOLUME_MAX_PERCENT}%.`,
    seller: { '@id': ORG_ID },
    priceSpecification: [
      { '@type': 'UnitPriceSpecification', name: 'Platform fee', price: usd(PLATFORM_FEE_CENTS), priceCurrency: 'USD', unitText: 'appliance per year', billingDuration: 'P1Y' },
      { '@type': 'UnitPriceSpecification', name: 'Agent seat', price: usd(SEAT_YEARLY_CENTS), priceCurrency: 'USD', unitText: 'agent per year', billingDuration: 'P1Y', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitText: 'agent' } },
    ],
  },
};
