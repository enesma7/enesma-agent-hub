const assert = require('assert');
const P = require('../preferred-partners.js');
const Escrow = require('../inhouse-escrow.js');
const Lender = require('../inhouse-lender.js');

const seeds = P.defaults();
assert.strictEqual(seeds.length, 4);
assert.strictEqual(seeds[0].id, 'escrow-safeguard');
assert.strictEqual(seeds[0].contact_name, '');
assert.strictEqual(seeds[1].email, 'eileen@yourlendingteam.net');
assert.strictEqual(seeds[2].nmls, '155795');
assert.strictEqual(seeds[3].email, 'loansbyenrique@gmail.com');

assert.ok(P.matchEscrow({ intake: { escrowCompany: 'Safe Guard' } }, seeds));
assert.ok(P.matchEscrow({ intake: { escrowEmail: 'team@safeguardescrowinc.com' } }, seeds));
assert.strictEqual(P.matchEscrow({ intake: { escrowCompany: 'Inland Empire Escrow' } }, seeds), null);

assert.strictEqual(P.matchLender({ intake: { loanOfficerName: 'Eileen Mirabal' } }, seeds).id, 'lender-eileen-mirabal');
assert.strictEqual(P.matchLender({ intake: { lender: 'Exclusive Mortgage Company' } }, seeds).id, 'lender-eileen-mirabal');
assert.strictEqual(P.matchLender({ intake: { lender: 'Exclusive Mortgage Company', loanOfficerName: 'Enrique Esparza' } }, seeds).id, 'lender-enrique-esparza');
assert.strictEqual(P.matchLender({ intake: { lenderEmail: 'berriosteam@ihfloans.com' } }, seeds).id, 'lender-mike-berrios');
assert.strictEqual(P.matchLender({ intake: { lender: 'City National Bank', loanOfficerName: 'Maria Looney' } }, seeds), null);

const park = P.normalizePartner({ type: 'escrow', company: 'Parkfield Escrow Inc', email: 'desk@parkfieldescrow.com', aliases: '' });
assert.ok(park.aliases.indexOf('parkfield') >= 0);
assert.ok(park.aliases.indexOf('parkfieldescrow') >= 0);
const withPark = seeds.concat([park]);
assert.ok(P.matchEscrow({ intake: { escrowCompany: 'PARKFIELD ESCROW, INC.' } }, withPark));
assert.strictEqual(Escrow.summarize(Escrow.previewTransactions().concat([{ id: 'pk', title: '1 Park', agentName: 'A', status: 'Closed', closedAt: '2026-11-01', intake: { escrowCompany: 'Parkfield Escrow', purchasePrice: '400000', commission: '2', commissionType: 'percent' } }]), withPark).count, 6);
assert.strictEqual(Escrow.summarize(Escrow.previewTransactions(), seeds.filter(p => p.id !== 'escrow-safeguard')).count, 0);

const jane = P.normalizePartner({ type: 'lender', company: 'Summit Lending', contact_name: 'Jane Doe', email: 'jane@summitlending.com', aliases: '' });
assert.ok(jane.aliases.indexOf('jane') >= 0);
const withJane = seeds.concat([jane]);
assert.strictEqual(P.matchLender({ intake: { loanOfficerName: 'Jane Doe', lender: 'Summit Lending' } }, withJane).id, jane.id);
const lenderSum = Lender.summarize(Lender.previewTransactions().concat([{ id: 'jd', title: '2 Jane', agentName: 'B', status: 'In Escrow', intake: { loanOfficerName: 'Jane Doe', purchasePrice: '500000', commission: '2', commissionType: 'percent', estCloseDate: '2026-12-01' } }]), null, withJane);
assert.strictEqual(lenderSum.count, 7);
assert.ok(lenderSum.lenders.some(l => l.id === jane.id && l.count === 1));
assert.strictEqual(Lender.summarize(Lender.previewTransactions(), null, seeds.filter(p => p.type !== 'lender')).count, 0);

console.log('preferred partners tests ok');
