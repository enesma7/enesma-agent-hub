const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const app = rd('app.js'), css = rd('app.css'), html = rd('index.html'), cfg = rd('config.js');

assert(/--gold: linear-gradient\(135deg, #EAD59E 0%, #D5BE87 100%\)/.test(css));
assert(/--red: linear-gradient\(135deg, #EF0207 0%, #9A0007 100%\)/.test(css));
assert(/--black: #000007/.test(css) && /--white: #FBFBFB/.test(css));
assert(app.includes('Our Technology') && app.includes('Brokerage Hub') && app.includes('Needs Attention'));
['Transaction Center', 'E Sign', 'E Books', 'CRM', 'Open House Dashboard'].forEach(name => assert(app.includes("title: '" + name + "'"), name));
['Branding & Media', 'Office Listings', 'Office Hubs', 'Training Library', 'Calculators', 'Agents', 'Refer an Agent', 'Preferred Partners', 'Shop'].forEach(name => assert(app.includes("title: '" + name + "'"), name));
assert(app.includes("href: '#/branding-media'") || app.includes('#/branding-media'));
assert(app.includes('function pageBrandingMedia'));
assert(app.includes('id="myConnections"') && app.includes('>Connections</button>'));
assert(app.includes('class="tab-bar"') && app.includes('Transactions') && app.includes('E Sign'));
assert(!/Add to iPhone|Add to Android|add-iphone|add-android/.test(app), 'install pills removed from Home');
assert(!/ADD_IOS|ADD_ANDROID/.test(cfg), 'iOS and Android install URLs removed from config');
assert(/ADD_EXTENSION/.test(cfg));
assert(html.includes('app.js?v=65') && html.includes('app.css?v=48'));
console.log('platform v2 static tests ok');
