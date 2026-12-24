// Lets the app open without the server. The page always comes from the server when it answers, so updates still arrive
// straight away; the kept copy is only used when there is no answer within a few seconds.
'use strict';
const KEEP = 'darts-1', WAIT = 4000;
const FILES = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(KEEP).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== KEEP).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const save = (key, r) => caches.open(KEEP).then(c => c.put(key, r));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) { // the lettering never changes: keep the first copy
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') e.waitUntil(save(e.request, r.clone())); return r; })));
    return;
  }
  if (u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname === '/darts.crt') return;
  const key = e.request.mode === 'navigate' || u.pathname === '/index.html' ? '/' : u.pathname;
  const net = fetch(e.request).then(r => { if (r.ok && !r.redirected) e.waitUntil(save(key, r.clone())); return r; });
  e.respondWith(caches.match(key).then(hit => !hit ? net :
    Promise.race([net.then(r => r.status >= 500 ? hit : r), new Promise(res => setTimeout(() => res(hit), WAIT))]).catch(() => hit)));
  e.waitUntil(net.catch(() => {}));
});
