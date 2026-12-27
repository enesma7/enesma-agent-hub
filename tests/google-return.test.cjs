// Google OAuth return: connections.js must exchange ?code&state once the Connections
// pane exists. profile.js creates that pane only after profileGet, which is often
// slower than 400ms. A single lookup at 400ms drops the code on the floor.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'connections.js'), 'utf8');
const RealDate = Date;

function makeClock() {
  let now = 0;
  let seq = 1;
  const jobs = [];
  function schedule(fn, ms, every) {
    const id = seq++;
    const wait = ms > 0 ? ms : 0;
    jobs.push({ id, fn, at: now + wait, every: every ? wait : 0, cleared: false });
    return id;
  }
  function clear(id) {
    for (let i = 0; i < jobs.length; i++) if (jobs[i].id === id) jobs[i].cleared = true;
  }
  function advance(ms) {
    const end = now + ms;
    let steps = 0;
    while (steps++ < 100000) {
      let next = null;
      for (let i = 0; i < jobs.length; i++) {
        const job = jobs[i];
        if (job.cleared || job.at > end) continue;
        if (!next || job.at < next.at || (job.at === next.at && job.id < next.id)) next = job;
      }
      if (!next) break;
      now = next.at;
      if (next.every) next.at = now + next.every;
      else next.cleared = true;
      next.fn();
    }
    if (steps >= 100000) throw new Error('timer loop did not settle');
    now = end;
  }
  function HubDate(a, b, c, d, e, f, g) {
    if (!(this instanceof HubDate)) return RealDate();
    switch (arguments.length) {
      case 0: return new RealDate(now);
      case 1: return new RealDate(a);
      case 2: return new RealDate(a, b);
      case 3: return new RealDate(a, b, c);
      case 4: return new RealDate(a, b, c, d);
      case 5: return new RealDate(a, b, c, d, e);
      case 6: return new RealDate(a, b, c, d, e, f);
      default: return new RealDate(a, b, c, d, e, f, g);
    }
  }
  HubDate.now = function () { return now; };
  HubDate.parse = RealDate.parse;
  HubDate.UTC = RealDate.UTC;
  HubDate.prototype = RealDate.prototype;
  return { advance, setTimeout: (fn, ms) => schedule(fn, ms, false), setInterval: (fn, ms) => schedule(fn, ms, true), clearTimeout: clear, clearInterval: clear, Date: HubDate };
}

function makeNode(tag) {
  const node = {
    tag: tag,
    children: [],
    attrs: {},
    dataset: {},
    style: {},
    className: '',
    textContent: '',
    value: '',
    disabled: false,
    appendChild(child) { if (child) this.children.push(child); return child; },
    setAttribute(name, value) { this.attrs[name] = String(value); },
    addEventListener() {},
    remove() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    focus() {},
    select() {},
    classList: { toggle() {}, add() {}, remove() {} }
  };
  let html = '';
  Object.defineProperty(node, 'innerHTML', {
    get() { return html; },
    set(value) { html = String(value); node.children.length = 0; }
  });
  return node;
}

function jsonResponse(body) {
  return { ok: true, json() { return Promise.resolve(body); } };
}

async function flush() {
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
}

function boot(search, opts) {
  const options = opts || {};
  const clock = makeClock();
  const calls = [];
  const opens = [];
  const uis = [];
  const loose = [];
  let cn = null;
  let connectBody = Object.prototype.hasOwnProperty.call(options, 'connect') ? options.connect : { connected: true, calendar: true, email: 'enrique@enesmabroker.com' };
  let failConnect = options.failConnect || null;
  let statusRelease = null;
  const statusPayload = options.status || { connected: true, calendar: false, calendarNeedsReconnect: true, email: 'enrique@enesmabroker.com' };
  const pfBody = makeNode('div');
  pfBody.className = 'pf-body';
  const body = makeNode('body');

  function makeUi(name) {
    const ui = {
      name: name,
      msgs: [],
      refreshCount: 0,
      ok(text) { this.msgs.push(['ok', text]); },
      err(text) { this.msgs.push(['err', text]); },
      refresh() { this.refreshCount++; }
    };
    uis.push(ui);
    return ui;
  }

  const document = {
    body: body,
    createElement: (tag) => makeNode(tag),
    createElementNS: (ns, tag) => makeNode(tag),
    createTextNode: (text) => { const n = makeNode('#text'); n.textContent = String(text); return n; },
    querySelector(sel) {
      if (sel === '.user-chip[data-pf]') return options.chip === false ? null : { dataset: { pf: '1' } };
      if (sel === '.cn') return cn;
      if (sel === '.pf-body') return options.profileBody === false ? null : pfBody;
      return null;
    },
    addEventListener() {}
  };

  const sandbox = {
    URLSearchParams: URLSearchParams,
    Promise: Promise,
    console: console,
    Date: clock.Date,
    setTimeout: clock.setTimeout,
    setInterval: clock.setInterval,
    clearTimeout: clock.clearTimeout,
    clearInterval: clock.clearInterval,
    location: { search: search, pathname: '/', hash: '', href: 'https://agent.enesmarealty.com/' + search },
    history: { replaceState() { sandbox.location.search = ''; } },
    document: document,
    __enesmaOAuthHandoff: !!options.handoff,
    HUB: { ESIGN_API_URL: 'https://script.google.com/macros/s/test/exec', HUB_URL: 'https://agent.enesmarealty.com/' },
    HubAuth: {
      S: { token: options.token === undefined ? 'hub-token' : options.token },
      api(action) {
        calls.push({ action: action, via: 'hub' });
        if (action === 'connList') return Promise.resolve({ isAdmin: false, mailbox: {}, calendarFeed: {}, twilio: {}, grok: {} });
        return Promise.resolve({});
      }
    },
    HubProfile: {
      open(tab) {
        opens.push(tab);
        const delay = options.paneDelay == null ? 1000 : options.paneDelay;
        if (!(delay >= 0)) return;
        clock.setTimeout(() => {
          if (options.realPane) {
            cn = sandbox.HubConnections.pane();
          } else {
            cn = { __ui: makeUi('live') };
          }
          if (options.onPane) options.onPane(env);
        }, delay);
      }
    },
    fetch(url, init) {
      const payload = JSON.parse(init.body);
      calls.push(payload);
      if (payload.action === 'loginWithToken') return Promise.resolve(jsonResponse({ ok: true, data: { token: 'es-token' } }));
      if (payload.action === 'gmailStatus') {
        return new Promise((resolve) => {
          statusRelease = () => resolve(jsonResponse({ ok: true, data: statusPayload }));
          if (options.releaseStatus) statusRelease();
        });
      }
      if (payload.action === 'gmailConnect') {
        if (failConnect) return Promise.resolve(jsonResponse({ ok: false, error: failConnect }));
        return Promise.resolve(jsonResponse({ ok: true, data: connectBody }));
      }
      return Promise.resolve(jsonResponse({ ok: true, data: {} }));
    }
  };
  sandbox.window = sandbox;

  const env = {
    clock: clock,
    calls: calls,
    opens: opens,
    uis: uis,
    loose: loose,
    pfBody: pfBody,
    body: body,
    sandbox: sandbox,
    makeUi: makeUi,
    get cn() { return cn; },
    set cn(value) { cn = value; },
    actions(name) { return calls.filter((c) => c.action === name); },
    async flush() {
      await flush();
      loose.length = 0;
      pfBody.children.forEach((node) => { if (node.className && String(node.className).indexOf('pf-msg') >= 0) loose.push(node); });
      body.children.forEach((node) => { if (node.className && String(node.className).indexOf('pf-msg') >= 0) loose.push(node); });
    },
    releaseStatus() { if (statusRelease) statusRelease(); }
  };

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: 'connections.js' });
  return env;
}

test('exchanges the Google code when the Connections pane appears after 400ms', async () => {
  const env = boot('?code=auth-code&state=auth-state', { paneDelay: 500 });
  // Open is at 250ms. The old handler looked once at 650ms and returned. The pane is not mounted until 750ms.
  env.clock.advance(700);
  await env.flush();
  assert.equal(env.actions('gmailConnect').length, 0);
  assert.equal(env.opens.length, 1);
  assert.equal(env.opens[0], 'connections');

  env.clock.advance(400);
  await env.flush();
  const sent = env.actions('gmailConnect');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].code, 'auth-code');
  assert.equal(sent[0].state, 'auth-state');
  assert.deepEqual(env.uis[0].msgs.map((m) => m[1]), [
    'Finishing your Google connection…',
    'Google connected: email and calendar.'
  ]);
  assert.equal(env.uis[0].refreshCount, 1);

  env.clock.advance(30000);
  await env.flush();
  assert.equal(env.actions('gmailConnect').length, 1, 'the code is exchanged once');
  assert.equal(env.opens.length, 1, 'opening the profile again would restart profileGet');
});

test('still exchanges when the pane is ready in under 400ms', async () => {
  const env = boot('?code=fast-code&state=fast-state', { paneDelay: 0 });
  env.clock.advance(800);
  await env.flush();
  assert.equal(env.actions('gmailConnect').length, 1);
  assert.equal(env.actions('gmailConnect')[0].code, 'fast-code');
  assert.equal(env.uis[0].msgs[1][1], 'Google connected: email and calendar.');
});

test('keeps the calendar-not-allowed and error messages', async () => {
  const denied = boot('?code=c&state=s', { paneDelay: 800, connect: { connected: true, calendar: false, email: 'enrique@enesmabroker.com' } });
  denied.clock.advance(2000);
  await denied.flush();
  assert.equal(denied.uis[0].msgs[1][1], 'Google email connected. Calendar was not allowed; choose Reconnect and tick Calendar to add it.');

  const failed = boot('?code=c&state=s', { paneDelay: 800, failConnect: 'That Google code expired.' });
  failed.clock.advance(2000);
  await failed.flush();
  assert.deepEqual(failed.uis[0].msgs, [
    ['ok', 'Finishing your Google connection…'],
    ['err', 'That Google code expired.']
  ]);
});

test('shows the cancellation message and does not exchange a code', async () => {
  const env = boot('?error=access_denied&state=auth-state', { paneDelay: 900 });
  env.clock.advance(2000);
  await env.flush();
  assert.equal(env.actions('gmailConnect').length, 0);
  assert.deepEqual(env.uis[0].msgs, [['err', 'Google sign-in was cancelled. Choose Connect Google to try again.']]);
});

test('paints the result on the visible Connections pane after a redraw', async () => {
  const env = boot('?code=auth-code&state=auth-state', { paneDelay: 500 });
  env.clock.advance(1100);
  const first = env.cn.__ui;
  const second = env.makeUi('redrawn');
  env.cn = { __ui: second };
  await env.flush();
  assert.equal(env.actions('gmailConnect').length, 1);
  assert.ok(first.msgs.some((m) => m[1] === 'Finishing your Google connection…'));
  assert.equal(first.msgs.some((m) => m[1] === 'Google connected: email and calendar.'), false);
  assert.deepEqual(second.msgs.map((m) => m[1]), ['Google connected: email and calendar.']);
  assert.equal(second.refreshCount, 1);
});

test('waits out a redraw that removes the pane before the exchange finishes', async () => {
  const env = boot('?code=auth-code&state=auth-state', { paneDelay: 500 });
  env.clock.advance(1100);
  env.cn = null;
  await env.flush();
  const second = env.makeUi('later');
  env.cn = { __ui: second };
  env.clock.advance(250);
  await env.flush();
  assert.equal(env.actions('gmailConnect').length, 1);
  assert.deepEqual(second.msgs.map((m) => m[1]), ['Google connected: email and calendar.']);
});

test('shows an error when the Connections pane never appears', async () => {
  const env = boot('?code=auth-code&state=auth-state', { paneDelay: -1 });
  env.clock.advance(120000);
  await env.flush();
  assert.equal(env.actions('gmailConnect').length, 0);
  assert.equal(env.loose.length, 0);
  env.clock.advance(1000);
  await env.flush();
  assert.equal(env.actions('gmailConnect').length, 0);
  assert.ok(env.loose.length >= 1);
  assert.match(env.loose[0].textContent, /Connections did not open/);
  assert.match(env.loose[0].className, /bad/);
});

test('the mobile app handoff does not exchange the code in the page', async () => {
  const env = boot('?code=auth-code&state=auth-state', { handoff: true, paneDelay: 0 });
  env.clock.advance(5000);
  await env.flush();
  assert.equal(env.opens.length, 0);
  assert.equal(env.actions('gmailConnect').length, 0);
});

test('a slow gmailStatus from before the exchange cannot clear Calendar', async () => {
  const env = boot('?code=auth-code&state=auth-state', { paneDelay: 500, realPane: true });
  env.clock.advance(1100);
  await env.flush();
  assert.equal(env.actions('gmailConnect').length, 1);
  assert.equal(env.sandbox.HubConnections.state.g.calendar, true);
  const msg = env.cn.children[0];
  assert.equal(msg.textContent, 'Google connected: email and calendar.');

  env.releaseStatus();
  await env.flush();
  assert.equal(env.sandbox.HubConnections.state.g.calendar, true);
  assert.equal(env.cn.children[0].textContent, 'Google connected: email and calendar.');
  const email = env.cn.children[1].children.find((row) => row.attrs && row.attrs['data-id'] === 'email-connector');
  const calendar = env.cn.children[1].children.find((row) => row.attrs && row.attrs['data-id'] === 'calendar-connector');
  assert.ok(email, 'Email Connector row is drawn');
  assert.ok(calendar, 'Calendar Connector row is drawn');
  const blob = JSON.stringify(email) + JSON.stringify(calendar);
  assert.match(blob, /Connected/);
  assert.doesNotMatch(blob, /Needs Reconnecting/);
});
