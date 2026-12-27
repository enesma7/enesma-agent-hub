const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const app = rd('app.js'), html = rd('index.html'), admin = rd('admin.js'), css = rd('admin.css');

assert(html.includes('admin.js?v=2') && html.indexOf('admin.js') < html.indexOf('app.js'), 'admin.js loads before app.js');
assert(app.includes('function isBrokerAdmin()') && app.includes('id="adminBtn"'));
assert(app.includes("if ((p === '/admin' || p.indexOf('/admin/') === 0) && S.user && !isBrokerAdmin())"));
assert(app.includes("location.hash = '#/'"));
assert(admin.includes("ob('obList')") && admin.includes("ob('obStart'") && admin.includes("ob('obOffboard'") && admin.includes("ob('obGet'"));
assert(admin.includes("esCall('agentRecords')") && admin.includes("Auth.api('ebLoad')") && admin.includes("Auth.api('dashboard'"));
assert(admin.includes("text: 'Onboarding'") && admin.includes("text: 'Offboarding'") && admin.includes("text: 'User Records'") && admin.includes("text: 'Brokerage E-Books'"));
assert(admin.includes('Active Agents') && admin.includes('Active Transactions') && admin.includes('Pending Reviews'));
assert(!/Loading referral counts|None yet yet/.test(admin));
assert(/--gold|--red|#EAD59E|#EF0207|#000007|#FBFBFB/.test(css) || /var\(--gold\)/.test(css));
assert(css.includes('linear-gradient') || css.includes('var(--gold)'));
console.log('admin static tests ok');
