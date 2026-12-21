// The one-minute product video (W9): src/config.ts `video`, src/data/video.ts, DemoVideo.astro and
// public/_headers. Checks the built site (run `npm run build` first):
// - the voice-over, the captions file and the transcript are the same words in the same order;
// - captions are readable (timing, length, reading speed) and end within the video;
// - nothing loads before Play: no <video>, <source> or <track> outside the <template>, no iframe,
//   no YouTube or Vimeo, a lazy poster with its size;
// - the CSP lets the video play from this site or the downloads bucket and leaves the pay-by-invoice
//   Turnstile policy as it was;
// - while `video.src` is a placeholder, the deploy guard (scripts/deploy.mjs) refuses the build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { video } from '../src/config.ts';
import { scenes, cues, toVtt, vttTime, clock } from '../src/data/video.ts';

const root = new URL('../dist/', import.meta.url);
const html = (p) => readFileSync(new URL(p, root), 'utf8');
const decode = (s) => s.replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#x2F;/g, '/');
const text = (h) => decode(h.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const product = html('product/index.html');
const headers = readFileSync('public/_headers', 'utf8');
const csp = (path) => {
  const block = headers.split(/\r?\n(?=\S)/).find((b) => b.split(/\r?\n/)[0].trim() === path);
  assert.ok(block, `no ${path} block in public/_headers`);
  const line = block.split(/\r?\n/).find((l) => /^\s+Content-Security-Policy:/.test(l));
  assert.ok(line, `no CSP for ${path}`);
  return Object.fromEntries(line.replace(/^\s+Content-Security-Policy:\s*/, '').split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
};

test('video: cues are in order, readable and inside the video', () => {
  assert.ok(cues.length >= 10, 'a one-minute script has at least ten captions');
  let last = 0;
  for (const c of cues) {
    const d = c.end - c.start;
    assert.ok(c.start >= last, `"${c.text}" starts before the previous cue ends`);
    assert.ok(d >= 1 && d <= 7, `"${c.text}" is on screen ${d} s (1 to 7 s)`);
    assert.ok(c.text.length <= 84, `"${c.text}" is longer than two caption lines`);
    assert.ok(c.text.length / d <= 17, `"${c.text}" needs ${(c.text.length / d).toFixed(1)} characters a second (17 at most)`);
    last = c.end;
  }
  assert.ok(last <= video.duration, `the last caption ends at ${last} s, after the ${video.duration} s video`);
  assert.ok(video.duration - last <= 3, 'the voice-over runs to the end of the video');
  const words = cues.map((c) => c.text).join(' ').split(/\s+/).length;
  const wpm = (words / (last - cues[0].start)) * 60;
  assert.ok(wpm >= 120 && wpm <= 165, `voice-over pace ${wpm.toFixed(0)} words a minute (120 to 165)`);
  assert.equal(clock(video.duration), '1:06');
});

test('video: every scene the brief asks for is there, in order', () => {
  assert.deepEqual(scenes.map((s) => s.id), ['wallboard', 'queue-tiles', 'display-link', 'reports', 'ask-widget', 'privacy-mode', 'close']);
  for (const s of scenes) {
    assert.ok(s.title && s.onScreen && s.cues.length, s.id);
  }
});

test('video: the captions file is the voice-over word for word', () => {
  const built = html('video/tour.en.vtt');
  assert.equal(built, toVtt());
  assert.match(built, /^WEBVTT\n\n1\n00:00:00\.500 --> /);
  const parsed = [...built.matchAll(/^(\d+)\n(\S+) --> (\S+)\n(.+)$/gm)];
  assert.equal(parsed.length, cues.length);
  parsed.forEach((m, i) => {
    assert.equal(Number(m[1]), i + 1);
    assert.equal(m[2], vttTime(cues[i].start));
    assert.equal(m[3], vttTime(cues[i].end));
    assert.equal(m[4], cues[i].text);
  });
  assert.equal(vttTime(61.25), '00:01:01.250');
  assert.match(headers, /^\/video\/\*\.vtt\r?\n\s+Content-Type: text\/vtt; charset=utf-8/m);
});

test('video: the transcript on /product/ is the voice-over word for word, with what is on screen', () => {
  const m = product.match(/<details class="transcript"[^>]*id="transcript"[^>]*>([\s\S]*?)<\/details>/);
  assert.ok(m, 'no transcript on /product/');
  const t = text(m[1]);
  assert.match(t, /^Read the transcript /);
  for (const s of scenes) {
    const said = `${s.title} On screen: ${s.onScreen} Voice-over: ${s.cues.map((c) => c.text).join(' ')}`;
    assert.ok(t.includes(said), `transcript scene "${s.id}" differs from src/data/video.ts`);
  }
  // Every caption, in order.
  let at = 0;
  for (const c of cues) {
    const i = t.indexOf(c.text, at);
    assert.ok(i >= at, `"${c.text}" missing or out of order in the transcript`);
    at = i + c.text.length;
  }
});

test('video: the words keep the site rules', () => {
  const all = scenes.map((s) => `${s.title} ${s.onScreen} ${s.cues.map((c) => c.text).join(' ')}`).join(' ');
  assert.doesNotMatch(all, /\btested\b|verified with|coming soon|FortiVoice (v|version )?\d|(?<![\w.])[67]\.\d\.\d+\b/i);
  assert.doesNotMatch(all, /(phone|caller) numbers (are )?masked(?! by default)/i);
  assert.match(all, /phone numbers are masked by default/i);
  assert.match(all, /An administrator can turn this off\./);
  assert.doesNotMatch(all, /never (see|receive|get )?your calls/i);
  // American English (the site's rule): no British spellings a script tends to pick up.
  assert.doesNotMatch(all, /\b(colour|organis|licence|centre|favourite|recognis|analys(e|ing)\b)/i);
});

test('video: nothing loads before Play, and there is no third-party player', () => {
  const fig = product.match(/<figure class="demo-video[^"]*"[^>]*data-demo-video[^>]*>[\s\S]*?<\/figure>/);
  assert.ok(fig, 'no player on /product/');
  const f = fig[0];
  assert.match(f, /<button type="button" class="start[^"]*"[^>]*aria-label="Play the video: Amplytx CC Studio product overview, 1:06, with captions"/);
  const poster = f.match(/<button[\s\S]*?<img ([^>]+)>/)[1];
  assert.match(poster, new RegExp(`src="${video.poster}"`));
  assert.match(poster, new RegExp(`width="${video.posterWidth}"`));
  assert.match(poster, new RegExp(`height="${video.posterHeight}"`));
  assert.match(poster, /loading="lazy"/);
  assert.match(poster, /alt=""/, 'the button label describes it');
  assert.ok(existsSync(new URL(`../public${video.poster}`, import.meta.url)), `${video.poster} is not in public/`);
  // The <video> is in a <template> (inert) and nowhere else on any page.
  const tpl = f.match(/<template\b[^>]*>([\s\S]*?)<\/template>/);
  assert.ok(tpl, 'the video is not in a template');
  for (const [p, h] of [['product', product], ['home', html('index.html')]]) {
    const outside = h.replace(/<template\b[^>]*>[\s\S]*?<\/template>/g, '');
    assert.doesNotMatch(outside, /<(video|source|track)\b/, `${p}: media outside the template loads on page load`);
    assert.doesNotMatch(h, /<iframe\b|youtube|youtu\.be|vimeo/i, p);
  }
  const v = tpl[1];
  assert.match(v, /<video controls playsinline preload="auto"/);
  assert.match(v, new RegExp(`<source src="${video.src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" type="video/mp4"`));
  assert.match(v, /<track kind="captions" src="\/video\/tour\.en\.vtt" srclang="en" label="English" default/);
  assert.match(f, /Lab appliance, sample data\./);
  // The click handler is bundled with the page.
  assert.match(product, /data-demo-video/);
});

test('video: on /product/ after the hero; the home page keeps its tour link to /product/', () => {
  const i = product.indexOf('<section id="video"');
  assert.ok(i > 0, 'no #video section');
  assert.ok(i < product.indexOf('<section id="tour"'), 'the video comes before the stills tour');
  assert.ok(i > product.indexOf('class="hero"'), 'the video comes after the hero');
  // The home page's first screen is unchanged (W5 sized it for the hero capture); its tour link
  // lands on /product/, where the video is the first section after the hero.
  assert.match(html('index.html'), /<a href="\/product\/"[^>]*>Take the 2-minute tour →<\/a>/);
  assert.doesNotMatch(html('index.html'), /data-demo-video/);
});

test('video: the CSP lets it play and keeps the Turnstile policy', () => {
  const site = csp('/*');
  assert.deepEqual(site['default-src'], ["'self'"]);
  assert.deepEqual(site['media-src'], ["'self'", 'https://downloads.amplytx.com']);
  assert.deepEqual(site['frame-ancestors'], ["'none'"]);
  assert.equal(site['frame-src'], undefined, 'no frames allowed: no third-party player');
  for (const p of ['/buy/invoice', '/buy/invoice/']) {
    const inv = csp(p);
    assert.deepEqual(inv['script-src'], ["'self'", "'unsafe-inline'", 'https://challenges.cloudflare.com'], p);
    assert.deepEqual(inv['frame-src'], ['https://challenges.cloudflare.com'], p);
    assert.deepEqual(inv['connect-src'], ["'self'", 'https://challenges.cloudflare.com'], p);
    assert.match(headers, new RegExp(`^${p.replace(/\//g, '\\/')}\\r?\\n\\s+! Content-Security-Policy`, 'm'), `${p} must still replace the site CSP`);
  }
});

test('video: the deploy guard refuses the placeholder; a real file must be allowed by the CSP', () => {
  const guard = readFileSync('scripts/deploy.mjs', 'utf8');
  assert.match(guard, /\/REPLACE_\/\.test\(/, 'scripts/deploy.mjs no longer refuses REPLACE_');
  if (video.src.includes('REPLACE_')) {
    assert.match(product, /REPLACE_W9_VIDEO_MP4/, 'the placeholder must reach the built page so the guard sees it');
    return;
  }
  if (video.src.startsWith('/')) {
    assert.match(video.src, /^\/video\/[\w.-]+\.mp4$/);
    assert.ok(existsSync(new URL(`../public${video.src}`, import.meta.url)), `${video.src} is not in public/`);
  } else {
    const u = new URL(video.src);
    assert.equal(u.protocol, 'https:');
    assert.ok(csp('/*')['media-src'].includes(u.origin), `${u.origin} is not in media-src`);
    assert.match(u.pathname, /^\/video\/[\w.-]+\.mp4$/);
  }
});
