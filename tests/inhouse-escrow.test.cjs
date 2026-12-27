const assert = require('assert');
const H = require('../inhouse-escrow.js');

assert.strictEqual(H.isSafeguardEscrow({ intake: { escrowCompany: 'Safeguard Escrow' } }), true);
assert.strictEqual(H.isSafeguardEscrow({ intake: { escrowCompany: 'Safe Guard' } }), true);
assert.strictEqual(H.isSafeguardEscrow({ intake: { escrowCompany: 'Sage Guard', escrowEmail: 'team@safeguardescrowinc.com' } }), true);
assert.strictEqual(H.isSafeguardEscrow({ escrowCompany: 'SAFE GUARD ESCROW INC' }), true);
assert.strictEqual(H.isSafeguardEscrow({ intake: JSON.stringify({ escrowCompany: 'safeguard escrow inc' }) }), true);
assert.strictEqual(H.isSafeguardEscrow({ intake: { escrowEmail: 'Team@SafeguardEscrowInc.com' } }), true);
assert.strictEqual(H.isSafeguardEscrow({ intake: { escrowCompany: 'Inland Empire Escrow' } }), false);
assert.strictEqual(H.isSafeguardEscrow({ intake: { escrowCompany: 'PARKFIELD ESCROW, INC.' } }), false);
assert.strictEqual(H.isSafeguardEscrow({ intake: { escrowCompany: 'Inland Escrow', escrowEmail: 'desk@inlandescrow.com' } }), false);
assert.strictEqual(H.isSafeguardEscrow({}), false);

assert.strictEqual(H.saleAmount({ intake: { finalPrice: '730000', purchasePrice: '725000' } }), 730000);
assert.strictEqual(H.saleAmount({ intake: { finalPrice: '0', purchasePrice: '615000' } }), 615000);
assert.strictEqual(H.grossCommission({ intake: { purchasePrice: '540000', commission: '2.5', commissionType: 'percent' } }), 13500);
assert.strictEqual(H.grossCommission({ intake: { finalPrice: '610000', purchasePrice: '615000', commission: '15000', commissionType: 'amount' } }), 15000);
assert.strictEqual(H.grossCommission({ intake: { purchasePrice: '489000' } }), null);

assert.strictEqual(H.activityDate({ status: 'Closed', closedAt: '2026-10-18', intake: { estCloseDate: '2026-10-20' } }), '2026-10-18');
assert.strictEqual(H.activityDate({ status: 'In Escrow', intake: { estCloseDate: '2026-12-18', contractDate: '2026-11-22' } }), '2026-12-18');
assert.strictEqual(H.activityDate({ status: 'Active', createdAt: '2026-12-04', intake: {} }), '2026-12-04');

const sum = H.summarize(H.previewTransactions());
assert.strictEqual(sum.count, 4);
assert.strictEqual(sum.inEscrow, 1);
assert.strictEqual(sum.closed, 2);
assert.strictEqual(sum.volume, 730000 + 610000 + 540000 + 489000);
assert.strictEqual(sum.commission, 730000 * 0.025 + 15000 + 540000 * 0.025 + 489000 * 0.02);
assert.ok(sum.months.length >= 3);
assert.ok(sum.rows.every(r => r.property && r.agent && r.escrowNumber));
assert.ok(!sum.rows.some(r => /Lime|University/.test(r.property)));
assert.strictEqual(H.compactMoney(730000), '$730K');
assert.strictEqual(H.compactMoney(1200000), '$1.2M');
assert.strictEqual(H.compactMoney(610000), '$610K');
assert.strictEqual(H.compactMoney(489000), '$489K');
console.log('inhouse escrow tests ok');
