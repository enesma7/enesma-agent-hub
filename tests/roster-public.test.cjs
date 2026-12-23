const assert = require('assert');
const fs = require('fs');
const path = require('path');
const roster = require('../roster-public.js');

const rows = [
  {
    id: 'U1',
    name: 'Enrique Esparza',
    email: 'enrique@enesmabroker.com',
    phone: '(909) 212-2994',
    title: 'Broker / Owner',
    languages: 'English, Spanish',
    dre: '01926362',
    website: 'https://enriqueesparza.com',
    active: true,
    address: '8311 Haven Ave',
    mailingAddress: 'PO Box 1',
    ssn: '123-45-6789',
    tin: '12-3456789',
    splitPct: 90,
    capAmount: 12000,
    photoUrl: 'https://drive.google.com/thumbnail?id=abc&sz=w1000'
  },
  {
    id: 'U2',
    firstName: 'Test',
    lastName: 'Agent',
    email: 'testagent@example.com',
    role: 'agent',
    active: 'TRUE',
    photo: 'javascript:alert(1)'
  },
  {
    id: 'U3',
    name: 'Former Agent',
    email: 'former@example.com',
    status: 'Offboarded',
    role: 'agent'
  },
  {
    id: 'U4',
    name: 'Coordinator Only',
    email: 'tc@example.com',
    role: 'tc',
    active: true
  }
];

const agents = roster.normalizeRoster(rows);
assert.strictEqual(agents.length, 2);
assert.strictEqual(agents[0].name, 'Enrique Esparza');
assert.deepStrictEqual(agents[0].languages, ['English', 'Spanish']);
assert.strictEqual(agents[0].photoUrl, 'https://drive.google.com/thumbnail?id=abc&sz=w1000');
assert.strictEqual(agents[0].badges, undefined);
assert.strictEqual(agents[0].photoSource, '');
assert.strictEqual(agents[1].slug, 'test-agent');
assert.strictEqual(agents[1].title, 'Agent');
assert.strictEqual(agents[1].photoUrl, '');
agents.forEach(function (agent) {
  assert.strictEqual(roster.hasPrivateKey(agent), false);
  assert.strictEqual(agent.address, undefined);
  assert.strictEqual(agent.ssn, undefined);
  assert.strictEqual(agent.tin, undefined);
  assert.strictEqual(agent.splitPct, undefined);
});

assert.strictEqual(roster.safePhoto('https://evil.example/photo.jpg'), '');
assert.strictEqual(roster.safePhoto('http://drive.google.com/thumbnail?id=abc'), '');
assert.strictEqual(roster.safePhoto('https://www.enesmarealty.com/assets/agents/enrique.jpg'), 'https://www.enesmarealty.com/assets/agents/enrique.jpg');
assert.strictEqual(roster.safePhoto('https://agent.enesmarealty.com/assets/agents/enrique.jpg'), 'https://agent.enesmarealty.com/assets/agents/enrique.jpg');
assert.strictEqual(roster.safePhoto('https://WWW.ENESMAREALTY.COM/assets/agents/enrique.jpg'), 'https://WWW.ENESMAREALTY.COM/assets/agents/enrique.jpg');
assert.strictEqual(roster.safePhoto('http://www.enesmarealty.com/assets/agents/enrique.jpg'), '');
assert.strictEqual(roster.safePhoto('https://enesmarealty.com/assets/agents/enrique.jpg'), '');
assert.strictEqual(roster.safePhoto('https://app.enesmarealty.com/assets/agents/enrique.jpg'), '');
assert.strictEqual(roster.safePhoto('https://evil.enesmarealty.com/assets/agents/enrique.jpg'), '');
assert.strictEqual(roster.safePhoto('https://www.enesmarealty.com.evil.com/assets/agents/enrique.jpg'), '');
assert.strictEqual(roster.safePhoto('https://notwww.enesmarealty.com/photo.jpg'), '');
assert.strictEqual(roster.localHeadshot('assets/agents/enrique.jpg'), 'assets/agents/enrique.jpg');
assert.strictEqual(roster.localHeadshot('assets/agents/test-agent.jpg'), 'assets/agents/test-agent.jpg');
assert.strictEqual(roster.localHeadshot('javascript:alert(1)'), '');
assert.strictEqual(roster.localHeadshot('assets/logo-white.png'), '');
assert.strictEqual(roster.localHeadshot('assets/agents/../logo.png'), '');

const stamped = roster.normalizeRoster([{
  id: 'U6',
  name: 'Lilia Amador',
  email: 'realtorlilia1@gmail.com',
  active: true,
  photoUrl: 'https://www.enesmarealty.com/assets/agents/lilia-amador.png',
  photoSource: 'static',
  badges: ['founder-realtor', 'Founder-Realtor', 'not a slug', '../x'],
  updatedAt: '2026-12-08T21:15:36.734Z',
  bio: 'From the feed',
  title: 'Agent',
  dre: '02022136'
}]);
assert.strictEqual(stamped.length, 1);
assert.strictEqual(stamped[0].bio, 'From the feed');
const paragraphs = roster.normalizeRoster([{
  id: 'U7',
  name: 'Paragraph Agent',
  email: 'paragraph@example.com',
  role: 'agent',
  active: true,
  bio: 'First paragraph.\n\nSecond paragraph.\nStill second.'
}]);
assert.strictEqual(paragraphs.length, 1);
assert.strictEqual(paragraphs[0].bio, 'First paragraph.\n\nSecond paragraph.\nStill second.');

const appJs = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const bioAt = appJs.indexOf('function rosterBio(agent)');
const cardAt = appJs.indexOf('function rosterCard(agent)', bioAt);
const rosterBio = new Function('h', appJs.slice(bioAt, cardAt) + '\nreturn rosterBio;')(function (s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
});
assert.strictEqual(rosterBio({ bio: 'One.\n\nTwo.' }), '<p>One.</p><p>Two.</p>');
assert.strictEqual(rosterBio({ bio: 'Line\nbreak' }), '<p>Line<br>break</p>');
assert.strictEqual(rosterBio({ bio: '<script>' }), '<p>&lt;script&gt;</p>');
assert.strictEqual(rosterBio({ bioHtml: '<p>Kept</p>', bio: 'Ignored' }), '<p>Kept</p>');
assert.strictEqual(stamped[0].title, 'Agent');
assert.strictEqual(stamped[0].dre, '02022136');
assert.strictEqual(stamped[0].photoSource, 'static');
assert.deepStrictEqual(stamped[0].badges, ['founder-realtor']);
assert.strictEqual(stamped[0].updatedAt, '2026-12-08T21:15:36.734Z');
assert.strictEqual(stamped[0].photoUrl, 'https://www.enesmarealty.com/assets/agents/lilia-amador.png?v=' + encodeURIComponent('2026-12-08T21:15:36.734Z'));
assert.deepStrictEqual(roster.publicAgent({ name: 'Empty Badges', active: true, badges: [] }).badges, []);
assert.strictEqual(roster.publicAgent({ name: 'Bad Source', active: true, photoSource: 'https://evil.example/a' }).photoSource, '');

const gs = fs.readFileSync(path.join(__dirname, '../apps-script/RosterPublic.gs'), 'utf8');
['publicAgents', 'saveAgentPhoto', 'EB_Agents', 'ROSTER_PRIVATE', 'photoUrl', 'photoFileId', 'ANYONE_WITH_LINK'].forEach(function (part) {
  assert.ok(gs.indexOf(part) >= 0, part);
});
['address', 'ssn', 'tin', 'split', 'password'].forEach(function (part) {
  assert.ok(roster.PRIVATE.test(part), part);
  assert.ok(gs.indexOf(part) >= 0, 'script mentions ' + part);
});
assert.ok(appJs.indexOf('accept="image/png"') >= 0);
assert.ok(appJs.indexOf('image/jpeg,image/png,image/webp') < 0);
assert.ok(gs.indexOf("mime !== 'image/png'") >= 0);
assert.ok(gs.indexOf('Please upload a PNG image.') >= 0);
assert.ok(gs.indexOf('rosterIsPng_') >= 0);
assert.ok(gs.indexOf('Use a JPG, PNG, or WebP photo.') < 0);

const vm = require('vm');
const rosterJs = fs.readFileSync(path.join(__dirname, '../roster.js'), 'utf8');

function pngFile(name, type, bytes) {
  return new File([bytes], name, { type: type });
}

function loadRoster(api) {
  const sandbox = {
    window: {},
    FileReader: class {
      readAsArrayBuffer(blob) {
        blob.arrayBuffer().then((buf) => {
          this.result = buf;
          if (this.onload) this.onload();
        }, () => { if (this.onerror) this.onerror(); });
      }
      readAsDataURL(blob) {
        blob.arrayBuffer().then((buf) => {
          this.result = 'data:image/png;base64,' + Buffer.from(buf).toString('base64');
          if (this.onload) this.onload();
        }, () => { if (this.onerror) this.onerror(); });
      }
    },
    Promise: Promise,
    Error: Error
  };
  sandbox.window = sandbox;
  sandbox.HubRosterPublic = {
    localHeadshot: function () { return ''; },
    normalizeRoster: function (rows) { return rows || []; },
    publicAgent: function (row) { return row; }
  };
  sandbox.HubAuth = { api: api };
  vm.runInNewContext(rosterJs, sandbox, { filename: 'roster.js' });
  return sandbox.HubRoster;
}

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00]);
const JPEG_BYTES = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46]);

(async function () {
  const calls = [];
  const HubRoster = loadRoster(function (action, body) {
    calls.push({ action: action, body: body });
    return Promise.resolve({ agent: { id: 'U1', name: 'Enrique Esparza', slug: 'enrique-esparza', active: true } });
  });

  await assert.rejects(() => HubRoster.savePhoto('U1', pngFile('headshot.jpg', 'image/jpeg', JPEG_BYTES)), /Please upload a PNG image\./);
  await assert.rejects(() => HubRoster.savePhoto('U1', pngFile('headshot.png', 'image/jpeg', PNG_BYTES)), /Please upload a PNG image\./);
  await assert.rejects(() => HubRoster.savePhoto('U1', pngFile('headshot.jpg', 'image/png', PNG_BYTES)), /Please upload a PNG image\./);
  await assert.rejects(() => HubRoster.savePhoto('U1', pngFile('headshot.png', 'image/png', JPEG_BYTES)), /Please upload a PNG image\./);
  assert.strictEqual(calls.length, 0);

  await HubRoster.savePhoto('U1', pngFile('headshot.png', 'image/png', PNG_BYTES));
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].action, 'saveAgentPhoto');
  assert.strictEqual(calls[0].body.mime, 'image/png');
  assert.strictEqual(calls[0].body.name, 'headshot.png');

  console.log('roster-public tests passed');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
