// Uloží celou appku do telefonu, aby fungovala bez internetu.
// Při každé změně souborů zvyš číslo verze, telefon si pak stáhne novou.
const VERSION = 'kotouc-4';
const FILES = [
  './', 'index.html', 'app.css', 'app.js', 'logic.js', 'store.js', 'chart.js', 'exercises.js',
  'manifest.webmanifest', 'font-latin.woff2', 'font-latin-ext.woff2',
  'icon-180.png', 'icon-192.png', 'icon-512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('kotouc-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(e.request); } catch (err) {
      if (e.request.mode === 'navigate') return c.match('index.html');
      throw err;
    }
  }));
});
