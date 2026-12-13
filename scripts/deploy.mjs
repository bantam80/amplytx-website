// Deploys dist/ to Cloudflare Pages with secrets pulled from Infisical (see secrets.mjs).
// Secrets go only into the environment of the wrangler child process.
// `node scripts/deploy.mjs <wrangler args>` runs any other wrangler command instead.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSecrets, fail } from './secrets.mjs';

const args = process.argv.slice(2);
if (!args.length) {
  // Refuse to publish pages that still have facts to fill in (src/config.ts `legal`).
  const gaps = readdirSync('dist', { recursive: true })
    .filter((f) => f.endsWith('.html') && /<mark\b[^>]*\bdata-missing\b/.test(readFileSync(join('dist', f), 'utf8')));
  if (gaps.length) fail(`Not deploying: missing facts in ${gaps.join(', ')}. Fill in \`legal\` in src/config.ts.`);
  // Refuse to publish pages that still link a placeholder (every REPLACE_ value in src/config.ts:
  // the live Zoho checkout and customer portal, the appliance release version).
  const unset = readdirSync('dist', { recursive: true })
    .filter((f) => f.endsWith('.html') && /REPLACE_/.test(readFileSync(join('dist', f), 'utf8')));
  if (unset.length) fail(`Not deploying: placeholder links (REPLACE_) in ${unset.join(', ')}. Fill in the REPLACE_ values in src/config.ts.`);
  // Refuse to publish a link to the Beta Zoho organisation (Amplifire_Beta 923871168): its hosted
  // page and customer portal are for local tests only.
  const beta = readdirSync('dist', { recursive: true })
    .filter((f) => f.endsWith('.html') && /c5d0d63cf5b5447dcd3a0ae3dfda8f20|amplifirebetatest/.test(readFileSync(join('dist', f), 'utf8')));
  if (beta.length) fail(`Not deploying: Beta Zoho links in ${beta.join(', ')}. Use the live org's values in src/config.ts.`);
}
const secrets = await loadSecrets();
const wrangler = args.length ? args : ['pages', 'deploy', 'dist', '--project-name', 'amplytx-website', '--branch', 'main', '--commit-dirty=true'];
const r = spawnSync('npx', ['wrangler', ...wrangler], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, CLOUDFLARE_API_TOKEN: secrets.CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID: secrets.CLOUDFLARE_ACCOUNT_ID },
});
process.exitCode = r.status ?? 1;
