// Social preview images (og:image, twitter:image), 1200 x 630 PNG (W10, 2026-12-21).
// Made by `node scripts/make-og-images.mjs` from the captures in src/data/captures.ts: each image
// shows real captures from the lab appliance, all of one set, with their source line ("Lab
// appliance, sample data") printed under them, so a preview never passes sample figures off as a
// customer's. The headline and sub line say only what the site and the captures show.
import { captures, SOURCE, type CaptureId } from './captures.ts';
import { site } from '../config.ts';
import { dollars, PLATFORM_FEE_CENTS, SEAT_YEARLY_CENTS, VOLUME_MAX_PERCENT, VOLUME_STEP_AGENTS, VOLUME_STEP_PERCENT } from '../lib/pricing.js';

export interface OgImage { src: string; alt: string }
export interface OgSpec extends OgImage { file: string; captures: readonly CaptureId[]; headline: string; sub: string; shows: string }

const whole = (c: number) => dollars(c).replace(/\.00$/, '');

export const ogSpecs = {
  default: {
    file: 'og-image.png', captures: ['tv-view'],
    headline: 'Live wallboards and reports for FortiVoice',
    sub: 'Runs as a virtual appliance on your own network, beside your FortiVoice.',
    shows: 'A dark TV wallboard with four queue tiles, total calls waiting, calls offered per hour, abandoned calls by queue and queue figures.',
  },
  reporting: {
    file: 'og/reporting.png', captures: ['report-abandoned', 'report-hourly-table'],
    headline: 'Call center reporting for FortiVoice',
    sub: 'Calls by queue and hour, and the abandon rate of every queue.',
    shows: 'The Abandoned calls report with its abandon rate by queue chart, above the hourly table of calls offered, answered and abandoned by queue.',
  },
  pricing: {
    file: 'og/pricing.png', captures: ['queue-tile'],
    headline: `${whole(PLATFORM_FEE_CENTS)} a year plus ${whole(SEAT_YEARLY_CENTS)} per agent a year`,
    sub: `One plan with every feature. ${VOLUME_STEP_PERCENT}% off seats for each ${VOLUME_STEP_AGENTS} agents, up to ${VOLUME_MAX_PERCENT}%.`,
    shows: 'The Customer Support queue tile: calls waiting, longest wait, agents available, service level, abandoned and waiting over SLA.',
  },
} as const satisfies Record<string, Omit<OgSpec, 'src' | 'alt'>>;

const toImage = (s: (typeof ogSpecs)[keyof typeof ogSpecs]): OgImage => ({
  src: `/${s.file}`,
  alt: `${site.product}: ${s.headline}. ${s.shows} ${SOURCE[captures[s.captures[0]].set]}.`,
});

export const OG_DEFAULT = toImage(ogSpecs.default);
export const OG_REPORTING = toImage(ogSpecs.reporting);
export const OG_PRICING = toImage(ogSpecs.pricing);
