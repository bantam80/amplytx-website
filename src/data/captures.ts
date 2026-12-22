// Every product capture on the home and product pages: path, size, alt text, caption and what is
// visible in it (W5, 2026-12-18). Pages take images and captions from here only.
//
// The rule: copy beside a capture says only what that capture shows. Each capture lists the terms
// that can be seen in the image (`shows`, checked by a person against the image); tests/captures.test.mjs
// fails when a workflow's heading, text or caption uses a term (TERMS below) that its capture does not
// list. Add a term to `shows` only after looking at the image.
//
// Captures: W4's set from lab appliance 9056 (release r1040, 2026-12-18, approved by the owner), with
// captions and alt text from its captions.md. Its figures are one made-up dataset drawn by the real UI,
// so its source line is "Lab appliance, sample data"; keep it. The two agent captures are from the
// earlier lab set (test calls); W4 has no agent shot. To add or replace a capture: copy the WebP to
// public/shots/, add it here, then run `node scripts/make-shot-sizes.mjs`, `npm run build` and `npm test`.

import { MASK } from './flows.ts'; // with .ts: tests and scripts load this file in Node too

/** The source line every caption ends with. */
export const SOURCE = {
  test: 'Lab appliance, test calls',
  sample: 'Lab appliance, sample data',
} as const;

/** Terms copy might use about the product; a match in a workflow means its capture must show it. */
export const TERMS = {
  waiting: /\bwait(ing|s|ed)?\b/i,
  'service-level': /service level/i,
  'agents-available': /agents available|available agents/i,
  abandoned: /abandon/i,
  'per-hour': /per hour|by hour|each hour|hourly/i,
  'per-queue': /by queue|per queue|each queue|every queue/i,
  'agent-states': /ringing|on a call|logged out|missed a call/i,
  'talk-time': /talk time/i,
  leaderboard: /leaderboard/i,
  'caller-actions': /pick ?up|transfer|priority/i,
  'masked-numbers': /mask|privacy mode/i,
  ask: /\bAsk\b/,
  'export-csv': /\bCSV\b|\bexport/i,
  summary: /summary/i,
  'widget-to-board': /widget|add to board|pick a board/i,
  'display-links': /display link|revoke|rotation|rotating|\bTVs?\b/i,
  'standard-reports': /standard reports?|calls by queue and hour/i,
  schedule: /schedul|emailed|by email/i,
  thresholds: /threshold|amber|\balerts?\b/i,
  roles: /\broles?\b/i,
  'sign-in-providers': /\bMicrosoft\b|\bGoogle\b|\bOIDC\b|OpenID|\bLDAP\b|\bSSO\b|single sign-on/i,
} as const;
export type Term = keyof typeof TERMS;

export interface Capture {
  src: string; // the full-size WebP in public/
  width: number;
  height: number;
  widths: number[]; // smaller WebP copies, named <name>-<w>.webp (scripts/make-shot-sizes.mjs)
  set: keyof typeof SOURCE;
  alt: string;
  caption: string; // without the source line; the component adds it
  shows: Term[];
}

const W4 = [640, 960, 1280]; // copies of W4's 1350-1568 px wide shots

export const captures = {
  // W4, lab appliance 9056, sample data.
  'queue-tile': {
    src: '/shots/01-hero-customer-support-tile.webp', width: 900, height: 707, widths: [480, 640], set: 'sample',
    alt: 'Customer Support queue tile: 6 calls waiting, longest wait 1:43, 0 agents available, service level today 79.7%, 11 abandoned today, 5 waiting over SLA.',
    caption: 'See the queue that needs help right now.',
    shows: ['waiting', 'agents-available', 'service-level', 'abandoned'],
  },
  'ask-prompt': {
    src: '/shots/02a-ask-build-widget-prompt.webp', width: 1568, height: 417, widths: W4, set: 'sample',
    alt: 'Ask page, "Build a wallboard widget": board choice "Decide later", suggestions, and the typed request "Calls waiting per queue" with the Build button.',
    caption: 'Describe the widget you want in plain English.',
    shows: ['ask', 'widget-to-board', 'waiting', 'per-queue', 'service-level'],
  },
  'ask-added': {
    src: '/shots/02d-ask-added-to-board.webp', width: 1568, height: 471, widths: W4, set: 'sample',
    alt: 'The live preview of the "Calls waiting per queue" widget, with calls waiting and waiting over SLA for four queues, the board picker set to "Support floor" and the confirmation "Added to Support floor."',
    caption: 'One click and it\'s on the wallboard.',
    shows: ['ask', 'widget-to-board', 'waiting', 'per-queue'],
  },
  'board-widget': {
    src: '/shots/03-board-with-new-widget.webp', width: 1527, height: 784, widths: W4, set: 'sample',
    alt: 'Support floor wallboard: queue tiles for four queues, the new "Calls Waiting per Queue" widget, calls offered per hour today peaking at 109 at 10:00, abandoned calls by queue today, and a queue figures table.',
    caption: 'The new widget sits on the Support floor board next to the queue tiles, trends and figures.',
    shows: ['widget-to-board', 'waiting', 'service-level', 'agents-available', 'abandoned', 'per-hour', 'per-queue'],
  },
  'tv-view': {
    src: '/shots/04-tv-display-view.webp', width: 1350, height: 745, widths: W4, set: 'sample',
    alt: 'Dark TV wallboard: four queue tiles (Customer Support 6 waiting, Helpdesk 1, Sales 1, Technical Support 2), total waiting 10 in red, calls offered per hour today, abandoned calls by queue today, and queue figures today.',
    caption: 'Put it on a TV: a dark, full-screen wallboard that runs without a user account.',
    shows: ['display-links', 'waiting', 'service-level', 'agents-available', 'abandoned', 'per-hour', 'per-queue'],
  },
  'display-links': {
    src: '/shots/05a-display-links-rotation.webp', width: 1568, height: 473, widths: W4, set: 'sample',
    alt: 'Display links settings: a new link for "Lobby TV" (link text blurred) with Copy link, and a list of links: Main Wallboard (Agents and Callers, one board) and Lobby TV (Agent status and Support floor, every 20 s).',
    caption: 'Each TV gets its own link and its own boards, rotating every 20 seconds.',
    shows: ['display-links'],
  },
  'display-revoke': {
    src: '/shots/05b-display-links-confirm-revoke.webp', width: 1568, height: 473, widths: W4, set: 'sample',
    alt: 'The same list with "Confirm revoke" and "Cancel" shown on the Lobby TV row. Link text blurred.',
    caption: 'Lost a TV? Revoke its link and the screen stops at once.',
    shows: ['display-links'],
  },
  'privacy-mode': {
    src: '/shots/06-settings-ai-privacy-mode.webp', width: 1420, height: 840, widths: W4, set: 'sample',
    alt: 'AI assistant settings: Ask consent text, "Privacy mode: mask phone numbers before anything is sent to the provider" ticked, agent performance questions allowed, a table of which roles may use each Ask tool, and the saved Ask runs limit of 250 MB.',
    caption: 'Privacy mode masks phone numbers before anything goes to the AI provider.',
    shows: ['ask', 'masked-numbers', 'roles'],
  },
  'report-hourly-summary': {
    src: '/shots/07a-report-calls-by-queue-and-hour-summary.webp', width: 1568, height: 273, widths: W4, set: 'sample',
    alt: 'Saved report "Calls by queue and hour, today" with Run again and Print/PDF: calls offered 304, answered 286, abandoned 18.',
    caption: 'Standard reports run on current data in one click.',
    shows: ['standard-reports', 'abandoned'],
  },
  'report-hourly-table': {
    src: '/shots/07b-report-calls-by-queue-and-hour-table.webp', width: 1568, height: 593, widths: W4, set: 'sample',
    alt: 'Hourly table by queue for today, from 8:00 AM to 11:00 AM, with calls offered, answered and abandoned; Customer Support peaks at 53 offered and 7 abandoned at 10:00 AM.',
    caption: 'Calls by queue and hour, ready to export.',
    shows: ['standard-reports', 'per-hour', 'per-queue', 'abandoned', 'export-csv'],
  },
  'report-abandoned': {
    src: '/shots/08a-report-abandoned-calls-summary.webp', width: 1568, height: 518, widths: W4, set: 'sample',
    alt: 'Saved report "Abandoned calls": abandon rate 5.9%, 18 calls abandoned, 304 offered, and a bar chart of abandon rate by queue (Customer Support about 7.4%, Technical Support 5.8%, Helpdesk 4.9%, Sales 3.2%).',
    caption: 'Abandoned calls: the rate and which queues lose the most callers.',
    shows: ['abandoned', 'per-queue'],
  },
  'report-abandoned-calls': {
    src: '/shots/08b-report-abandoned-calls-per-call-waits.webp', width: 1561, height: 582, widths: W4, set: 'sample',
    alt: 'Table "Abandoned calls, today" with time, queue, agent, direction, outcome and wait for each call; waits range from 35 seconds to 2 minutes 22 seconds.',
    caption: 'Every abandoned call, with how long the caller waited before hanging up.',
    shows: ['abandoned', 'waiting', 'export-csv', 'talk-time'],
  },
  // AC1-T160 (2026-12-22): taken on lab appliance 9056 the W4 way. The real Users page, with a made-up
  // staff list fed into that browser tab only (the names are W4's sample agents; addresses are
  // example.com). Nothing was written to the appliance. State and Actions columns are cropped out.
  'users-roles': {
    src: '/shots/09-users-and-roles.webp', width: 1248, height: 760, widths: [640, 960], set: 'sample',
    alt: 'Users page with seven sample staff: each person\'s roles (Admin, Supervisor, Wallboard viewer, Ask user, Agent), the FortiVoice agent they are linked to, the queues each supervisor manages, and a linked Microsoft or Google account for four of them.',
    caption: 'Give each person roles, link them to their FortiVoice agent and see who signs in with Microsoft or Google.',
    shows: ['roles', 'sign-in-providers', 'ask'],
  },
  // The earlier lab set, test calls.
  'agent-status': {
    src: '/shots/wallboard-agent-status.webp', width: 1200, height: 665, widths: [640, 960], set: 'test',
    alt: 'Agent status wallboard: tiles for each agent showing Available, Ringing, Away after a missed call or Logged out, with extension, calls answered and last call, counts of agents available and on a call, and a table of calls handled today.',
    caption: 'A tile per agent with their state and how long they have been in it, the counts a supervisor watches, and each agent\'s calls today.',
    shows: ['agent-states', 'agents-available', 'talk-time'],
  },
  'agents-callers': {
    src: '/shots/wallboard-agents-callers.webp', width: 1200, height: 665, widths: [640, 960], set: 'test',
    alt: 'Agent leaderboard with five agents on a call, two available, one away after a missed call and one logged out, with calls and average talk time, above a list of five callers waiting in Customer Support with their wait times and masked caller numbers.',
    caption: 'Each agent\'s state and calls today, beside the callers waiting right now and how long each has waited. Caller numbers are masked in this shot.',
    shows: ['leaderboard', 'agent-states', 'talk-time', 'waiting', 'caller-actions', 'masked-numbers'],
  },
} satisfies Record<string, Capture>;
export type CaptureId = keyof typeof captures;

/** The capture beside the home page headline (loaded first, never lazy). */
export const HERO: CaptureId = 'queue-tile';
/** The capture beside the product page headline. */
export const PRODUCT_HERO: CaptureId = 'queue-tile';

export interface Workflow {
  id: string;
  capture: CaptureId | null; // null: waiting for a capture; the section is not shown until it has one
  ai: boolean; // Ask sections come after every non-AI section
  eyebrow: string;
  title: string;
  text: string; // says only what `capture` shows: the home page shows that capture alone
  more?: CaptureId[]; // further captures, shown on /product/ only, each with its own caption
}

// In page order. The non-AI route comes first, Ask after it.
export const workflows: Workflow[] = [
  {
    id: 'display-links', capture: 'tv-view', ai: false, more: ['display-links', 'display-revoke'],
    eyebrow: 'Wallboards',
    title: 'Every queue on the big screen',
    text: 'A dark, full-screen wallboard for the floor. Each queue gets a tile with the callers waiting, the longest wait, agents available, service level today and abandoned calls today. Below them: total calls waiting, calls offered per hour, abandoned calls by queue and the day\'s figures for each queue.',
  },
  {
    id: 'agents', capture: 'agent-status', ai: false, more: ['agents-callers'],
    eyebrow: 'Agents',
    title: 'See who can take the next call',
    text: 'Every agent has a tile showing whether they are available, ringing, away after a missed call or logged out, and for how long. Counts of agents available and on a call sit beside them, with the calls each agent handled today and their average talk time.',
  },
  {
    id: 'standard-reports', capture: 'report-hourly-table', ai: false,
    more: ['report-hourly-summary', 'report-abandoned', 'report-abandoned-calls'],
    eyebrow: 'Reports',
    title: 'Standard reports, ready to run',
    text: '"Calls by queue and hour" lists the calls offered, answered and abandoned in each queue, hour by hour, with Export CSV.',
  },
  {
    id: 'ask-widget', capture: 'ask-added', ai: true, more: ['ask-prompt', 'board-widget'],
    eyebrow: 'Ask (optional)',
    title: 'From a question to a wallboard widget',
    text: 'Ask for a widget in plain words, such as calls waiting per queue. Ask builds it, shows it with live figures, and adds it to the board you pick.',
  },
  {
    id: 'privacy-mode', capture: 'privacy-mode', ai: true,
    eyebrow: 'Ask (optional)',
    title: 'Privacy mode for Ask',
    // The masking sentence is W7's, word for word (src/data/flows.ts; tests/claims.test.mjs).
    text: `Ask sends your question and the figures it looks up to the AI provider your administrator chose. ${MASK} The same settings page sets which roles may use each Ask tool.`,
  },
];

/** Workflows that have a capture: the ones the pages show. */
export const shownWorkflows = () => workflows.filter((w): w is Workflow & { capture: CaptureId } => w.capture !== null);

// Short capability cards under the workflows. These are not shown as captures; a card drops out once
// the workflow named in `coveredBy` has its capture and is shown above it.
export const moreFeatures: { title: string; text: string; coveredBy?: string }[] = [
  { title: 'Wallboards you design', text: 'Pick the metrics, the queues, the chart or tile, the thresholds and the colors in the wallboard editor, with a live preview.' },
  { title: 'Display links for TVs', text: 'Put a wallboard on a screen for the whole floor without anyone signing in, and revoke the link at any time.', coveredBy: 'display-links' },
  { title: 'Reports on a schedule', text: 'Queue and agent reports from the data the appliance already holds can also be emailed on a schedule set by an administrator.' },
  { title: 'Widgets from Ask', text: 'Describe a widget in plain words, check the preview and add it to one of your boards.', coveredBy: 'ask-widget' },
  { title: 'Reports from a question', text: 'Ask a question in plain words and get a report with the figures, a chart, a written summary and Export CSV.' },
  { title: 'Roles for each person', text: 'Invite staff by email and give each person roles. Your own sign-in (passwords, AD/LDAP, Microsoft, Google or OIDC).' },
  { title: 'Your AI provider, your key', text: 'Ask is optional. It uses your own key for Claude, ChatGPT or Gemini, and stays off until an administrator enters one.' },
];

/** srcset for a capture: the smaller copies plus the full-size file. */
export const srcset = (c: Capture) =>
  [...c.widths.map((w) => `${c.src.replace(/\.webp$/, `-${w}.webp`)} ${w}w`), `${c.src} ${c.width}w`].join(', ');
