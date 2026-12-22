import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const bridge = fs.readFileSync(new URL("./native/bridge.js", import.meta.url), "utf8");

function runBridge({ hubT = "", cookie = "" } = {}) {
  const posts = [];
  const store = new Map();
  if (hubT) store.set("hub_t", hubT);
  const ticks = [];
  const sandbox = {
    document: {
      cookie,
      documentElement: { classList: { add() {} }, style: { setProperty() {} } },
      head: { appendChild() {} },
      createElement() { return { textContent: "" }; },
      addEventListener() {},
    },
    sessionStorage: {
      getItem(key) { return store.has(key) ? store.get(key) : null; },
      setItem(key, value) { store.set(key, String(value)); },
      removeItem(key) { store.delete(key); },
    },
    location: { host: "agent.enesmarealty.com", href: "https://agent.enesmarealty.com/" },
    navigator: {},
    HTMLInputElement: { prototype: { click() {} } },
    setInterval(fn) { ticks.push(fn); return ticks.length; },
    decodeURIComponent,
    URL,
  };
  sandbox.window = sandbox;
  sandbox.EnesmaNative = { post(json) { posts.push(JSON.parse(json)); } };
  vm.createContext(sandbox);
  vm.runInContext(bridge, sandbox);
  return {
    posts,
    store,
    setCookie(value) { sandbox.document.cookie = value; },
    tick() { ticks[0](); },
  };
}

test("sign-in page reports no session so native tabs stay hidden", () => {
  const page = runBridge();
  assert.deepEqual(page.posts, []);
});

test("hub_t posts a signed-in session", () => {
  const page = runBridge({ hubT: "hub-token" });
  assert.deepEqual(page.posts, [{ type: "session", token: "hub-token" }]);
});

test("enesma_sso cookie posts a signed-in session on Transaction Center and E-Sign", () => {
  const page = runBridge({ cookie: "enesma_sso=cookie-token" });
  assert.deepEqual(page.posts, [{ type: "session", token: "cookie-token" }]);
});

test("encoded enesma_sso cookie values are decoded", () => {
  const page = runBridge({ cookie: "other=1; enesma_sso=tok%2Fen" });
  assert.deepEqual(page.posts, [{ type: "session", token: "tok/en" }]);
});

test("clearing hub_t and the cookie posts a signed-out session", () => {
  const page = runBridge({ hubT: "hub-token", cookie: "enesma_sso=hub-token" });
  page.store.delete("hub_t");
  page.setCookie("");
  page.tick();
  assert.deepEqual(page.posts, [
    { type: "session", token: "hub-token" },
    { type: "session", token: "" },
  ]);
});

test("hidden tab bar does not reserve a default bottom gap", () => {
  assert.match(bridge, /--enesma-tab,0px/);
  assert.doesNotMatch(bridge, /--enesma-tab,64px/);
});
