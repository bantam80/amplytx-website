// Shared FAQ answers. Keep every answer true of what is built and tested today.
export const faq = [
  { q: 'What is Amplytx CC Studio?', a: 'Amplytx CC Studio is live wallboard and reporting software for FortiVoice phone systems. It runs as a virtual appliance on your own network and shows live agent, queue and call information, plus historical reports.' },
  { q: 'Does my call data leave my network?', a: 'No. Call records, agent activity, queue statistics, wallboards and reports stay on the appliance you run. Amplytx receives only billing, licence and basic appliance-health information. The privacy policy lists it in full.' },
  { q: 'Which FortiVoice versions and platforms does it work with?', a: 'It is tested with FortiVoice 7.4.x on-premises systems. The compatibility page lists exactly what is tested and what is not yet, and we will say so plainly rather than guess.' },
  { q: 'How is it priced?', a: 'One plan with every feature: a platform fee of $2,500 per year plus $3 per agent per month, billed together once a year. Every agent seat gets a volume discount of 1% for each full 25 agents, up to 20% from 500 agents. The platform fee is not discounted.' },
  { q: 'Do you charge sales tax?', a: 'No. We do not charge sales tax on Amplytx CC Studio.' },
  { q: 'Can I add agents during the year?', a: 'Yes. Agents added part-way through the year are charged only for the time left until your renewal date.' },
  { q: 'Do I need an AI account to use it?', a: 'No. The Ask feature, which answers plain-language questions about your data, is optional. If you turn it on, the appliance uses your own AI provider key and sends the question straight to the provider you choose. Amplytx does not receive it.' },
  { q: 'How do my staff sign in?', a: 'With a password you set, through your directory, or with your own Microsoft, Google or other single sign-on app. Sign-in happens on the appliance; Amplytx is not part of it. An administrator invites each person and chooses their roles.' },
] as const;
