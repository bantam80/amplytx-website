// Reads secrets from Infisical over REST (machine identity, Universal Auth). Nothing is written to disk.
// Env: INFISICAL_CLIENT_ID, INFISICAL_CLIENT_SECRET, INFISICAL_PROJECT_ID (required);
//      INFISICAL_URL, INFISICAL_ENV (default dev), INFISICAL_PATH (default /)
const base = process.env.INFISICAL_URL ?? 'https://vault.lab.amplytx.com';
const environment = process.env.INFISICAL_ENV ?? 'dev';
const secretPath = process.env.INFISICAL_PATH ?? '/';

export function fail(msg) {
  console.error(msg);
  process.exit(1);
}

async function json(res, what, used) {
  if (res.ok) return res.json();
  let msg = '';
  try { msg = (await res.json()).message ?? ''; } catch { /* no body */ }
  fail(`${what} failed: HTTP ${res.status} ${msg}\nUsed: ${used}`);
}

export async function loadSecrets() {
  const { INFISICAL_CLIENT_ID: clientId, INFISICAL_CLIENT_SECRET: clientSecret, INFISICAL_PROJECT_ID: projectId } = process.env;
  if (!clientId || !clientSecret || !projectId) {
    fail('Set INFISICAL_CLIENT_ID, INFISICAL_CLIENT_SECRET and INFISICAL_PROJECT_ID.');
  }
  const used = `project=${projectId} environment=${environment} path=${secretPath}`;
  const login = await json(
    await fetch(`${base}/api/v1/auth/universal-auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clientId, clientSecret }),
    }),
    'Infisical login',
    used,
  );
  const q = new URLSearchParams({ workspaceId: projectId, environment, secretPath });
  const list = await json(
    await fetch(`${base}/api/v3/secrets/raw?${q}`, { headers: { authorization: `Bearer ${login.accessToken}` } }),
    'Infisical secret read',
    used,
  );
  const secrets = Object.fromEntries(list.secrets.map((s) => [s.secretKey, s.secretValue]));
  for (const k of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) {
    if (!secrets[k]) fail(`Secret ${k} not found (${used}).`);
  }
  return secrets;
}
