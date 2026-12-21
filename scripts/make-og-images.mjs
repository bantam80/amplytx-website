// Makes the social preview images (og:image) listed in src/data/og.ts: 1200 x 630 PNG files in
// public/, each with one product capture, its source line, the logo and a headline, set in the
// self-hosted Inter. Headless Chrome draws them from an HTML page, so the type and colors are the
// site's own.
//
//   node scripts/make-og-images.mjs            (Chrome at its usual Windows, macOS or Linux path)
//   CHROME=/path/to/chrome node scripts/make-og-images.mjs
//
// Run it after changing a headline in og.ts or replacing a capture, then `npm run build` and `npm test`.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { ogSpecs } from '../src/data/og.ts';
import { captures, SOURCE } from '../src/data/captures.ts';
import { site } from '../src/config.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const file = (p) => pathToFileURL(join(pub, p)).href;
const chrome = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find(existsSync);
if (!chrome) throw new Error('Chrome not found: set CHROME to its path');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const GAP = 14;
const page = (spec) => {
  const cs = spec.captures.map((id) => captures[id]);
  if (new Set(cs.map((c) => c.set)).size !== 1) throw new Error(`${spec.file}: captures from more than one set need their own source lines`);
  // The captures, stacked, fill the right side at most 660 x 480 at one width, keeping their aspect ratios.
  const w = Math.round(Math.min(660, cs.reduce((m, c) => Math.min(m, c.width), Infinity),
    (480 - GAP * (cs.length - 1)) / cs.reduce((s, c) => s + c.height / c.width, 0)));
  const imgs = cs.map((c) => `<img src="${file(c.src.slice(1))}" alt="" style="height:${Math.round(w * c.height / c.width)}px">`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Inter; font-weight: 100 900; src: url("${file('fonts/inter-latin-wght-normal.woff2')}") format("woff2"); }
* { box-sizing: border-box; margin: 0; }
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { background: radial-gradient(900px 500px at 85% 20%, #17233a 0%, #0b1220 60%); color: #e8eef8; font-family: Inter, sans-serif; display: flex; align-items: center; gap: 44px; padding: 0 56px; }
.text { flex: 1; display: flex; flex-direction: column; gap: 22px; }
.brand { display: flex; align-items: center; gap: 14px; font-weight: 700; font-size: 30px; letter-spacing: -0.01em; }
.brand img { width: 56px; height: 56px; }
h1 { font-size: 44px; line-height: 1.1; letter-spacing: -0.025em; font-weight: 750; }
p { font-size: 22px; line-height: 1.4; color: #a3b3cc; }
.url { font-size: 22px; font-weight: 600; color: #f26a10; }
figure { flex: none; width: ${w}px; display: flex; flex-direction: column; gap: ${GAP}px; }
figcaption { margin-top: -4px; }
figure img { width: ${w}px; border-radius: 12px; border: 1px solid #25344f; box-shadow: 0 18px 50px rgba(0,0,0,.45); display: block; }
figcaption { font-size: 17px; color: #a3b3cc; text-align: right; }
</style></head><body>
<div class="text">
  <div class="brand"><img src="${file('logo-96.png')}" alt="">${esc(site.product)}</div>
  <h1>${esc(spec.headline)}</h1>
  <p>${esc(spec.sub)}</p>
  <div class="url">amplytx.com</div>
</div>
<figure>${imgs}<figcaption>${esc(SOURCE[cs[0].set])}</figcaption></figure>
</body></html>`;
};

const tmp = mkdtempSync(join(tmpdir(), 'og-'));
try {
  for (const spec of Object.values(ogSpecs)) {
    const html = join(tmp, 'og.html');
    const shot = join(tmp, 'og.png');
    writeFileSync(html, page(spec));
    execFileSync(chrome, [
      '--headless=new', '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      `--user-data-dir=${join(tmp, 'profile')}`, '--allow-file-access-from-files', '--virtual-time-budget=3000',
      '--window-size=1200,630', `--screenshot=${shot}`, pathToFileURL(html).href,
    ], { stdio: 'ignore' });
    const out = join(pub, spec.file);
    mkdirSync(dirname(out), { recursive: true });
    const img = sharp(shot);
    const { width, height } = await img.metadata();
    if (width !== 1200 || height !== 630) throw new Error(`${spec.file}: Chrome drew ${width} x ${height}, not 1200 x 630`);
    await img.png({ compressionLevel: 9, effort: 10 }).toFile(out);
    console.log(`${spec.file}: ${Math.round(statSync(out).size / 1024)} KB`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
