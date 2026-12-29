import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const mobile = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(mobile, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("installed home-screen name is Agent Hub on iOS, Android, and the web app", () => {
  const config = JSON.parse(read("mobile/capacitor.config.json"));
  assert.equal(config.appName, "Agent Hub");
  assert.equal(config.appId, "com.enesmarealty.agenthub");

  const plist = read("mobile/ios/App/App/Info.plist");
  assert.match(plist, /<key>CFBundleDisplayName<\/key>\s*<string>Agent Hub<\/string>/);
  assert.doesNotMatch(plist, /ENESMA Agent Hub/);

  const strings = read("mobile/android/app/src/main/res/values/strings.xml");
  assert.match(strings, /<string name="app_name">Agent Hub<\/string>/);
  assert.match(strings, /<string name="title_activity_main">Agent Hub<\/string>/);
  assert.doesNotMatch(strings, /ENESMA Agent Hub/);

  const manifest = read("mobile/android/app/src/main/AndroidManifest.xml");
  assert.match(manifest, /android:label="@string\/app_name"/);
  assert.match(manifest, /android:label="@string\/title_activity_main"/);

  const html = read("index.html");
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="Agent Hub">/);
  assert.match(read("app.js"), /replaceMeta\('apple-mobile-web-app-title', 'Agent Hub'\)/);
});

test("store listing name stays ENESMA Agent Hub", () => {
  assert.match(read("mobile/store/LISTING.md"), /^Name: ENESMA Agent Hub\s*$/m);
  assert.match(read("extension/manifest.json"), /"name": "ENESMA AGENT HUB"/);
});
