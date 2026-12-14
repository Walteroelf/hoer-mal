'use strict';
/* Offline: zuerst aus dem Netz, ohne Netz aus dem Zwischenspeicher */
const CACHE = 'hoer-mal-v5';
const FILES = ['./', 'index.html', 'lehrer.html', 'schueler.html', 'lehrkraft.html', 'lernen.html', 'design.css', 'style.css',
  'js/common.js', 'js/net.js', 'js/lehrkraft.js', 'js/lernen.js',
  'lib/peerjs.min.js', 'lib/qrcode.js', 'lib/jsQR.js',
  'schriften/andika-400.woff2', 'schriften/andika-700.woff2', 'icons/icon-180.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hoer-mal-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
