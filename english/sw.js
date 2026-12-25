// 把 App 存在手機裡，沒有網路也能開；有新版時背景更新，下次打開生效
const V = 'wordcards-1c8f7241c7', FILES = ["./", "index.html", "app.js", "srs.js", "words.js", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('wordcards-') && k !== V && k !== 'wordcards-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return e.respondWith(caches.open('wordcards-fonts').then(async c => await c.match(e.request) || fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; })));
  if (u.origin === location.origin) e.respondWith(caches.open(V).then(async c => await c.match(e.request, { ignoreSearch: true }) || fetch(e.request)));
});
