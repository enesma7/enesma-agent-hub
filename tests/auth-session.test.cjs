'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'auth.js'), 'utf8');

function createHarness(opts) {
  opts = opts || {};
  const jar = Object.assign({}, opts.cookies || {});
  const lstore = Object.assign({}, opts.localStorage || {});
  const sstore = Object.assign({}, opts.sessionStorage || {});
  const writes = [];
  function makeStorage(obj) {
    return {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(obj, k) ? obj[k] : null),
      setItem: (k, v) => { obj[k] = String(v); },
      removeItem: (k) => { delete obj[k]; },
      get length() { return Object.keys(obj).length; },
      key: (i) => Object.keys(obj)[i] || null
    };
  }
  const document = {};
  Object.defineProperty(document, 'cookie', {
    get: () => Object.keys(jar).map((k) => k + '=' + jar[k]).join('; '),
    set: (raw) => {
      writes.push(String(raw));
      const first = String(raw).split(';')[0];
      const eq = first.indexOf('=');
      const name = first.slice(0, eq).trim();
      const val = first.slice(eq + 1);
      const maxAge = /(?:^|;)\s*Max-Age=(\d+)/i.exec(String(raw));
      if (maxAge && maxAge[1] === '0') delete jar[name];
      else jar[name] = val;
    }
  });
  const sandbox = {
    window: null,
    document,
    location: { hostname: 'agent.enesmarealty.com', protocol: 'https:' },
    localStorage: makeStorage(lstore),
    sessionStorage: makeStorage(sstore),
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, data: {} }) }),
    encodeURIComponent,
    decodeURIComponent
  };
  sandbox.window = sandbox;
  vm.runInNewContext(src, sandbox, { filename: 'auth.js' });
  return { auth: sandbox.HubAuth, jar, lstore, sstore, writes };
}

// 1. finishLogin stores 30-day session cookie + localStorage + 90-day device cookie + localStorage
{
  const h = createHarness();
  h.auth.finishLogin({ token: 'sess_tok_1', deviceToken: 'dev_tok_1', user: { id: 'U1' } });
  assert.strictEqual(h.sstore.hub_t, 'sess_tok_1');
  assert.strictEqual(h.lstore.enesma_sso, 'sess_tok_1');
  assert.strictEqual(h.jar.enesma_sso, 'sess_tok_1');
  assert.strictEqual(h.lstore.enesma_dt, 'dev_tok_1');
  assert.strictEqual(h.jar.enesma_dt, 'dev_tok_1');
  assert.ok(h.writes.some((w) => w.includes('enesma_sso=') && w.includes('Max-Age=2592000')), '30-day session cookie');
  assert.ok(h.writes.some((w) => w.includes('enesma_dt=') && w.includes('Max-Age=7776000')), '90-day device cookie');
}

// 2. bootSession recovers both session and device tokens from localStorage when ITP drops cookies & app restarts
{
  const h = createHarness({ localStorage: { enesma_sso: 'sess_saved', enesma_dt: 'dev_saved' } });
  const tok = h.auth.bootSession();
  assert.strictEqual(tok, 'sess_saved');
  assert.strictEqual(h.jar.enesma_sso, 'sess_saved');
  assert.strictEqual(h.jar.enesma_dt, 'dev_saved');
  assert.strictEqual(h.sstore.hub_t, 'sess_saved');
}

// 3. signOut clears session everywhere but preserves trusted device token
{
  const h = createHarness({ localStorage: { enesma_sso: 'sess_saved', enesma_dt: 'dev_saved' } });
  h.auth.bootSession();
  h.auth.signOut();
  assert.strictEqual(h.sstore.hub_t, undefined);
  assert.strictEqual(h.lstore.enesma_sso, undefined);
  assert.strictEqual(h.jar.enesma_sso, undefined);
  assert.strictEqual(h.lstore.enesma_dt, 'dev_saved');
  assert.strictEqual(h.jar.enesma_dt, 'dev_saved');
}

console.log('auth-session.test.cjs OK');
