// Copies the self-hosted Inter font (D9) into public/fonts/ from the @fontsource-variable/inter npm
// package (OFL-1.1). The package is not a dependency of the site: the font file is committed, and
// this script is only for refreshing it. To refresh:
//   npm install --no-save @fontsource-variable/inter@5.3.2
//   node scripts/update-fonts.mjs
// Only the variable latin subset, upright, is used (src/styles/global.css @font-face). If the
// package changes its unicode-range for the latin subset, update the @font-face rule to match.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const pkg = 'node_modules/@fontsource-variable/inter';
if (!existsSync(`${pkg}/package.json`)) {
  console.error('Install the package first: npm install --no-save @fontsource-variable/inter@5.3.2');
  process.exit(1);
}
const { version, license } = JSON.parse(readFileSync(`${pkg}/package.json`, 'utf8'));
mkdirSync('public/fonts', { recursive: true });
const file = 'inter-latin-wght-normal.woff2';
copyFileSync(`${pkg}/files/${file}`, `public/fonts/${file}`);
copyFileSync(`${pkg}/LICENSE`, 'public/fonts/LICENSE');
const sha = createHash('sha256').update(readFileSync(`public/fonts/${file}`)).digest('hex');
console.log(`@fontsource-variable/inter ${version} (${license}): public/fonts/${file} sha256 ${sha}`);
