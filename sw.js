/* ClearLine service worker — stale-while-revalidate for same-origin assets:
   instant loads and offline use after the first visit, while updates are
   fetched in the background and applied on the next load. Only the app
   shell is cached; user text is never stored. */
var CACHE = "clearline-v2";
var ASSETS = ["./", "index.html", "fonts.css", "styles.css", "engine.js",
  "app.js", "vendor/lucide.min.js"];

self.addEventListener("install", function (ev) {
  ev.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); })
    .then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (ev) {
  ev.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (ev) {
  if (ev.request.method !== "GET" || new URL(ev.request.url).origin !== location.origin) return;
  ev.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(ev.request, { ignoreSearch: true }).then(function (hit) {
      var network = fetch(ev.request).then(function (res) {
        if (res && res.ok) cache.put(new URL(ev.request.url).pathname, res.clone());
        return res;
      }).catch(function () { return hit; });
      return hit || network;
    });
  }));
});
