const assert = require('assert');
const badges = require('../badges.js');

const lilia = {
  id: 'U6gIZHfhfvzyi5I',
  email: 'realtorlilia1@gmail.com',
  slug: 'lilia-amador',
  name: 'Lilia Amador'
};
const enrique = {
  id: 'UYligoJSenB8Yxm',
  email: 'enrique@enesmabroker.com',
  slug: 'enrique-esparza',
  name: 'Enrique Esparza'
};

function ids(agent) {
  return badges.forAgent(agent).map(function (b) { return b.id; });
}

assert.deepStrictEqual(ids(lilia), ['founder-realtor']);
assert.deepStrictEqual(ids({ id: lilia.id }), ['founder-realtor']);
assert.deepStrictEqual(ids({ email: 'RealtorLilia1@gmail.com' }), ['founder-realtor']);
assert.deepStrictEqual(ids({ slug: 'lilia-amador' }), ['founder-realtor']);
assert.deepStrictEqual(ids(enrique), []);
assert.deepStrictEqual(ids({ name: 'Lilia Amador' }), []);
assert.strictEqual(badges.types['top-producer-2027'].label, '2027 Top Producer');
assert.ok(badges.types['top-producer-2027'].png.indexOf('top-producer-2027-badge-256.png?v=') >= 0);
assert.ok(badges.types['top-producer-2027'].webp.indexOf('top-producer-2027-badge-anim-256.webp?v=') >= 0);
assert.ok(badges.types['founder-realtor'].png.indexOf('founder-realtor-badge-256.png?v=') >= 0);
assert.ok(badges.types['founder-realtor'].webp.indexOf('founder-realtor-badge-anim-256.webp?v=') >= 0);
assert.strictEqual(badges.assignments.some(function (row) {
  return (row.badges || []).indexOf('top-producer-2027') >= 0;
}), false);

const html = badges.markup(badges.forAgent(lilia), function (s) {
  return String(s).replace(/"/g, '&quot;');
});
assert.ok(html.indexOf('founder-realtor-badge-anim-256.webp') >= 0);
assert.ok(html.indexOf('founder-realtor-badge-256.png') >= 0);
assert.ok(html.indexOf('alt="Founder Realtor"') >= 0);
assert.ok(html.indexOf('title="Founder Realtor"') >= 0);
assert.ok(html.indexOf('<picture>') >= 0);
assert.strictEqual(badges.markup([]), '');
assert.strictEqual(badges.markup(badges.forAgent(enrique)), '');

console.log('badges.test.cjs ok');
