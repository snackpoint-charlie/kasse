// Eigener Service Worker ohne externe Skripte (kein Abruf von Google-CDNs).
// App-Dateien werden vorab gecacht und im Hintergrund aktualisiert (stale-while-revalidate).
const CACHE = 'kasse-v3';
const SHELL = [
  './', 'index.html', 'bills-viewer.html', 'impressum.html', 'datenschutz.html',
  'css/base.css', 'css/kasse.css', 'css/bills.css', 'css/legal.css',
  'js/common.js', 'js/kasse.js', 'js/bills.js',
  'manifest.json', 'favicon.ico', 'icon-152.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // Google-API nie cachen
  e.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; });
    if (hit) { net.catch(() => {}); return hit; }
    return net;
  }));
});
