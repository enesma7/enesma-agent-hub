// Static checks for the Connections tab (the behaviour tests run the real Hub in Chrome: see enesma-app transactions/connections-backend/test/hub-e2e.js).
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = rd('index.html'), profile = rd('profile.js'), conn = rd('connections.js'), gb = rd('connections-grokbot.js'), css = rd('connections.css'), cfg = rd('config.js');
const hubJs = ['app.js', 'calculators.js', 'profile.js', 'roster.js', 'roster-public.js', 'extension/popup.js', 'extension/hub.js'].map(rd).join('\n');

// tab order: Profile, Connections, Password, Login Email
assert(/tabList\.splice\(1, 0, \['connections', 'Connections'\]\)/.test(profile), 'Connections is inserted at index 1');
assert(/\['profile', 'Profile'\], \['password', 'Password'\], \['email', 'Login Email'\]/.test(profile));
// scripts load in order: connections.js before the Grok Bot row before profile.js; css linked
const i = s => html.indexOf(s); assert(i('connections.js') > 0 && i('connections.js') < i('connections-grokbot.js') && i('connections-grokbot.js') < i('profile.js') && i('connections.css') > 0);
assert(/open\(startTab\)/.test(profile) && /open=connections/.test(conn));
// data-driven registry with five visible rows
['email-connector', 'chrome-extension', 'calendar-connector', 'twilio'].forEach(id => assert(conn.includes("id: '" + id + "'"), id));
assert(conn.includes("name: 'Email Connector'") && conn.includes("name: 'Calendar Connector'"));
assert(!conn.includes("name: 'Google (Email & Calendar)'") && !conn.includes("name: 'CRM Mailbox'") && !conn.includes("name: 'Calendar Feed'"));
assert(/order = \['grokbot', 'chrome-extension', 'email-connector', 'calendar-connector', 'twilio'\]/.test(conn));
assert(conn.includes('Google (Gmail)') && conn.includes('Yahoo') && conn.includes('iCloud') && conn.includes('Outlook / Hotmail / MSN'));
assert(conn.includes('Google Calendar') && conn.includes('Apple Calendar (iCloud)') && conn.includes("label: 'Outlook'"));
assert(/label: t\.connected \? 'Edit' : 'Connect'/.test(conn) && /toggle: 'twilio'/.test(conn));
assert(conn.includes("name: 'Chrome Extension'") && conn.includes("Add To Chrome") && conn.includes('ADD_EXTENSION'));
assert(conn.includes('connMailboxSave') && conn.includes('connMailboxTest') && conn.includes('connMailboxDisconnect') && conn.includes('gmailStart'));
assert(conn.includes('connFeedSet') && conn.includes('Copy Link') && conn.includes('Turn On') && conn.includes('Turn Off'));
assert(gb.includes("id: 'grokbot'") && gb.includes("name: 'Grok Bot Connector'"));
assert(/register\(c\)/.test(conn) && /HubConnections = \{[^}]*register/.test(conn));
// no secrets stored in the browser, no inline HTML from data, no eval
[conn, gb].forEach(src => {
  assert(!/localStorage/.test(src), 'no localStorage');
  assert(!/\beval\(|new Function\(|document\.write/.test(src));
  assert(!/(client_secret|refresh_token|AUTH_TOKEN|ehk_GK[A-Za-z0-9]{14}_)/.test(src), 'no secrets in source');
});
assert(/sessionStorage\.setItem\('hub_gconn'/.test(conn) && !/sessionStorage\.setItem\([^)]*key/i.test(gb), 'only a harmless flag is kept in sessionStorage; the API key is memory only');
// phase 2 Grok Bot connector: generate, copy setup fields, revoke / regenerate, optional webhook
assert(/Generate Grok Bot Key/.test(gb) && /Regenerate Key/.test(gb) && /Revoke Key/.test(gb));
assert(/connGrokKeyCreate/.test(gb) && /connGrokKeyRevoke/.test(gb));
assert(/if \(k\.hasKey\) return \{ connected: true/.test(gb), 'an active Grok Bot API key marks the row Connected');
assert(!/label: 'Disconnect'/.test(gb), 'Grok Bot row uses Revoke Key instead of a duplicate Disconnect');
assert(/connWebhookSave/.test(gb) && /connWebhookRemove/.test(gb) && /connWebhookTest/.test(gb));
['API Key', 'Server URL', 'Header Name', 'Header Value', 'Webhook URL', 'Connector Setup', 'Grok Bot Connector'].forEach(label => assert(gb.includes(label), label));
assert(/Authorization/.test(gb) && /Bearer /.test(gb) && /Remote HTTPS/.test(gb) && /ENESMA Hub/.test(gb));
assert(!/unverified\(/.test(gb), 'no unverified helper labels');
assert(!/Copy your key now|Add it to your Grok Bot|What your Grok Bot can do|shown once/.test(gb), 'no helper or disclosure paragraphs');
assert(!/isAdmin/.test(gb), 'every signed-in agent can manage their own Grok Bot key');
// Hub tools in this repo have no independent Connect / Disconnect account controls
assert(!/gmailStart|gmailDisconnect|connTwilioConnect|connMailboxSave|msgSaveConnector/.test(hubJs), 'Hub pages do not link accounts outside Connections');
assert(/Not Connected/.test(conn));
// brand colours
assert(/#EF0207/i.test(css) && /#9A0007/i.test(css) && /#EAD59E/i.test(css) && /#D5BE87/i.test(css) && /#000007/i.test(css));
// the page cannot grow past the screen on a phone
assert(/grid-template-columns:minmax\(0,1fr\)/.test(css) && /max-width:600px/.test(css));
// config: E-Sign API host is allowed by the CSP and the HUB url returns to the Hub
assert(/ESIGN_API_URL/.test(cfg)); const csp = /Content-Security-Policy"[^>]*content="([^"]+)"/.exec(html); if (csp) assert(/script\.google\.com/.test(csp[1]), 'CSP allows Apps Script');
// the e-mail used for the GitHub org is never a business sender
assert(!/enesma7@gmail\.com/.test(conn + gb + css));
// each agent links their own Twilio: no brokerage account, request or broker assignment anywhere in the Hub
assert(!/Request a number|Preferred area code|connTwilioRequest|connTwilioAssign|connTwilioRelease|connAdminList|A2P/i.test(conn + gb), 'no request / assign / A2P flow');
assert(/Account SID/.test(conn) && /Auth Token/.test(conn) && /Phone Number/.test(conn) && /Send Test Text/.test(conn) && /connTwilioConnect/.test(conn) && /connTwilioDisconnect/.test(conn));
assert(html.includes('connections.js?v=11'), 'index.html cache-busts connections.js');
assert(/<script src="connections\.js\?v=11"><\/script>/.test(html), 'connections.js loads with the page');
assert(/<script src="connections-grokbot\.js\?v=5"><\/script>/.test(html), 'Grok Bot connector loads with the page');
assert(!/dataset\.always/.test(gb), 'Grok Bot Connector does not stay expanded inline');
assert(/cn-modal/.test(conn) && /cn-modal/.test(css), 'connector details open in a pop-up modal');
assert(/cn-picks/.test(css) && /cn-pick/.test(conn), 'provider picks live in the unified connector modals');
assert(!/list\.appendChild\(el\('div', \{ class: 'cn-panel' \}/.test(conn), 'connector panels do not expand inline under the row');
assert(/<script src="profile\.js\?v=7"><\/script>/.test(html), 'profile.js loads with the page');
console.log('connections static tests ok');
const google = require('child_process').spawnSync(process.execPath, ['--test', path.join(__dirname, 'google-return.test.cjs')], { stdio: 'inherit' });
if (google.status !== 0) process.exit(google.status || 1);
