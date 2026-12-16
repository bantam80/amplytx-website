// Cloudflare Pages Function: POST /api/partner
// The "Become a partner" application on /partners. Each application is emailed through ZeptoMail
// (src/lib/mailer.ts) to site.partnerApplicationsTo, with the applicant as Reply-To. PARTNER_TO (Pages
// variable) overrides the recipient. Without ZEPTOMAIL_TOKEN, or if ZeptoMail refuses, the applicant is
// told it was not sent and to email us instead; the page never claims a send that did not happen.
import { site } from '../../src/config.ts';
import { sendMail, field, notSent, EMAIL_RE, type MailEnv } from '../../src/lib/mailer.ts';

interface Env extends MailEnv { PARTNER_TO?: string }

const PHONE_RE = /^\+?[0-9 ().-]{7,25}$/;
const SITE_RE = /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i;

export const REQUIRED = ['first_name', 'last_name', 'company', 'job_title', 'email', 'phone', 'company_website', 'region', 'message'] as const;

export function readApplication(form: FormData) {
  const a = {
    first_name: field(form, 'first_name', 80), last_name: field(form, 'last_name', 80),
    company: field(form, 'company', 200), job_title: field(form, 'job_title', 120),
    email: field(form, 'email', 200), phone: field(form, 'phone', 40),
    company_website: field(form, 'company_website', 200), region: field(form, 'region', 120),
    message: field(form, 'message', 4000, true),
    fortivoice_experience: field(form, 'fortivoice_experience', 2000, true),
    fortivoice_customers: field(form, 'fortivoice_customers', 40),
    consent: field(form, 'consent', 10),
  };
  const missing = REQUIRED.filter((k) => !a[k]);
  const problems: string[] = [];
  if (missing.length) problems.push(`fill in ${missing.join(', ').replaceAll('_', ' ')}`);
  if (a.email && !EMAIL_RE.test(a.email)) problems.push('give a valid work email');
  if (a.phone && !PHONE_RE.test(a.phone)) problems.push('give a valid phone number');
  if (a.company_website && !SITE_RE.test(a.company_website)) problems.push('give your company website address');
  if (a.consent !== 'yes') problems.push('tick the box to agree that we may contact you');
  return { a, problems };
}

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const form = await request.formData();
  const done = new URL('/partners?sent=1#apply', request.url).href;
  if (String(form.get('website') ?? '') !== '') return Response.redirect(done, 303); // honeypot, as on /contact
  const { a, problems } = readApplication(form);
  if (problems.length) {
    return new Response(`Please go back and ${problems.join('; ')}.`, { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  if (!env.ZEPTOMAIL_TOKEN) {
    console.error('partner: ZEPTOMAIL_TOKEN is not set; application not sent');
    return notSent(503, site.contactEmail);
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
      'The applicant agreed to be contacted about the partner programme (privacy policy: https://amplytx.com/privacy/).',
      '-- Reply to this email to answer the applicant.',
    ].join('\n'),
  });
  if (!ok) {
    console.error('partner: ZeptoMail did not accept the application');
    return notSent(502, site.contactEmail);
  }
  return Response.redirect(done, 303);
};
