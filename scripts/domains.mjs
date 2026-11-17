// Attaches custom domains to the Pages project and creates their DNS records.
// Dry run by default: prints what it would do. Add --apply to make the changes.
// Refuses to touch a name that already has an A, AAAA or CNAME record.
import { loadSecrets, fail } from './secrets.mjs';

const apply = process.argv.includes('--apply');
const project = 'amplytx-website';
const zoneName = 'amplytx.com';
const names = ['amplytx.com', 'www.amplytx.com'];
const target = `${project}.pages.dev`;

const s = await loadSecrets();
const acct = s.CLOUDFLARE_ACCOUNT_ID;
const headers = { authorization: `Bearer ${s.CLOUDFLARE_API_TOKEN}`, 'content-type': 'application/json' };
const cf = async (method, path, body) => {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, { method, headers, body: body && JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.success === false) fail(`${method} ${path} failed: HTTP ${res.status} ${JSON.stringify(j.errors ?? [])}`);
  return j.result;
};

const zones = await cf('GET', `/zones?name=${zoneName}`);
if (!zones.length) fail(`Zone ${zoneName} not visible to this token (needs Zone > Zone > Read on it).`);
const zone = zones[0].id;

const attached = new Set((await cf('GET', `/accounts/${acct}/pages/projects/${project}/domains`)).map((d) => d.name));

for (const name of names) {
  const recs = await cf('GET', `/zones/${zone}/dns_records?name=${name}`);
  const clash = recs.filter((r) => ['A', 'AAAA', 'CNAME'].includes(r.type));
  const ours = clash.length === 1 && clash[0].type === 'CNAME' && clash[0].content === target;
  console.log(`${name}: domain ${attached.has(name) ? 'already attached' : 'to attach'}; DNS ${ours ? 'already correct' : clash.length ? 'CONFLICT ' + clash.map((r) => `${r.type} ${r.content}`).join(', ') : 'to create CNAME -> ' + target}`);
  if (!apply) continue;
  if (clash.length && !ours) fail(`Not touching ${name}: existing record(s). Remove them in Cloudflare first.`);
  if (!attached.has(name)) await cf('POST', `/accounts/${acct}/pages/projects/${project}/domains`, { name });
  if (!ours) await cf('POST', `/zones/${zone}/dns_records`, { type: 'CNAME', name, content: target, proxied: true, ttl: 1 });
  console.log(`  done: ${name}`);
}
if (!apply) console.log('\nDry run only. Re-run with --apply to make these changes.');
