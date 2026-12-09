// Shared FAQ answers. Keep every answer true of what is built and tested today.
export const faq = [
  { q: 'What is Amplytx CC Studio?', a: 'Amplytx CC Studio is live wallboard and reporting software for FortiVoice phone systems. It runs as a virtual appliance on your own network and shows live agent, queue and call information, plus historical reports.' },
  { q: 'Does my call data leave my network?', a: 'No. Call records, agent activity, queue statistics, wallboards and reports stay on the appliance you run. Amplytx receives only account, licence, appliance-status and sign-in information. The privacy policy lists it in full.' },
  { q: 'Which FortiVoice versions and platforms does it work with?', a: 'It is tested with FortiVoice 7.4.x on-premises systems. The compatibility page lists exactly what is tested and what is not yet, and we will say so plainly rather than guess.' },
  { q: 'How is it priced?', a: 'One plan with every feature: a platform fee of $2,500 per year plus $3 per agent per month, billed together once a year. Every agent seat gets a volume discount of 1% for each full 25 agents, up to 20% from 500 agents. The platform fee is not discounted.' },
  { q: 'Do you charge sales tax?', a: 'Only Georgia sales tax, for customers in Georgia, and not if your organisation is tax exempt. Tax is worked out at checkout, where tax-exempt customers give their exemption details.' },
  { q: 'Can I add agents during the year?', a: 'Yes. Agents added part-way through the year are charged only for the time left until your renewal date.' },
  { q: 'What does a standby appliance cost?', a: 'A standby appliance, a second appliance ready to take over, is billed at the same yearly price again, so the total is twice the price for one appliance.' },
  { q: 'Do I need an AI account to use it?', a: 'No. The Ask feature, which answers plain-language questions about your data, is optional. If you turn it on, the appliance uses your own AI provider key and sends the question straight to the provider you choose. Amplytx does not receive it.' },
  { q: 'How do my staff sign in?', a: 'With a password you set, or with their Microsoft or Google work account, through the Amplytx portal. An administrator invites each person and chooses their roles.' },
] as const;
