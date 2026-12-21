// Checks the built site (run `npm run build` first, then `node --test tests/`).
//
// The appliance links to the install guide from shipped images (Zoho AC1-T139), so these addresses
// must keep working: the disk protection notices in the Fortivoice CC Studio repo,
// web/apps/appliance/src/disk/client.ts and probe/internal/localui/nojs_licence.go. Add any new
// amplytx.com/docs link the product gains to PRODUCT_DOCS_LINKS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const PRODUCT_DOCS_LINKS = [
  'https://amplytx.com/docs/install/#virtual-tpm',
  'https://amplytx.com/docs/install/#secure-boot',
];

const dist = (path) => {
  const p = new URL(path, 'https://amplytx.com').pathname.replace(/^\//, '').replace(/\/?$/, '/index.html');
  return readFileSync(new URL(`../dist/${p}`, import.meta.url), 'utf8');
};

test('every product docs link has a page and its anchor', () => {
  for (const link of PRODUCT_DOCS_LINKS) {
    const u = new URL(link);
    const html = dist(u.pathname);
    if (u.hash) assert.match(html, new RegExp(`\\bid="${u.hash.slice(1)}"`), `${link}: no element with that id`);
  }
});

test('the download page links every file of the configured release', async () => {
  const { appliance } = await import('../src/config.ts').catch(() => ({}));
  const html = dist('/download');
  assert.doesNotMatch(html, /REPLACE_/);
  const version = appliance?.version ?? html.match(/Version ([0-9]{8}\.[0-9a-f]{12}-r[0-9]+)/)?.[1];
  assert.ok(version, 'the page names a release version');
  const base = `https://downloads.amplytx.com/${version}/`;
  for (const f of ['ova', 'vhdx', 'qcow2'].map((x) => `ccs-appliance_${version}.${x}`).concat(['SHA256SUMS', 'SHA256SUMS.sig'])) {
    assert.ok(html.includes(`href="${base}${f}"`), `no link to ${base}${f}`);
  }
  assert.ok(html.includes('href="/cosign.pub"'), 'no link to the release key');
  assert.match(html, /837ce5f86934484cc5fd5afb57c3e6050d964729cbf820981c3c1b92e1805486/);
  // Each image's SHA-256 (its SHA256SUMS line) is shown beside it, and no other release is offered.
  if (appliance) {
    for (const i of appliance.images) {
      assert.match(i.sha256 ?? '', /^[0-9a-f]{64}$/, `${i.format}: sha256 in src/config.ts`);
      assert.ok(html.includes(i.sha256), `${i.format}: SHA-256 not on the page`);
    }
  }
  const offered = new Set([...html.matchAll(/https:\/\/downloads\.amplytx\.com\/([^/"]+)\//g)].map((m) => m[1]));
  assert.deepEqual([...offered], [version], 'the page links files of another release');
});

test('the download page links the release notes, and they are for the release it offers', async () => {
  const { appliance } = await import('../src/config.ts').catch(() => ({}));
  const html = dist('/download');
  assert.match(html, /<a href="\/download\/release-notes\/">Release notes<\/a>/);
  const version = appliance?.version ?? html.match(/Version ([0-9]{8}\.[0-9a-f]{12}-r[0-9]+)/)?.[1];
  const release = version.split('-').pop();
  const notes = dist('/download/release-notes');
  // The newest section, at the top, is for the release on /download.
  assert.equal(notes.match(/Release (r\d+), released/)?.[1], release, `the release notes do not start with ${release}: add its section to src/pages/download/release-notes.astro`);
  assert.match(notes, /<meta name="robots" content="noindex"/);
  // Customer-facing: no build or commit IDs.
  assert.ok(!notes.includes(version), 'the notes show the full build version');
});
