// The wallboard and reporting landing pages (W6, 2026-12-18): their hero captures, workflows and the
// product facts they list. Captures, captions and the claims rule come from captures.ts: a workflow's
// heading and text may name a product term (TERMS) only if its capture shows it
// (tests/landing.test.mjs). Facts that no capture shows (the widget list, the standard report list,
// schedules) are plain lists, checked against the appliance source of release r1040 (f82b06e):
// - widgets: web/apps/appliance/src/wallboard/catalog.ts (labels, the gauge's goal: 80);
// - display links: web/apps/appliance/src/displays/client.ts (ROTATE_MIN 10, ROTATE_MAX 3600) and
//   displays/index.tsx:291 ("can only view wallboards", "Revoke it to stop the display at once");
// - standard reports: probe/internal/reports/catalogue.go (titles and contents);
// - saved reports: reports/Library.tsx ("My reports", Run again, Share / Make private) and
//   reports/ScheduleButton.tsx (Schedule: administrators only; email through the customer's SMTP);
// - privacy mode on by default: probe/internal/settings/ask.go:78.
// Plan: plan/reports/2026-12-18-website-eval-build-recommendations.md, sections 2.4 and 4 (W6).

import { MASK } from './flows.ts'; // with .ts: tests load this file in Node too
import type { CaptureId, Workflow } from './captures.ts';

export type LandingWorkflow = Workflow & { capture: CaptureId };

// ---- /fortivoice-wallboard/ ----

/** The capture beside the wallboard page headline. */
export const WALLBOARD_HERO: CaptureId = 'tv-view';

export const wallboardWorkflows: LandingWorkflow[] = [
  {
    id: 'wb-queue-tiles', capture: 'queue-tile', ai: false,
    eyebrow: 'Queue tiles',
    title: 'The figures a supervisor reacts to',
    // The tile does not print the queue's target, so the text names it (plan 2.4).
    text: 'A queue tile shows the calls waiting, the longest wait, agents available, service level today against the queue\'s target, and calls abandoned today.',
  },
  {
    id: 'wb-agents', capture: 'agent-status', ai: false,
    eyebrow: 'Agents',
    title: 'See who can take the next call',
    text: 'Every agent has a tile showing whether they are available, ringing, away after a missed call or logged out, and for how long. Counts of agents available and on a call sit beside them, with the calls each agent handled today.',
  },
  {
    id: 'wb-display-links', capture: 'display-links', ai: false,
    eyebrow: 'Display links',
    title: 'A link for each TV, no user account',
    text: 'Create a display link for each TV or browser and pick the boards it shows. With more than one board, the screen rotates through them every 10 to 3600 seconds (20 in this shot). A display link can only view wallboards.',
  },
  {
    id: 'wb-revoke', capture: 'display-revoke', ai: false,
    eyebrow: 'Display links',
    title: 'Revoke a link and the screen stops',
    text: 'Lost track of a TV? Revoke its display link and the screen stops showing wallboards at once. Confirm revoke guards against a stray click.',
  },
  {
    id: 'wb-ask-widget', capture: 'ask-added', ai: true,
    eyebrow: 'Ask (optional)',
    title: 'From a question to a wallboard widget',
    text: 'Ask for a widget in plain words, such as calls waiting per queue. Ask builds it, shows it with live figures, and adds it to the board you pick.',
  },
];

/** Widgets in the wallboard editor (catalog.ts labels). The first five are the ones the floor reads first. */
export const widgets: { name: string; text: string }[] = [
  { name: 'Calls waiting', text: 'How many callers are in the queue now.' },
  { name: 'Longest wait', text: 'How long the caller who has waited longest has been waiting.' },
  { name: 'Agents available', text: 'How many agents can take a call now.' },
  { name: 'Service level today', text: 'The calls answered within the queue\'s target today, as a percentage.' },
  { name: 'Service level gauge', text: 'Today\'s service level on a gauge, against an 80% goal.' },
  { name: 'Queue tiles', text: 'One tile per queue with the figures above and calls abandoned today.' },
  { name: 'Abandoned today', text: 'Calls abandoned so far today.' },
  { name: 'Calls offered per hour', text: 'Today\'s calls, hour by hour.' },
  { name: 'Average wait per hour', text: 'How long callers waited, hour by hour.' },
  { name: 'Abandoned by queue', text: 'Today\'s abandoned calls, queue by queue.' },
  { name: 'Queue figures table', text: 'Offered, answered, abandoned, service level and average wait for each queue.' },
  { name: 'Agents', text: 'One card per agent with their state and how long they have been in it.' },
  { name: 'Agent leaderboard', text: 'Agents ranked by calls handled today, with their state and average talk time.' },
  { name: 'Waiting callers', text: 'The callers waiting in the queues now, longest waiting first.' },
];

// ---- /fortivoice-call-center-reporting/ ----

export const reportingWorkflows: LandingWorkflow[] = [
  {
    id: 'rp-hourly', capture: 'report-hourly-table', ai: false,
    eyebrow: 'Standard reports',
    title: 'Calls by queue and hour',
    // calls_by_hour has no abandon-rate column (plan 2.4): the rate is in "Abandoned calls".
    text: 'The calls offered, answered and abandoned in each queue, hour by hour, with Export CSV. This report has no abandon-rate column; the Abandoned calls report below gives the rate.',
  },
  {
    id: 'rp-abandoned', capture: 'report-abandoned', ai: false,
    eyebrow: 'Reports',
    title: 'Abandoned calls',
    text: 'The abandon rate and the number of abandoned calls, in total and for each queue, so you can see which queue loses the most callers.',
  },
  {
    id: 'rp-abandoned-waits', capture: 'report-abandoned-calls', ai: false,
    eyebrow: 'Reports',
    title: 'How long each caller waited',
    text: 'The same report lists every abandoned call with its time, queue and outcome, and how long the caller waited before hanging up.',
  },
  {
    id: 'rp-saved', capture: 'report-hourly-summary', ai: false,
    eyebrow: 'Saved reports',
    title: 'My reports and Run again',
    // Run again replays the saved definition on current data, without the AI assistant (catalogue.go).
    text: 'Saved reports are listed under My reports. Run again runs a saved report on current data, with no AI involved, and Print/PDF makes a copy to share. Each saved report can be shared with everyone or kept private.',
  },
  {
    id: 'rp-privacy', capture: 'privacy-mode', ai: true,
    eyebrow: 'Ask (optional)',
    title: 'Ask a question, with privacy mode on',
    // The masking sentence is W7's, word for word (src/data/flows.ts; tests/claims.test.mjs).
    text: `Ask turns a question in plain words into a report, using your own AI provider key. It sends your question and the figures it looks up to the AI provider your administrator chose. ${MASK}`,
  },
];

/** The standard reports (catalogue.go titles, in its groups). */
export const standardReports: { group: string; reports: { name: string; text: string }[] }[] = [
  {
    group: 'Queues and service level',
    reports: [
      { name: 'Service level and wait by queue and hour', text: 'Service level, average and longest wait, calls offered and answered: in total, per queue, and per queue for each hour.' },
      { name: 'Abandoned calls', text: 'Abandon rate and abandoned calls in total and per queue, and each abandoned call with how long the caller waited.' },
      { name: 'Calls by queue and hour', text: 'Calls offered, answered and abandoned in total, and per queue for each hour.' },
      { name: 'Calls by queue and day', text: 'Calls offered, answered and abandoned and service level, per queue for each day.' },
      { name: 'Longest waits', text: 'Longest and average wait per queue, and the calls that waited a minute or more.' },
    ],
  },
  {
    group: 'Agents',
    reports: [
      { name: 'Agent performance', text: 'Per agent: calls handled, talk time, average talk time, average handle time, longest call and pauses.' },
      { name: 'Agent performance by day', text: 'Per agent for each day: calls handled, talk time, average handle time and pauses.' },
      { name: 'Agent and queue status now', text: 'Each agent\'s state now and each queue\'s calls waiting and figures so far today.' },
    ],
  },
  {
    group: 'Calls',
    reports: [
      { name: 'Recent calls', text: 'The newest calls with their queue, agent, outcome, wait and talk time.' },
      { name: 'Call history', text: 'Every call from the phone system\'s call records: search by date, number, queue, agent, direction and outcome.' },
      { name: 'Call summary', text: 'Call counts, answered and unanswered calls, durations and talk time, by hour, day, trunk, DID, agent or queue.' },
      { name: 'Calls by day (call records)', text: 'Inbound, outbound, answered, unanswered and abandoned calls, talk time and wait, in total and for each day.' },
      { name: 'Calls by hour and outcome (call records)', text: 'Every call from the call records, for each hour of the day and by outcome.' },
    ],
  },
];

/** The schedule sentence (plan 2.4: no "eligible" list; schedules are admin-only and use the customer's SMTP). */
export const SCHEDULE = 'Admins can email any saved report on a schedule. The emails go out through your own mail server (SMTP), set up on the appliance.';

/** Metric definitions on the reporting page. */
export const metrics: { name: string; text: string }[] = [
  { name: 'Calls offered', text: 'Calls that reached the queue.' },
  { name: 'Calls answered', text: 'Offered calls an agent answered.' },
  { name: 'Calls abandoned', text: 'Callers who hung up before an agent answered.' },
  { name: 'Abandon rate', text: 'Abandoned calls as a share of calls offered: 18 of 304 is 5.9% in the sample report above.' },
  { name: 'Service level', text: 'The calls answered within the queue\'s target time, as a percentage.' },
  { name: 'Average wait and longest wait', text: 'How long callers waited in the queue, on average and the longest of all.' },
];
