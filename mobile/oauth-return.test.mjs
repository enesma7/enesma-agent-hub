import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const handoff = fs.readFileSync(new URL("../mobile-oauth.js", import.meta.url), "utf8");
const start = fs.readFileSync(new URL("./oauth-start.js", import.meta.url), "utf8");

function runHandoff(search, flag) {
  const store = new Map();
  if (flag) store.set("enesma_oauth_app", "1");
  let replaced = null;
  const sandbox = {
    location: { search, replace(url) { replaced = url; } },
    sessionStorage: {
      getItem(k) { return store.has(k) ? store.get(k) : null; },
      setItem(k, v) { store.set(k, String(v)); },
      removeItem(k) { store.delete(k); },
    },
    URLSearchParams,
    encodeURIComponent,
    window: {},
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(handoff, sandbox);
  return { replaced, handoff: sandbox.__enesmaOAuthHandoff === true, flag: store.get("enesma_oauth_app") };
}

function runStart(raw) {
  let replaced = null;
  const store = new Map();
  const sandbox = {
    location: {
      search: "?u=" + encodeURIComponent(raw),
      replace(url) { replaced = url; },
    },
    sessionStorage: {
      getItem(k) { return store.has(k) ? store.get(k) : null; },
      setItem(k, v) { store.set(k, String(v)); },
      removeItem(k) { store.delete(k); },
    },
    URL,
    URLSearchParams,
    window: {},
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(start, sandbox);
  return { replaced, flag: store.get("enesma_oauth_app") };
}

test("oauth return bounces to the app only after the app started it", () => {
  const armed = runHandoff("?code=abc&state=xyz", true);
  assert.equal(armed.handoff, true);
  assert.equal(armed.replaced, "enesmahub://oauth?state=xyz&code=abc");
  assert.equal(armed.flag, undefined);

  const browser = runHandoff("?code=abc&state=xyz", false);
  assert.equal(browser.handoff, false);
  assert.equal(browser.replaced, null);

  const cancelled = runHandoff("?error=access_denied&state=xyz", true);
  assert.equal(cancelled.replaced, "enesmahub://oauth?state=xyz&error=access_denied");
});

test("oauth start accepts only Google account hosts", () => {
  const google = runStart("https://accounts.google.com/o/oauth2/v2/auth?client_id=x");
  assert.equal(google.replaced, "https://accounts.google.com/o/oauth2/v2/auth?client_id=x");
  assert.equal(google.flag, "1");

  const drive = runStart("https://drive.google.com/file/d/abc");
  assert.equal(drive.replaced, null);
  assert.equal(drive.flag, undefined);
});

test("the native shells embed the same bridge script", () => {
  const canonical = fs.readFileSync(new URL("./native/bridge.js", import.meta.url), "utf8");
  const android = fs.readFileSync(new URL("./android/app/src/main/assets/enesma_bridge.js", import.meta.url), "utf8");
  const ios = fs.readFileSync(new URL("./ios/App/App/enesma_bridge.js", import.meta.url), "utf8");
  assert.equal(android, canonical);
  assert.equal(ios, canonical);
});
