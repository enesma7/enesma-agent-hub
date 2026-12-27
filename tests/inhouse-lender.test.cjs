const assert = require('assert');
const H = require('../inhouse-lender.js');

assert.strictEqual(H.getInHouseLender({ intake: { loanOfficerName: 'Eileen Mirabal' } }), 'eileen-mirabal');
assert.strictEqual(H.getInHouseLender({ intake: { lenderEmail: 'eileen@yourlendingteam.net' } }), 'eileen-mirabal');
assert.strictEqual(H.getInHouseLender({ intake: { lenderEmail: 'Desk@YourLendingTeam.net' } }), 'eileen-mirabal');
assert.strictEqual(H.getInHouseLender({ intake: { lender: 'Exclusive Mortgage Company' } }), 'eileen-mirabal');
assert.strictEqual(H.getInHouseLender({ intake: { lender: 'Exclusive Mortgage Company', loanOfficerName: 'Enrique Esparza' } }), 'enrique-esparza');
assert.strictEqual(H.getInHouseLender({ intake: { lenderEmail: 'loansbyenrique@gmail.com' } }), 'enrique-esparza');
assert.strictEqual(H.getInHouseLender({ intake: { loanOfficerName: 'Mike Berrios' } }), 'mike-berrios');
assert.strictEqual(H.getInHouseLender({ intake: { loanOfficer: 'Berrios' } }), 'mike-berrios');
assert.strictEqual(H.getInHouseLender({ intake: { lenderEmail: 'berriosteam@ihfloans.com' } }), 'mike-berrios');
assert.strictEqual(H.getInHouseLender({ intake: { lenderEmail: 'team@ihfloans.com' } }), 'mike-berrios');
assert.strictEqual(H.getInHouseLender({ intake: { lender: 'Integrity Home Finance' } }), 'mike-berrios');
assert.strictEqual(H.getInHouseLender({ lender: 'Exclusive Mortgage', loanOfficerName: 'Eileen  Mirabal' }), 'eileen-mirabal');
assert.strictEqual(H.getInHouseLender({ intake: JSON.stringify({ lender: 'Integrity Home Finance', loanOfficerName: 'Mike Berrios' }) }), 'mike-berrios');

assert.strictEqual(H.getInHouseLender({ intake: { lender: 'City National Bank', loanOfficerName: 'Maria Looney' } }), null);
assert.strictEqual(H.getInHouseLender({ intake: { lender: 'N/A' } }), null);
assert.strictEqual(H.getInHouseLender({ intake: { lender: 'Cash' } }), null);
assert.strictEqual(H.getInHouseLender({ intake: { loanOfficerName: 'Maria Looney' } }), null);
assert.strictEqual(H.getInHouseLender({}), null);

const all = H.summarize(H.previewTransactions());
assert.strictEqual(all.count, 6);
assert.strictEqual(all.lenders.length, 3);
assert.strictEqual(all.lenders[0].count, 2);
assert.strictEqual(all.lenders[1].count, 2);
assert.strictEqual(all.lenders[2].count, 2);
assert.ok(!all.rows.some(r => /Lime|Market/.test(r.property)));

const eileen = H.summarize(H.previewTransactions(), 'eileen-mirabal');
assert.strictEqual(eileen.count, 2);
assert.strictEqual(eileen.volume, 730000 + 489000);
assert.ok(eileen.months.length >= 2);
assert.ok(eileen.rows.every(r => r.lender === 'Eileen Mirabal'));

const mike = H.summarize(H.previewTransactions(), 'mike-berrios');
assert.strictEqual(mike.count, 2);
assert.strictEqual(mike.closed, 2);
assert.strictEqual(mike.commission, 15000 + 670000 * 0.025);

const enrique = H.summarize(H.previewTransactions(), 'enrique-esparza');
assert.strictEqual(enrique.count, 2);
assert.strictEqual(enrique.inEscrow, 2);
console.log('inhouse lender tests ok');
