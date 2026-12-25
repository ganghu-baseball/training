// 把 App 存在手機裡，沒有網路也能開。
// 有新版時先在背景抓好，核對每個檔案都是同一版（指紋對得上）才收下；等 App 全部關掉，下次打開才換上，
// 不會出現新舊檔案混在一起的情況。這個檔由 製作資料/build_phone.py 產生，不要手改。
const V = 'wordcards-4996f27709', FILES = {
 "index.html": "0fbed71b67e8738daf55c4604f8a376e0c49341e0513609227007177fa87855a",
 "app.js": "32616a018d167f443c7ea372de62b176707d885149fa6ee786dbb69513cc0317",
 "srs.js": "9debb50d19efbf78c5c413afc8da183b401687cc8cd672543cae527c369975bc",
 "words.js": "50edd1e5d566ad2f7812e637486571acaca8c747ce1025fc02d09c60c47607ba",
 "manifest.webmanifest": "62b2736c6e36f4d56162f183119398eb2cbc638506d73d07d17a1ddd55620e8e",
 "icon-180.png": "c539222cbf1ea9b039fedc1390b5cbf0aeb1795107966a5134c804daebf5f2ab",
 "icon-192.png": "af857b1ca456f11e6f043b15e700c15de3de56290ab3627b6fdef447ab562dc1",
 "icon-512.png": "33f1154cb3f9dc09cfe0112b3ae816714780a497284ea6c57ccea555e34f21f3",
 "./": "0fbed71b67e8738daf55c4604f8a376e0c49341e0513609227007177fa87855a"
};
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function grab(c, f, want) {
  const r = await fetch(new Request(f, { cache: 'reload' }));
  if (!r.ok) throw new Error('抓不到 ' + f);
  if (hex(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer())) !== want) throw new Error('版本不一致 ' + f);
  await c.put(f, r);
}
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.all(Object.entries(FILES).map(([f, want]) => grab(c, f, want))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('wordcards-') && k !== V && k !== 'wordcards-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return e.respondWith(caches.open('wordcards-fonts').then(async c => await c.match(e.request) || fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; })));
  if (u.origin === location.origin) e.respondWith(caches.open(V).then(async c => await c.match(e.request, { ignoreSearch: true }) || fetch(e.request)));
});
