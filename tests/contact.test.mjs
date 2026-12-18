// The contact form must reach a real inbox, or say plainly that it did not (functions/api/contact.ts).
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost, CONTACT_EMAIL } from '../functions/api/contact.ts';
import { site } from '../src/config.ts';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const post = (fields) => {
  const body = new FormData();
  for (const [k, v] of Object.entries({ topic: 'demo', name: 'Pat Example', email: 'pat@example.com', company: 'Example Co', message: 'Hello', ...fields })) body.set(k, v);
  return new Request('https://amplytx.com/api/contact', { method: 'POST', body });
};
const record = (status = 200) => {
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return new Response('{}', { status }); };
  return calls;
};

test('the form delivers to the address the site shows', () => {
  assert.equal(CONTACT_EMAIL, 'support@amplifiresolutions.com');
  assert.equal(site.contactEmail, CONTACT_EMAIL);
});

test('without a delivery channel the visitor is told to email us, not that it was sent', async () => {
  const calls = record();
  const r = await onRequestPost({ request: post({}), env: {} });
  assert.equal(r.status, 503);
  assert.match(await r.text(), /support@amplifiresolutions\.com/);
  assert.equal(calls.length, 0);
});

test('ZeptoMail delivery emails support with the visitor as Reply-To', async () => {
  const calls = record();
  const r = await onRequestPost({ request: post({ name: 'Pat\r\nBcc: x@evil.example' }), env: { ZEPTOMAIL_TOKEN: 'tok' } });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), 'https://amplytx.com/contact/?sent=1#sent');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.zeptomail.com/v1.1/email');
  assert.equal(calls[0].init.headers.authorization, 'Zoho-enczapikey tok');
  const m = JSON.parse(calls[0].init.body);
  assert.equal(m.from.address, 'noreply@amplytx.com');
  assert.deepEqual(m.to, [{ email_address: { address: 'support@amplifiresolutions.com' } }]);
  assert.deepEqual(m.reply_to, [{ address: 'pat@example.com', name: 'Pat Bcc: x@evil.example' }]);
  assert.doesNotMatch(m.subject, /[\r\n]/);
  assert.equal(m.track_opens, false);
  assert.match(m.subject, /^amplytx\.com contact: Book a demo from Pat/);
  assert.match(m.textbody, /^Topic: Book a demo$/m);
});

test('a failed delivery is reported, not hidden', async () => {
  record(500);
  const r = await onRequestPost({ request: post({}), env: { ZEPTOMAIL_TOKEN: 'tok' } });
  assert.equal(r.status, 502);
  assert.match(await r.text(), /support@amplifiresolutions\.com/);
});

test('one working channel is enough', async () => {
  const calls = [];
  globalThis.fetch = async (url) => { calls.push(String(url)); return new Response('{}', { status: String(url).includes('zeptomail') ? 500 : 200 }); };
  const r = await onRequestPost({ request: post({}), env: { ZEPTOMAIL_TOKEN: 'tok', ZOHO_LEAD_WEBHOOK: 'https://flow.zoho.com/hook' } });
  assert.equal(r.status, 303);
  assert.equal(calls.length, 2);
});

test('the honeypot and bad input send nothing', async () => {
  const calls = record();
  assert.equal((await onRequestPost({ request: post({ website: 'spam' }), env: { ZEPTOMAIL_TOKEN: 'tok' } })).status, 303);
  assert.equal((await onRequestPost({ request: post({ email: 'not-an-email' }), env: { ZEPTOMAIL_TOKEN: 'tok' } })).status, 400);
  assert.equal(calls.length, 0);
});

test('the sender is noreply@amplytx.com unless MAIL_FROM names a valid address', async () => {
  for (const [MAIL_FROM, want] of [[undefined, 'noreply@amplytx.com'], ['website@amplytx.com', 'website@amplytx.com'], ['not an address', 'noreply@amplytx.com']]) {
    const calls = record();
    await onRequestPost({ request: post({}), env: { ZEPTOMAIL_TOKEN: 'tok', MAIL_FROM } });
    assert.equal(JSON.parse(calls[0].init.body).from.address, want);
  }
});

test('topics: old ?topic=quote and unknown values map to known topics, never echoed raw', async () => {
  for (const [topic, label] of [['quote', 'Sales question'], ['trial', 'Sales question'], ['support', 'Support (existing customer)'], ['partner', 'Partner'], ['<b>x</b>', 'Something else']]) {
    const calls = record();
    await onRequestPost({ request: post({ topic }), env: { ZEPTOMAIL_TOKEN: 'tok' } });
    const m = JSON.parse(calls[0].init.body);
    assert.ok(m.subject.includes(`: ${label} from`), `${topic} -> ${m.subject}`);
  }
});
