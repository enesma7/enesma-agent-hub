/* Static files only. Apps Script, Google APIs, and other origins are not touched,
   including when this page runs inside the Agent Hub mobile app. */
var CACHE = "enesma-hub-v23";
importScripts("precache-list.js?v=27");

var SHELL = [
  "/profile.css?v=5",
  "/connections.css?v=6",
  "/admin.css?v=7",
  "/roster-public.js?v=6",
  "/roster.js?v=6",
  "/photo-compress.js?v=1",
  "/connections.js?v=11",
  "/connections-grokbot.js?v=5",
  "/preferred-partners.js?v=2",
  "/inhouse-escrow.js?v=3",
  "/inhouse-lender.js?v=2",
  "/admin.js?v=9",
  "/profile.js?v=7",
  "/badges.js?v=3",
  "/releases.js?v=1",
  "/release-notes.js?v=3",
  "/release-notes.css?v=3"
];

self.addEventListener("install", function (event) {
  var list = SHELL.concat(self.ENESMA_PRECACHE || []);
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return Promise.all(list.map(function (url) {
      return cache.add(url).catch(function () {});
    }));
  }));
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) {
      return caches.delete(key);
    }));
  }).then(function () { return self.clients.claim(); }));
});

function bare(url) {
  return new Request(url.origin + url.pathname, { method: "GET" });
}

function store(key, res) {
  if (!res || res.status !== 200 || res.type !== "basic") return res;
  var copy = res.clone();
  caches.open(CACHE).then(function (cache) { cache.put(key, copy); });
  return res;
}

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/sw.js" || url.pathname === "/precache-list.js") return;
  if (/(?:^|[?&])(code|state|token|feed)=/.test(url.search)) return;
  if (req.destination === "video" || req.destination === "audio" || /\.mp4$/i.test(url.pathname)) return;

  var documentLike = req.mode === "navigate" || req.destination === "document" || req.destination === "script" || req.destination === "style" || /\.(?:js|css|html)$/i.test(url.pathname);
  if (documentLike) {
    var key = bare(url);
    event.respondWith(fetch(req).then(function (res) {
      return store(key, res);
    }).catch(function () {
      return caches.match(key).then(function (hit) { return hit || caches.match("/index.html"); });
    }));
    return;
  }

  var imageLike = req.destination === "image" || req.destination === "font" || /\.(?:webp|avif|jpe?g|png|svg|gif|woff2?)$/i.test(url.pathname);
  if (!imageLike) return;
  event.respondWith(caches.match(req).then(function (hit) {
    var fresh = fetch(req).then(function (res) { return store(req, res); }).catch(function () { return hit; });
    return hit || fresh;
  }));
});
