const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = rd('index.html'), app = rd('app.js'), css = rd('release-notes.css'), data = rd('releases.js'), notes = rd('release-notes.js'), docs = rd('RELEASE_NOTES.md'), sw = rd('sw.js'), precache = rd('precache-list.js');

assert(html.includes('releases.js?v=1') && html.includes('release-notes.js?v=3') && html.indexOf('releases.js') < html.indexOf('release-notes.js') && html.indexOf('release-notes.js') < html.indexOf('app.js'));
assert(html.includes('release-notes.css?v=3'));
assert(app.includes('id="releaseNotes">Release Notes</button>'));
assert(app.includes('HubReleaseNotes.open({ fromMenu: true })'));
assert(app.includes('HubReleaseNotes.maybeShow'));
assert(app.includes('HubReleaseNotes.onSignedOut'));
assert(sw.includes('enesma-hub-v23') && sw.includes('precache-list.js?v=27'));
assert(sw.includes('/releases.js?v=1') && sw.includes('/release-notes.js?v=3') && sw.includes('/release-notes.css?v=3'));
assert(precache.includes('/app.js?v=82') && precache.includes('/release-notes.js?v=3') && precache.includes('2026-52-agent-hub.jpg') && precache.includes('2026-52-listing-alerts.jpg'));
assert(docs.includes('popup: false') && docs.includes('new tool or a major improvement') && docs.includes('text-only release'));
assert(!/Tesla|DRE#|02452262|01926362/i.test(data + notes + css));
assert(app.includes('id="releaseNotes">Release Notes</button>'));
assert(css.includes('rn-text-only') && css.includes('@media (max-width: 880px)'));
assert(fs.existsSync(path.join(root, 'assets/releases/2026-52-agent-hub.jpg')));
assert(fs.existsSync(path.join(root, 'assets/releases/2026-52-listing-alerts.jpg')));

const sandbox = { window: {}, console };
sandbox.window = sandbox;
sandbox.HUB_RELEASES = undefined;
vm.runInNewContext(data, sandbox);
const Releases = sandbox.HUB_RELEASES;
assert.strictEqual(Releases[0].version, '2026.52');
assert.strictEqual(Releases[0].date, 'December 30, 2026');
assert.strictEqual(Releases[0].popup, true);
const imaged = Releases[0].features.filter(f => f.image).map(f => f.id);
assert.strictEqual(imaged.join(','), 'agent-hub,listing-alerts');
Releases[0].features.forEach(f => {
  assert(f.title && f.body);
  assert(!/Tesla|DRE/i.test(f.title + f.body));
  const sentences = f.body.split(/(?<=\.)\s+/).filter(Boolean);
  assert(sentences.length >= 1 && sentences.length <= 2, f.id + ' sentence count');
  sentences.forEach(s => assert(/^[A-Z]/.test(s), s));
});
Releases[0].minor.forEach(line => assert(/^[A-Z]/.test(line) && /\.$/.test(line), line));
assert(!Releases[0].features.some(f => /Broker Hub|Onboarding|In-House|Cap/i.test(f.title + f.body)));
assert(!Releases[0].minor.some(line => /messaging fix/i.test(line)));

const store = {
  data: {},
  getItem(k) { return this.data[k] || null; },
  setItem(k, v) { this.data[k] = String(v); }
};
const apiBox = { window: { HUB_RELEASES: Releases, localStorage: store, location: { search: '', hash: '#/' } }, module: { exports: {} }, console };
apiBox.globalThis = apiBox;
vm.runInNewContext(notes, apiBox);
const api = apiBox.module.exports;

assert.strictEqual(api.isHome('#/'), true);
assert.strictEqual(api.isHome('#/branding-media'), false);
assert.strictEqual(api.isDeepLink('?open=connections', '#/'), true);
assert.strictEqual(api.isDeepLink('', '#/listings'), true);
assert.strictEqual(api.isDeepLink('', '#/'), false);
assert.strictEqual(api.latestPopup(Releases).version, '2026.52');
assert.strictEqual(api.latestPopup([{ version: '2026.53', popup: false }, { version: '2026.52', popup: true }]).version, '2026.52');
assert.strictEqual(api.releaseHasImages(Releases[0]), true);
assert.strictEqual(api.releaseHasImages({ features: [{ title: 'A', body: 'B.' }] }), false);

const base = { signedIn: true, userKey: 'agent-1', hash: '#/', search: '', releases: Releases, storage: store };
assert.strictEqual(api.shouldAutoShow(base), true);
assert.strictEqual(api.shouldAutoShow(Object.assign({}, base, { signedIn: false })), false);
assert.strictEqual(api.shouldAutoShow(Object.assign({}, base, { hash: '#/branding-media' })), false);
assert.strictEqual(api.shouldAutoShow(Object.assign({}, base, { search: '?open=connections' })), false);
assert.strictEqual(api.shouldAutoShow(Object.assign({}, base, { deepLinkHold: true })), false);
assert.strictEqual(api.shouldAutoShow(Object.assign({}, base, { profileOpen: true })), false);
assert.strictEqual(api.shouldAutoShow(Object.assign({}, base, { introOpen: true })), false);
api.writeSeen('agent-1', '2026.52', store);
assert.strictEqual(api.readSeen('agent-1', store), '2026.52');
assert.strictEqual(api.shouldAutoShow(base), false);
assert.strictEqual(api.shouldAutoShow(Object.assign({}, base, { userKey: 'agent-2' })), true);
assert.strictEqual(api.shouldAutoShow(Object.assign({}, base, { releases: [{ version: '2026.53', popup: false }, Releases[0]] })), false);

console.log('release notes tests ok');
