import assert from 'node:assert/strict'; import { offer, plain } from './visa.mjs';
const yes = [
    'Visa sponsorship: We do sponsor visas! However, we aren\'t able to successfully sponsor visas for every role and every candidate. But if we make you an offer, we will make every reasonable effort to get you a visa, and we retain an immigration lawyer to help with this.',
    'We offer visa sponsorship and relocation assistance.', 'Visa sponsorship is available for this position.', 'Sponsorship available.', 'Benefits\nVisa sponsorship\nDental', '• Relocation and visa support',
    'We are happy to sponsor H-1B visas for the right engineer.', 'We can sponsor your work visa.', 'H-1B sponsorship: Yes', 'We provide visa and relocation support to help you move to Berlin.', 'Visa sponsorship and relocation package offered', 'We will support your visa application.',
    'The company provides immigration support, including green cards.', 'International relocation support, including visa sponsorship',
];
const no = [
    'Will you now or in the future require visa sponsorship?', 'We are unable to sponsor visas.', 'Visa sponsorship is not available for this role.', 'This position is not eligible for visa sponsorship.', 'We do not offer visa sponsorship at this time.', 'No visa sponsorship.',
    'Must be authorized to work in the US without visa sponsorship.', 'Candidates must be able to work without sponsorship.', 'Visa sponsorship: No', 'We accept Visa and Mastercard.', 'You will support Visa card programs.', 'Work with the executive sponsor of each project.',
    'We offer great benefits. We cannot provide visa sponsorship.', 'We offer visa sponsorship.\nSponsorship is not available for this role.', 'Sell sponsorship packages to brands.', 'Visa sponsorship may be available depending on the role.', 'You will manage visa and immigration cases for our clients.',
    'Applicants must have the right to work in the UK, as we can\'t provide visa sponsorship.', 'The clinical trial sponsor provides support.', 'This employer participates in E-Verify.', 'Please state whether you need visa sponsorship.', 'Only candidates who have a valid work permit.', 'You will coordinate visa sponsorship for new hires.',
];
for (const t of yes) assert.ok(offer(t), `should count: ${t}`); for (const t of no) assert.equal(offer(t), null, `should not count: ${t}`);
assert.equal(plain('&lt;p&gt;We&amp;rsquo;re hiring&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Visa sponsorship&lt;/li&gt;&lt;/ul&gt;'), 'We’re hiring\nVisa sponsorship');
for (const t of yes) assert.ok(offer(t).split(' ').filter((w) => w !== '…').length <= 14);
console.log('ok'); for (const t of yes) console.log(' ', offer(t));
