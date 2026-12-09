// Offline support: serve app files from cache (fast, works with no signal),
// and refresh them from the network in the background.
// Bump VERSION on every deploy (keep in sync with APP_VERSION in app.js).
const VERSION = 16;
const CACHE = 'bench-book-v' + VERSION;
const ASSETS = [
  './', './index.html', './styles.css', './app.js', './manifest.webmanifest',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './fonts/barlow-condensed-600.woff2', './fonts/barlow-condensed-700.woff2',
];

// cache: 'reload' skips the browser's HTTP cache (GitHub Pages sets max-age=600),
// so a new version never gets installed with stale files.
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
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
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const key = req.mode === 'navigate' ? './index.html' : req.url.split('?')[0];
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(key, { ignoreSearch: true });
      // 'no-cache' = always revalidate with the server instead of trusting the HTTP cache.
      const network = fetch(key === './index.html' ? './index.html' : req.url, { cache: 'no-cache' })
        .then(res => { if (res && res.ok) cache.put(key, res.clone()); return res; })
        .catch(() => cached);
      return cached || network;
    })
  );
});
