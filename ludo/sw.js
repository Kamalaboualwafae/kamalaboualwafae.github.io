/* لُودو — offline shell. Bump V when anything in the list changes. */
var V = 'ludo-v1';
var ASSETS = [
  './',
  'index.html',
  'app.css',
  'app.js',
  'engine.js',
  'manifest.webmanifest',
  'assets/mark.png',
  'assets/favicon.png',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png',
  'assets/fonts/abd-elrady-pro-400.woff2',
  'assets/fonts/abd-elrady-pro-700.woff2'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(V).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (r) {
        var cp = r.clone();
        caches.open(V).then(function (c) { c.put(req, cp); });
        return r;
      }).catch(function () {
        return caches.match('index.html').then(function (r) { return r || caches.match('./'); });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (r) {
        var cp = r.clone();
        caches.open(V).then(function (c) { c.put(req, cp); });
        return r;
      });
    })
  );
});
