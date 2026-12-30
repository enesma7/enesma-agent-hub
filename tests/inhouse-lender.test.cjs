const assert = require('assert');
const H = require('../inhouse-lender.js');

assert.strictEqual(H.getInHouseLender({ intake: { loanOfficerName: 'Eileen Mirabal' } }), 'lender-eileen-mirabal');
assert.strictEqual(H.getInHouseLender({ intake: { lenderEmail: 'eileen@yourlendingteam.net' } }), 'lender-eileen-mirabal');
assert.strictEqual(H.getInHouseLender({ intake: { lenderEmail: 'Desk@YourLendingTeam.net' } }), 'lender-eileen-mirabal');
assert.strictEqual(H.getInHouseLender({ intake: { lender: 'Exclusive Mortgage Company' } }), 'lender-eileen-mirabal');
assert.strictEqual(H.getInHouseLender({ intake: { lender: 'Exclusive Mortgage Company', loanOfficerName: 'Enrique Esparza' } }), 'lender-enrique-esparza');
assert.strictEqual(H.getInHouseLender({ intake: { lenderEmail: 'loansbyenrique@gmail.com' } }), 'lender-enrique-esparza');
assert.strictEqual(H.getInHouseLender({ intake: { loanOfficerName: 'Mike Berrios' } }), 'lender-mike-berrios');
assert.strictEqual(H.getInHouseLender({ intake: { loanOfficer: 'Berrios' } }), 'lender-mike-berrios');
assert.strictEqual(H.getInHouseLender({ intake: { lenderEmail: 'berriosteam@ihfloans.com' } }), 'lender-mike-berrios');
assert.strictEqual(H.getInHouseLender({ intake: { lenderEmail: 'team@ihfloans.com' } }), 'lender-mike-berrios');
assert.strictEqual(H.getInHouseLender({ intake: { lender: 'Integrity Home Finance' } }), 'lender-mike-berrios');
assert.strictEqual(H.getInHouseLender({ lender: 'Exclusive Mortgage', loanOfficerName: 'Eileen  Mirabal' }), 'lender-eileen-mirabal');
assert.strictEqual(H.getInHouseLender({ intake: JSON.stringify({ lender: 'Integrity Home Finance', loanOfficerName: 'Mike Berrios' }) }), 'lender-mike-berrios');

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

const eileen = H.summarize(H.previewTransactions(), 'lender-eileen-mirabal');
assert.strictEqual(eileen.count, 2);
assert.strictEqual(eileen.volume, 730000 + 489000);
assert.ok(eileen.months.length >= 2);
assert.ok(eileen.rows.every(r => r.lender === 'Eileen Mirabal'));

const mike = H.summarize(H.previewTransactions(), 'lender-mike-berrios');
assert.strictEqual(mike.count, 2);
assert.strictEqual(mike.closed, 2);
assert.strictEqual(mike.commission, 15000 + 670000 * 0.025);

const enrique = H.summarize(H.previewTransactions(), 'lender-enrique-esparza');
assert.strictEqual(enrique.count, 2);
assert.strictEqual(enrique.inEscrow, 2);
console.log('inhouse lender tests ok');
