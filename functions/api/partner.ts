// Cloudflare Pages Function: POST /api/partner
// The "Become a partner" application on /partners. Each application is emailed through ZeptoMail
// (src/lib/mailer.ts) to site.partnerApplicationsTo, with the applicant as Reply-To. PARTNER_TO (Pages
// variable) overrides the recipient. Without ZEPTOMAIL_TOKEN, or if ZeptoMail refuses, the applicant is
// told it was not sent and to email us instead; the page never claims a send that did not happen.
// Answers as /api/contact does: JSON for the page's script, otherwise a 303 to the thanks message or
// the partners page with the form re-rendered, values kept and errors shown (src/lib/forms.ts).
import { site } from '../../src/config.ts';
import { sendMail, field, EMAIL_RE, type MailEnv } from '../../src/lib/mailer.ts';
import { partnerForm, sent, failed, notSentMessage, type Errors, type AssetsEnv } from '../../src/lib/forms.ts';

interface Env extends MailEnv, AssetsEnv { PARTNER_TO?: string }

const PHONE_RE = /^\+?[0-9 ().-]{7,25}$/;
const SITE_RE = /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i;
const PAGE = '/partners/';

const MISSING: Record<string, string> = {
  first_name: 'Enter your first name.', last_name: 'Enter your last name.', company: 'Enter your company name.',
  job_title: 'Enter your job title.', email: 'Enter your work email.', phone: 'Enter a phone number.',
  company_website: 'Enter your company website.', region: 'Enter your state or region.', message: 'Tell us about your business.',
};
export const REQUIRED = Object.keys(MISSING) as (keyof typeof MISSING)[];

export function readApplication(form: FormData) {
  const a: Record<string, string> = {
    first_name: field(form, 'first_name', 80), last_name: field(form, 'last_name', 80),
    company: field(form, 'company', 200), job_title: field(form, 'job_title', 120),
    email: field(form, 'email', 200), phone: field(form, 'phone', 40),
    company_website: field(form, 'company_website', 200), region: field(form, 'region', 120),
    message: field(form, 'message', 4000, true),
    fortivoice_experience: field(form, 'fortivoice_experience', 2000, true),
    fortivoice_customers: field(form, 'fortivoice_customers', 40),
    consent: field(form, 'consent', 10),
  };
  const errors: Errors = {};
  for (const k of REQUIRED) if (!a[k]) errors[k] = MISSING[k];
  if (a.email && !EMAIL_RE.test(a.email)) errors.email = 'Enter a valid work email, like name@company.com.';
  if (a.phone && !PHONE_RE.test(a.phone)) errors.phone = 'Enter a valid phone number, like +1 555 010 0100.';
  if (a.company_website && !SITE_RE.test(a.company_website)) errors.company_website = 'Enter your company website address, like example.com.';
  if (a.consent !== 'yes') errors.consent = 'Tick the box so we may contact you about your application.';
  const n = Object.keys(errors).length;
  if (n) errors._form = n === 1 ? 'Please correct the field marked below.' : `Please correct the ${n} fields marked below.`;
  return { a, errors };
}

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const form = await request.formData();
  if (String(form.get('website') ?? '') !== '') return sent(request, PAGE); // honeypot, as on /contact
  const { a, errors } = readApplication(form);
  const fail = (status: number, e: Errors) =>
    failed(request, env, { status, page: PAGE, marker: 'partner', values: a, errors: e, render: partnerForm, title: 'Become a partner' });
  if (errors._form) return fail(400, errors);
  if (!env.ZEPTOMAIL_TOKEN) {
    console.error('partner: ZEPTOMAIL_TOKEN is not set; application not sent');
    return fail(503, { _form: notSentMessage() });
  }
  const to = env.PARTNER_TO && EMAIL_RE.test(env.PARTNER_TO) ? env.PARTNER_TO : site.partnerApplicationsTo;
  const name = `${a.first_name} ${a.last_name}`;
  const ok = await sendMail(env, {
    to, fromName: 'Amplytx partner applications', replyTo: { address: a.email, name },
    subject: `Partner application: ${a.company} (${name})`,
    text: [
      'New partner application from amplytx.com/partners', '',
      `Name: ${name}`, `Job title: ${a.job_title}`, `Company: ${a.company}`, `Company website: ${a.company_website}`,
      `Work email: ${a.email}`, `Phone: ${a.phone}`, `State or region: ${a.region}`,
      `FortiVoice experience: ${a.fortivoice_experience || '(not given)'}`,
      `Approximate number of FortiVoice customers: ${a.fortivoice_customers || '(not given)'}`,
      '', 'Message:', a.message, '',
      'The applicant agreed to be contacted about the partner program (privacy policy: https://amplytx.com/privacy/).',
      '-- Reply to this email to answer the applicant.',
    ].join('\n'),
  });
  if (!ok) {
    console.error('partner: ZeptoMail did not accept the application');
    return fail(502, { _form: notSentMessage() });
  }
  return sent(request, PAGE);
};
