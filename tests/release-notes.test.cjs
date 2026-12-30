const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = rd('index.html'), app = rd('app.js'), css = rd('release-notes.css'), data = rd('releases.js'), notes = rd('release-notes.js'), docs = rd('RELEASE_NOTES.md'), sw = rd('sw.js'), precache = rd('precache-list.js');

assert(html.includes('releases.js?v=3') && html.includes('release-notes.js?v=5') && html.indexOf('releases.js') < html.indexOf('release-notes.js') && html.indexOf('release-notes.js') < html.indexOf('app.js'));
assert(html.includes('release-notes.css?v=5'));
assert(app.includes('id="releaseNotes">Release Notes</button>'));
assert(app.includes('HubReleaseNotes.open({ fromMenu: true })'));
assert(app.includes('HubReleaseNotes.maybeShow'));
assert(app.includes('HubReleaseNotes.onSignedOut'));
assert(sw.includes('enesma-hub-v25') && sw.includes('precache-list.js?v=29'));
assert(sw.includes('/releases.js?v=3') && sw.includes('/release-notes.js?v=5') && sw.includes('/release-notes.css?v=5'));
assert(precache.includes('/release-notes.js?v=5') && precache.includes('2026-52-agent-hub.jpg?v=3') && precache.includes('2026-52-listing-alerts.jpg?v=3'));
assert(docs.includes('popup: false') && docs.includes('new tool or a major improvement') && docs.includes('text-only release'));
assert(!/Tesla|DRE#|02452262|01926362/i.test(data + notes + css));
assert(!notes.includes('rn-nav') && !notes.includes('rnPast') && !notes.includes('rn-go'));
assert(notes.includes('release.heading'));
assert(css.includes('background: #000007') && css.includes('width: min(430px, 100%)'));
assert(fs.existsSync(path.join(root, 'assets/releases/2026-52-agent-hub.jpg')));
assert(fs.existsSync(path.join(root, 'assets/releases/2026-52-listing-alerts.jpg')));

const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.runInNewContext(data, sandbox);
const Releases = sandbox.HUB_RELEASES;
assert.strictEqual(Releases[0].version, '2026.52');
assert.strictEqual(Releases[0].heading, 'December 2026 Update');
assert.strictEqual(Releases[0].date, 'December 30, 2026');
assert.strictEqual(Releases[0].popup, true);
assert.strictEqual(Releases[0].features.map(f => f.title).join('|'), 'New Agent Hub|Buyer Listing Alerts|Invoices');
const imaged = Releases[0].features.filter(f => f.image).map(f => f.id);
assert.strictEqual(imaged.join(','), 'agent-hub,listing-alerts');
assert.strictEqual(Releases[0].features[0].body, 'Agent Hub has a fresh look. You can now search for tools, forms and agents right from Home.');
assert.strictEqual(Releases[0].features[1].body, 'You can now send buyers new homes that match their search automatically. Set one up in CRM, and see which homes they save.');
assert.strictEqual(Releases[0].features[2].body, 'Create a prefilled invoice from any transaction checklist and save it to the file.');
assert.strictEqual(Releases[0].minor.join('|'), [
  'Pick a preferred escrow company or lender and their details fill in for you.',
  'Office Documents are now in Transaction Center.',
  'Connections in My Profile are simpler to manage.',
  'The Add Client form in CRM is easier to fill out.'
].join('|'));
assert(!Releases[0].features.some(f => f.action));
Releases[0].features.forEach(f => {
  assert(f.title && f.body);
  assert(!/Tesla|DRE|2026\.52/i.test(f.title + f.body));
});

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
