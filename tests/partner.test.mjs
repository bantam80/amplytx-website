// The partner application (functions/api/partner.ts) is emailed to the configured recipient, or the
// applicant is told plainly that it was not sent.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/partner.ts';
import { site } from '../src/config.ts';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const good = {
  first_name: 'Pat', last_name: 'Example', company: 'Example Networks', job_title: 'Sales director',
  email: 'pat@example.com', phone: '+1 (555) 010-0100', company_website: 'example.com', region: 'Georgia',
  message: 'We sell FortiVoice.', consent: 'yes',
};
const post = (fields) => {
  const body = new FormData();
  for (const [k, v] of Object.entries({ ...good, ...fields })) if (v !== undefined) body.set(k, v);
  return new Request('https://amplytx.com/api/partner', { method: 'POST', body });
};
const record = (status = 200) => {
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return new Response('{}', { status }); };
  return calls;
};

test('the recipient lives in config, not on the page', () => {
  assert.equal(site.partnerApplicationsTo, 'eday@amplifiresolutions.com');
});

test('an application is emailed to the partner recipient with the applicant as Reply-To', async () => {
  const calls = record();
  const r = await onRequestPost({ request: post({ fortivoice_customers: '12' }), env: { ZEPTOMAIL_TOKEN: 'tok' } });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), 'https://amplytx.com/partners/?sent=1#sent');
  const m = JSON.parse(calls[0].init.body);
  assert.equal(m.from.address, 'noreply@amplytx.com');
  assert.deepEqual(m.to, [{ email_address: { address: 'eday@amplifiresolutions.com' } }]);
  assert.deepEqual(m.reply_to, [{ address: 'pat@example.com', name: 'Pat Example' }]);
  assert.match(m.subject, /Example Networks/);
  for (const v of ['Sales director', '+1 (555) 010-0100', 'example.com', 'Georgia', 'We sell FortiVoice.', 'customers: 12']) assert.ok(m.textbody.includes(v), v);
});

test('without the mail token the applicant is told it was not sent', async () => {
  const calls = record();
  const r = await onRequestPost({ request: post({}), env: {} });
  assert.equal(r.status, 503);
  assert.match(await r.text(), /could not send/);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.equal(calls.length, 0);
});

test('a refused send is reported', async () => {
  record(500);
  assert.equal((await onRequestPost({ request: post({}), env: { ZEPTOMAIL_TOKEN: 'tok' } })).status, 502);
});

test('required fields, formats and consent are checked; the honeypot sends nothing', async () => {
  const calls = record();
  for (const bad of [{ phone: '' }, { job_title: '' }, { email: 'nope' }, { phone: 'call me' }, { company_website: 'not a site' }, { consent: undefined }]) {
    const r = await onRequestPost({ request: post(bad), env: { ZEPTOMAIL_TOKEN: 'tok' } });
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
  assert.equal((await onRequestPost({ request: post({ website: 'spam' }), env: { ZEPTOMAIL_TOKEN: 'tok' } })).status, 303);
  assert.equal(calls.length, 0);
});
