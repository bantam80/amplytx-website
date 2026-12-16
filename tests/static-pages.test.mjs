// The site is built as static HTML, so Astro.url.searchParams is empty at build time: a page that
// shows something for ?sent=1 (or any query) must read it in the browser instead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const pages = readdirSync('src/pages', { recursive: true }).map(String).filter((f) => f.endsWith('.astro'));

test('no page reads the query string at build time', () => {
  for (const f of pages) assert.ok(!readFileSync(join('src/pages', f), 'utf8').includes('Astro.url.searchParams'), f);
});

test('the contact page shows its thanks message for ?sent=1 in the browser', () => {
  const s = readFileSync('src/pages/contact.astro', 'utf8');
  assert.match(s, /id="sent" hidden>Thanks\. We have your message/);
  assert.match(s, /q\.get\('sent'\) === '1'/);
});

test('the partners page shows its thanks message for ?sent=1 in the browser', () => {
  const s = readFileSync('src/pages/partners.astro', 'utf8');
  assert.match(s, /id="sent" hidden>Thanks\. We have your application/);
  assert.match(s, /get\('sent'\) === '1'/);
});
