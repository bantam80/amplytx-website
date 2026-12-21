// The one-minute product video (W9): one source for the voice-over, the captions and the transcript.
// The voice-over is read word for word from `scenes[].cues`; the captions file
// (src/pages/video/tour.en.vtt.ts) and the transcript on /product/ (DemoVideo.astro) are built from the
// same cues, so the three cannot drift apart. tests/video.test.mjs checks the timing and the match.
//
// Rules for the words (tests/claims.test.mjs and tests/video.test.mjs check the built page):
// - say only what the recording shows; `onScreen` is the shot list and the transcript's description
//   of each scene, so check it against the recording before publishing;
// - no FortiVoice version and no "tested" or "verified with";
// - phone numbers are "masked by default", never just "masked";
// - every figure on screen is sample data from the lab appliance, and the video says so.
//
// The file itself, its poster and where it is hosted are in src/config.ts (`video`).
// The cues are timed to the owner's voice-over (script v2, approved 2026-12-21): each starts when
// its words start and ends before the next. If the edit changes, set each start and end again
// (WebVTT seconds), keep the words unless the voice-over changes, then run `npm run build` and `npm test`.

export interface Cue { start: number; end: number; text: string }
export interface Scene { id: string; title: string; onScreen: string; cues: Cue[] }

const cue = (start: number, end: number, text: string): Cue => ({ start, end, text });

export const scenes: Scene[] = [
  {
    id: 'wallboard',
    title: 'The live wallboard',
    onScreen: 'The Queue overview wallboard in the browser, with sample data: four queue tiles, total calls waiting, calls offered per hour today, abandoned calls by queue and the queue figures table. The longest-wait clocks tick.',
    cues: [
      cue(0.5, 4.47, 'Gain real-time visibility into your FortiVoice contact center'),
      cue(4.47, 6.06, 'with Amplytx CC Studio.'),
    ],
  },
  {
    id: 'queue-tiles',
    title: 'Queue tiles',
    onScreen: 'The same board, then close on the Customer Support and Helpdesk tiles and their colored borders: Customer Support has 6 calls waiting, 0 agents available and a 79.7% service level today.',
    cues: [
      cue(6.59, 10.37, 'Monitor queue activity, agent availability, wait times,'),
      cue(10.37, 13.54, 'and service levels on a single live wallboard.'),
      cue(14.05, 17.11, 'Color-coded tiles flag a developing bottleneck,'),
      cue(17.11, 20.75, 'so supervisors can respond before service levels suffer.'),
    ],
  },
  {
    id: 'display-link',
    title: 'A display link on a TV',
    onScreen: 'The Support floor wallboard full screen in the dark TV theme. Then Settings, Display links: the "Lobby TV" link, rotating two boards every 20 seconds, then Revoke and Confirm revoke, and the link is gone from the list.',
    cues: [
      cue(21.41, 25.76, 'Share live wallboards on screens across your floor with display links'),
      cue(25.76, 29.79, 'that rotate boards automatically and can be revoked at any time.'),
    ],
  },
  {
    id: 'reports',
    title: 'Reports',
    onScreen: 'Reports: "Calls by queue and hour, today", with 304 offered, 286 answered and 18 abandoned, and its chart of calls offered by time. Then "Abandoned calls, today": a 5.9% abandon rate and the abandon rate by queue.',
    cues: [
      cue(30.4, 33.6, 'Explore historical performance with built-in reports'),
      cue(33.6, 38.15, 'that reveal call volume patterns, abandonment rates, and caller wait times.'),
    ],
  },
  {
    id: 'ask-widget',
    title: 'A widget from Ask',
    onScreen: 'Ask, "Build a wallboard widget": the Support floor board is picked, and the request "Calls waiting per queue" is typed and built. The live preview shows each queue\'s calls waiting. Then the Support floor wallboard with the new widget.',
    cues: [
      cue(38.64, 42.74, 'What if building a wallboard widget were as simple as describing it?'),
      cue(43.33, 46.0, 'With Ask, the built-in AI assistant,'),
      cue(46.0, 49.0, 'you describe what you need in plain English.'),
      cue(49.0, 52.75, 'Ask builds the widget live, ready to add to your wallboard.'),
    ],
  },
  {
    id: 'privacy-mode',
    title: 'Privacy mode',
    onScreen: 'Settings, AI assistant: "Privacy mode: mask phone numbers before anything is sent to the provider" is ticked. A note on screen: "An administrator can turn this off."',
    cues: [
      cue(52.8, 54.91, 'CC Studio runs on your own network,'),
      cue(54.91, 59.93, 'and phone numbers are masked by default before any request reaches your AI provider.'),
    ],
  },
  {
    id: 'close',
    title: 'Close',
    onScreen: 'End card: the Amplytx CC Studio logo and "Book your demo at amplytx.com".',
    cues: [
      cue(60.5, 62.52, 'Amplytx CC Studio.'),
      cue(63.24, 65.51, 'Book your demo at amplytx.com.'),
    ],
  },
];

export const cues: Cue[] = scenes.flatMap((s) => s.cues);

/** WebVTT timestamp, hh:mm:ss.mmm. */
export const vttTime = (s: number) => {
  const ms = Math.round(s * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`;
};

/** The captions file: one numbered cue per caption, the voice-over word for word. */
export const toVtt = (list: Cue[] = cues) =>
  `WEBVTT\n\n${list.map((c, i) => `${i + 1}\n${vttTime(c.start)} --> ${vttTime(c.end)}\n${c.text}`).join('\n\n')}\n`;

/** "1:06" for 66 seconds. */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
