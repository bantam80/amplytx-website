// "What leaves the appliance": one row per flow, shown word for word on /security and /privacy
// (W7, 2026-12-18). Plain text only, so tests/claims.test.mjs can find every cell on both pages.
// Checked against the Fortivoice CC Studio repo at origin/main (aa6316e); change it when the
// product changes what it sends:
// - licensing: proto/ccs/v1/link.proto:325-355 (HealthReport), probe/internal/portal/portal.go:74
//   (every 5 minutes), :514-540 (renew, then health, each round), :599-610 (certificate request when
//   due), ADR-022 decision 3 and its "What leaves the appliance" table;
// - updates: docs/install/updates.md:3-11 (nightly check, what it sends), :28 (forced local backup),
//   ADR-022 decision 12 (nothing installs without Update now), probe/internal/updater/agent.go:89;
// - Ask: probe/internal/settings/ask.go:43-46 (default consent text), :78 (privacy mode on by
//   default), probe/internal/settings/llm.go:35 (Gemini, ChatGPT, Claude), probe/internal/ask/service.go:32
//   (no provider key, no Ask);
// - email: probe/internal/mail/router.go:11-25 (only the customer's SMTP; without it, nothing sent);
// - backups: probe/internal/backup/config.go:48-56 (SMB, SFTP; daily, weekly, off),
//   docs/install/backup.md:3, :65;
// - sign-in: docs/install/sign-in-apps.md:3, ADR-022 decision 6 and consequences ("no Amplytx
//   service sits in a customer's sign-in path"), probe/internal/auth/sso.go:26-44.
export const MASK = 'Phone numbers are masked by default (privacy mode); an administrator can turn this off.';

export const flows = [
  {
    flow: 'License check and health report',
    sent: 'Your license ID, software version, status (up, degraded or down), error counts and the number of agents the appliance sees on your phone system. At registration, the one-time registration code; when the appliance certificate is due for renewal, a certificate request. No call records, recordings, phone numbers, names, passwords or settings.',
    to: 'The Amplytx licensing service',
    when: 'About every five minutes while the appliance is online',
    off: 'No. Your license depends on it.',
  },
  {
    flow: 'Software updates',
    sent: "Each night, a request for the signed list of releases, carrying only the appliance's network address and updater version: no customer data, license details or counts. Release files are downloaded only when an administrator presses Update now, and the appliance takes a full local backup before it installs anything.",
    to: 'The Amplytx update service',
    when: 'Once a night, at a random time between 1 and 5 AM appliance time; updates only when an administrator presses Update now',
    off: 'Updates never install by themselves. The nightly check has no switch; if you block it, nothing else is affected.',
  },
  {
    flow: 'Ask (optional AI questions)',
    sent: `Your question and the figures the appliance looks up for it (queue and agent names, counts and times). ${MASK} Call recordings and phone system credentials are never sent.`,
    to: 'The AI provider you chose (Google Gemini, OpenAI ChatGPT or Anthropic Claude), with your own key. Not Amplytx.',
    when: 'Only when someone uses Ask, after a consent screen',
    off: 'Yes. Ask stays off until an administrator enters an AI provider key.',
  },
  {
    flow: 'Email',
    sent: 'Invitations, password links and scheduled reports',
    to: 'Your own mail server (SMTP)',
    when: 'When the appliance sends one of them',
    off: 'Yes. Without a mail server set up, the appliance sends no email and offers the link to copy instead.',
  },
  {
    flow: 'Backups',
    sent: 'A full backup of the appliance, settings and secrets included, encrypted with a passphrase only you know',
    to: 'Your own storage: a Windows or NAS share (SMB) or an SFTP server',
    when: 'On your schedule (daily by default, or weekly) or when you press Back up now',
    off: "Yes. Backup storage is optional. Updates still take a local backup on the appliance's own disk.",
  },
  {
    flow: 'Sign-in',
    sent: "For Microsoft, Google or your own OpenID Connect provider, the standard sign-in exchange; the appliance never sees the person's password. For directory sign-in, the password is checked against your own AD or LDAP server.",
    to: 'Your own identity provider or directory. No Amplytx service is in the path.',
    when: 'When someone signs in',
    off: 'Yes. Each of these is off until an administrator sets it up; passwords kept on the appliance need no outside service.',
  },
] as const;

// Said under the table on both pages, so the list is complete without being a row of its own.
export const FLOWS_NOTE = 'The appliance also asks the time servers you choose for the time. A support bundle is a file an administrator downloads and decides whether to send us; the appliance never sends it.';
