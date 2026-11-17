// Deploys dist/ to Cloudflare Pages with secrets pulled from Infisical (see secrets.mjs).
// Secrets go only into the environment of the wrangler child process.
// `node scripts/deploy.mjs <wrangler args>` runs any other wrangler command instead.
import { spawnSync } from 'node:child_process';
import { loadSecrets } from './secrets.mjs';

const secrets = await loadSecrets();
const args = process.argv.slice(2);
const wrangler = args.length ? args : ['pages', 'deploy', 'dist', '--project-name', 'amplytx-website', '--branch', 'main', '--commit-dirty=true'];
const r = spawnSync('npx', ['wrangler', ...wrangler], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, CLOUDFLARE_API_TOKEN: secrets.CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID: secrets.CLOUDFLARE_ACCOUNT_ID },
});
process.exitCode = r.status ?? 1;
