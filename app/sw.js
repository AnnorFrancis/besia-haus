/* Bēsia Haus app · offline support (demonstration build).
   Pages, scripts and styles: network first, so a new release is never mixed
   with old code; the saved copy is used only when there is no signal.
   Fonts and pictures: saved copy first, because they do not change. */
var VERSION = 'haus-app-v1';
var SHELL = ['./', './index.html', './app.css', './app.js', './icon.svg', '../assets/css/haus.css', '../assets/js/haus-data.js', '../assets/js/qrcode.js',
  '../assets/fonts/montserrat-latin.woff2', '../assets/fonts/montserrat-latin-ext.woff2', '../assets/fonts/montserrat-macron.woff2', '../assets/img/editorial-white-terracotta-sm.webp'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (keys) { return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var req = e.request; if (req.method !== 'GET') return;
  var url = new URL(req.url); if (url.origin !== self.location.origin) return;
  var still = /\.(woff2|webp|png|svg|jpg)$/.test(url.pathname);
  if (still) { e.respondWith(caches.match(req).then(function (hit) { return hit || fetch(req).then(function (res) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); return res; }); })); return; }
  e.respondWith(fetch(req).then(function (res) { if (res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); } return res; }).catch(function () { return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || caches.match('./index.html'); }); }));
});
