// The 60-second product video (W9): one source for the voice-over, the captions and the transcript.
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
// After the recording: set each cue's start and end to the final edit (WebVTT seconds), keep the
// words unless the voice-over changed, then run `npm run build` and `npm test`.

export interface Cue { start: number; end: number; text: string }
export interface Scene { id: string; title: string; onScreen: string; cues: Cue[] }

const cue = (start: number, end: number, text: string): Cue => ({ start, end, text });

export const scenes: Scene[] = [
  {
    id: 'wallboard',
    title: 'The live wallboard',
    onScreen: 'The Support floor wallboard in the browser: four queue tiles, calls offered per hour today, abandoned calls by queue and the queue figures table. The longest-wait clocks tick.',
    cues: [
      cue(0.5, 5.0, 'This is Amplytx CC Studio: live wallboards and reports for FortiVoice.'),
      cue(5.0, 8.5, 'It runs on an appliance in your own network.'),
    ],
  },
  {
    id: 'queue-tiles',
    title: 'Queue tiles',
    onScreen: 'Close on the Customer Support tile: 6 calls waiting, longest wait about 1:43, 0 agents available, service level today 79.7%. Its border is amber.',
    cues: [
      cue(9.0, 12.5, 'Each queue has a tile: calls waiting, the longest wait,'),
      cue(12.5, 15.5, 'agents available and the service level today.'),
      cue(15.5, 18.5, 'When a queue backs up, its tile turns amber.'),
    ],
  },
  {
    id: 'display-link',
    title: 'A display link on a TV',
    onScreen: 'Settings, Display links: a new link for "Lobby TV" with Copy link (the link text blurred), rotating two boards every 20 seconds. Then the same wallboard full screen and dark on a TV. Then Revoke on the link, with Confirm revoke.',
    cues: [
      cue(19.0, 23.0, 'Put it on a TV with a display link. No user account needed.'),
      cue(23.0, 25.5, 'Each link can rotate through boards.'),
      cue(25.5, 29.0, 'Lose a TV? Revoke its link and the screen stops at once.'),
    ],
  },
  {
    id: 'reports',
    title: 'Reports',
    onScreen: 'Reports: "Calls by queue and hour, today" runs, showing 304 offered, 286 answered and 18 abandoned, then its hourly table. Then "Abandoned calls": a 5.9% abandon rate, the rate by queue, and each abandoned call with its wait.',
    cues: [
      cue(29.5, 33.5, 'Standard reports run in one click, like calls by queue and hour.'),
      cue(33.5, 38.0, 'Abandoned calls shows the rate per queue and how long each caller waited.'),
    ],
  },
  {
    id: 'ask-widget',
    title: 'A widget from Ask',
    onScreen: 'Ask, "Build a wallboard widget": the request "Calls waiting per queue" is typed and built. The live preview shows each queue\'s calls waiting. "Support floor" is picked, then Add to board, then the widget on the wallboard.',
    cues: [
      cue(38.5, 41.5, 'Need a widget? Ask for it in plain English.'),
      cue(41.5, 46.0, 'Ask builds it live. Pick a board, and it\'s on the wallboard.'),
    ],
  },
  {
    id: 'privacy-mode',
    title: 'Privacy mode',
    onScreen: 'Settings, AI assistant: "Privacy mode: mask phone numbers before anything is sent to the provider" is ticked.',
    cues: [
      cue(46.5, 50.0, 'Privacy mode: phone numbers are masked by default'),
      cue(50.0, 53.0, 'before anything goes to your AI provider.'),
      cue(53.0, 55.5, 'An administrator can turn this off.'),
    ],
  },
  {
    id: 'close',
    title: 'Close',
    onScreen: 'End card: the Amplytx CC Studio logo and amplytx.com.',
    cues: [cue(56.0, 59.5, 'Amplytx CC Studio. Book a demo at amplytx.com.')],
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

/** "1:00" for 60 seconds. */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
