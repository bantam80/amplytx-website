// Every product capture on the home and product pages: path, size, alt text, caption and what is
// visible in it (W5, 2026-12-18). Pages take images and captions from here only.
//
// The rule: copy beside a capture says only what that capture shows. Each capture lists the terms
// that can be seen in the image (`shows`, checked by a person against the image); tests/captures.test.mjs
// fails when a workflow's heading, text or caption uses a term (TERMS below) that its capture does not
// list. Add a term to `shows` only after looking at the image.
//
// Captures today: the lab set the site already shipped (Dec 2026, test calls on the lab appliance).
// W4's set from lab appliance 9056 (release r1040, sample data) replaces it once the owner has approved
// it: copy the files to public/shots/, add them here with set 'sample', fill in each pending workflow's
// `capture`, then run `node scripts/make-shot-sizes.mjs`, `npm run build` and `npm test`.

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
  'display-links': /display link|revoke|rotation|\bTVs?\b/i,
  'standard-reports': /standard reports?|calls by queue and hour/i,
  schedule: /schedul|emailed|by email/i,
  thresholds: /threshold|amber|\balerts?\b/i,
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

export const captures = {
  'agents-callers': {
    src: '/shots/wallboard-agents-callers.webp', width: 1200, height: 665, widths: [640, 960], set: 'test',
    alt: 'Agent leaderboard with five agents on a call, two available, one away after a missed call and one logged out, with calls and average talk time, above a list of five callers waiting in Customer Support with their wait times and masked caller numbers.',
    caption: 'Each agent\'s state and calls today, beside the callers waiting right now and how long each has waited. Caller numbers are masked in this shot.',
    shows: ['leaderboard', 'agent-states', 'talk-time', 'waiting', 'caller-actions', 'masked-numbers'],
  },
  'queue-overview': {
    src: '/shots/wallboard-queue-overview.webp', width: 1200, height: 665, widths: [640, 960], set: 'test',
    alt: 'Queue overview wallboard: a tile per queue with callers waiting, longest wait, agents available, service level today and abandoned calls today, then total calls waiting, a chart of calls offered per hour today, abandoned calls by queue and a table of today\'s queue figures.',
    caption: 'A tile for each queue, then calls offered per hour, abandoned calls by queue and today\'s queue figures.',
    shows: ['waiting', 'service-level', 'agents-available', 'abandoned', 'per-hour', 'per-queue'],
  },
  'agent-status': {
    src: '/shots/wallboard-agent-status.webp', width: 1200, height: 665, widths: [640, 960], set: 'test',
    alt: 'Agent status wallboard: tiles for each agent showing Available, Ringing, Away after a missed call or Logged out, with extension, calls answered and last call, counts of agents available and on a call, and a table of calls handled today.',
    caption: 'A tile per agent with their state and how long they have been in it, the counts a supervisor watches, and each agent\'s calls today.',
    shows: ['agent-states', 'agents-available', 'talk-time'],
  },
  'ask-figures': {
    src: '/shots/ask-report-figures.webp', width: 1280, height: 544, widths: [640, 960], set: 'test',
    alt: 'A saved Ask report: 375 calls offered, 202 answered, 137 abandoned, a 36.5% abandon rate, a 32.2% service level and a 26-second average wait over the last 24 hours, with a bar chart of calls offered by queue.',
    caption: 'A report built with Ask: the last 24 hours across all queues, with calls offered by queue as a chart.',
    shows: ['ask', 'abandoned', 'service-level', 'waiting', 'talk-time', 'per-queue'],
  },
  'ask-summary': {
    src: '/shots/ask-report-summary.webp', width: 1280, height: 331, widths: [640, 960], set: 'test',
    alt: 'The same report as a table per queue for Customer Support and Helpdesk, a totals row with Export CSV buttons, and a written summary of the day.',
    caption: 'The same Ask report as tables per queue and in total, each with Export CSV, and a written summary of the day.',
    shows: ['ask', 'per-queue', 'abandoned', 'service-level', 'waiting', 'talk-time', 'export-csv', 'summary'],
  },
} satisfies Record<string, Capture>;
export type CaptureId = keyof typeof captures;

/** The capture beside the home page headline (loaded first, never lazy). */
export const HERO: CaptureId = 'agents-callers';
/** The capture beside the product page headline. */
export const PRODUCT_HERO: CaptureId = 'agents-callers';

export interface Workflow {
  id: string;
  capture: CaptureId | null; // null: waiting for W4's capture; the section is not shown until it has one
  ai: boolean; // Ask sections come after every non-AI section
  eyebrow: string;
  title: string;
  text: string;
  more?: CaptureId; // a second capture, shown on /product/ only
}

// In page order. The non-AI route comes first, Ask after it. Sections with capture: null are drafts
// for W4's set (plan section 4, W4 shots 2-8): rewrite their text to what the approved capture shows
// before giving them one.
export const workflows: Workflow[] = [
  {
    id: 'queues', capture: 'queue-overview', ai: false,
    eyebrow: 'Queues',
    title: 'Every queue on one screen',
    text: 'Each queue gets a tile with the callers waiting, the longest wait, agents available, service level today and abandoned calls today. Below them: calls offered per hour, abandoned calls by queue, and the day\'s figures for each queue.',
  },
  {
    id: 'agents', capture: 'agent-status', ai: false,
    eyebrow: 'Agents',
    title: 'See who can take the next call',
    text: 'Every agent has a tile showing whether they are available, ringing, away after a missed call or logged out, and for how long. Counts of agents available and on a call sit beside them, with the calls each agent handled today and their average talk time.',
  },
  {
    id: 'standard-reports', capture: null, ai: false, // W4 shots 2 and 3
    eyebrow: 'Reports',
    title: 'Standard reports, ready to run',
    text: 'Under Standard reports, "Calls by queue and hour" shows the calls offered, answered and abandoned in each queue, hour by hour.',
  },
  {
    id: 'display-links', capture: null, ai: false, // W4 shots 6 and 7
    eyebrow: 'Displays',
    title: 'Put a wallboard on a TV without a login',
    text: 'A display link shows wallboards on a TV or a browser without a user account, cycling through its boards at the rotation you set. Revoke it to stop the display at once.',
  },
  {
    id: 'ask-report', capture: 'ask-figures', ai: true, more: 'ask-summary',
    eyebrow: 'Ask (optional)',
    title: 'Ask a question, get a report',
    text: 'Ask turns a question in plain words into a report. This one covers the last 24 hours across all queues: calls offered, answered and abandoned, the abandon rate, service level, average and longest wait, and average talk time.',
  },
  {
    id: 'ask-widget', capture: null, ai: true, // W4 shots 4 and 5
    eyebrow: 'Ask (optional)',
    title: 'From a question to a wallboard widget',
    text: 'Ask "Build a wallboard widget" for something like calls waiting per queue, check the live preview, pick a board and choose Add to board.',
  },
  {
    id: 'privacy-mode', capture: null, ai: true, // W4 shot 8
    eyebrow: 'Ask (optional)',
    title: 'Privacy mode',
    text: 'Phone numbers are masked by default (privacy mode); an administrator can turn this off.',
  },
];

/** Workflows that have a capture: the ones the pages show. */
export const shownWorkflows = () => workflows.filter((w): w is Workflow & { capture: CaptureId } => w.capture !== null);

// Short capability cards under the workflows. These are not shown as captures; a card drops out once
// the workflow named in `coveredBy` has its capture and is shown above it.
export const moreFeatures: { title: string; text: string; coveredBy?: string }[] = [
  { title: 'Wallboards you design', text: 'Pick the metrics, the queues, the chart or tile, the thresholds and the colors in the wallboard editor, with a live preview.' },
  { title: 'Display links for TVs', text: 'Put a wallboard on a screen for the whole floor without anyone signing in, and revoke the link at any time.', coveredBy: 'display-links' },
  { title: 'Reports on demand or on a schedule', text: 'Queue and agent reports from the data the appliance already holds, run when you need them or emailed on a schedule by an administrator.', coveredBy: 'standard-reports' },
  { title: 'Widgets from Ask', text: 'Describe a widget in plain words, check the preview and add it to one of your boards.', coveredBy: 'ask-widget' },
  { title: 'Roles for each person', text: 'Invite staff by email and give each person roles. Your own sign-in (passwords, AD/LDAP, Microsoft, Google or OIDC).' },
  { title: 'Your AI provider, your key', text: 'Ask is optional. It uses your own key for Claude, ChatGPT or Gemini, and stays off until an administrator enters one.' },
];

/** srcset for a capture: the smaller copies plus the full-size file. */
export const srcset = (c: Capture) =>
  [...c.widths.map((w) => `${c.src.replace(/\.webp$/, `-${w}.webp`)} ${w}w`), `${c.src} ${c.width}w`].join(', ');
