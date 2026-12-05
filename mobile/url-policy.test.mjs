import assert from "node:assert/strict";
import test from "node:test";
import { classify, preferHttps } from "./url-policy.mjs";

test("hub, transaction center, and e-sign stay in the app", () => {
  assert.equal(classify("https://agent.enesmarealty.com/#/"), "inapp");
  assert.equal(classify("https://agent.enesmarealty.com/#/calculators"), "inapp");
  assert.equal(classify("https://app.enesmarealty.com/transactions/"), "inapp");
  assert.equal(classify("https://app.enesmarealty.com/esign/"), "inapp");
  assert.equal(classify("https://app.enesmarealty.com/officehubs/"), "inapp");
  assert.equal(classify("https://script.google.com/macros/s/abc/exec"), "inapp");
  assert.equal(classify("https://localhost/"), "inapp");
});

test("google sign-in leaves the embedded webview", () => {
  assert.equal(classify("https://accounts.google.com/o/oauth2/v2/auth?client_id=x"), "oauth");
  assert.equal(classify("https://accounts.youtube.com/accounts/SetSID"), "oauth");
  assert.equal(classify("https://oauth2.googleapis.com/token"), "oauth");
});

test("drive, docs, tutorials, and the shop open outside the webview", () => {
  assert.equal(classify("https://drive.google.com/file/d/abc/view"), "external");
  assert.equal(classify("https://docs.google.com/document/d/abc/edit"), "external");
  assert.equal(classify("https://www.youtube.com/watch?v=abc"), "external");
  assert.equal(classify("https://youtu.be/abc"), "external");
  assert.equal(classify("https://shop.enesmarealty.com/"), "external");
  assert.equal(classify("mailto:agent@example.com"), "system");
  assert.equal(classify("tel:+15555550100"), "system");
});

test("app scheme and non-navigation urls", () => {
  assert.equal(classify("enesmahub://oauth?code=1&state=2"), "scheme");
  assert.equal(classify("about:blank"), "ignore");
  assert.equal(classify("blob:https://agent.enesmarealty.com/uuid"), "ignore");
  assert.equal(classify(""), "ignore");
});

test("cleartext enesma hosts are upgraded", () => {
  assert.equal(preferHttps("http://agent.enesmarealty.com/#/"), "https://agent.enesmarealty.com/#/");
  assert.equal(preferHttps("https://drive.google.com/"), "https://drive.google.com/");
});
