// Makes the smaller WebP copies of every capture in src/data/captures.ts, for the srcset:
// public/shots/<name>.webp -> public/shots/<name>-<w>.webp for each width in `widths`.
// Run after adding or replacing a capture:  node scripts/make-shot-sizes.mjs
// Uses sharp, which Astro already installs. Existing copies are made again, so a replaced capture
// never keeps stale smaller copies. The full-size file is not changed.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { captures } from '../src/data/captures.ts';

const file = (p) => fileURLToPath(new URL(`../public${p}`, import.meta.url));
for (const [id, c] of Object.entries(captures)) {
  const meta = await sharp(file(c.src)).metadata();
  if (meta.width !== c.width || meta.height !== c.height) {
    throw new Error(`${id}: ${c.src} is ${meta.width}x${meta.height}, captures.ts says ${c.width}x${c.height}`);
  }
  for (const w of c.widths) {
    const out = c.src.replace(/\.webp$/, `-${w}.webp`);
    const info = await sharp(file(c.src)).resize({ width: w }).webp({ quality: 82, effort: 6 }).toFile(file(out));
    console.log(`${out}  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} KB`);
  }
}
