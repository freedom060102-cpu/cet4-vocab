const CACHE_NAME = 'cet4-pwa-v34';
const BG_CACHE_NAME = 'cet4-bg-v1';
const PRECACHE_URLS = [
  './',
  './index.html',
  './words.html',
  './phrases.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './bg/bg-01.jpg',
  './avatar-ox.jpg',
  './avatar-elephant.jpg',
  './avatar-bird.jpg',
  './avatar-dog.jpg',
  './cover-words.jpg',
  './cover-phrases.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        PRECACHE_URLS.map((u) => fetch(new Request(u, { cache: 'reload' })).then((res) => {
          if (res && res.ok) return cache.put(u, res);
        }))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME && k !== BG_CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// HTML navigations: network-first (always fresh UI when online, instant cache fallback when offline).
// Static assets (images/manifest): cache-first with background revalidation.
// Cross-origin (e.g. dict.youdao.com audio): pass straight through to network.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isHtml = req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/');

  if (isHtml) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const networkRes = await fetch(new Request(req, { cache: 'no-cache' }));
          if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
            cache.put(req, networkRes.clone());
          }
          return networkRes;
        } catch {
          const cached = await cache.match(req, { ignoreSearch: true });
          if (cached) return cached;
          return cache.match('./index.html') || new Response('Offline', { status: 503, statusText: 'Offline' });
        }
      })
    );
    return;
  }

  const isWallpaper = /\/bg\/bg-\d+\.jpg$/i.test(url.pathname);
  if (isWallpaper) {
    event.respondWith(
      caches.open(BG_CACHE_NAME).then(async (bgCache) => {
        const cached = await bgCache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        try {
          const networkRes = await fetch(req);
          if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
            bgCache.put(req, networkRes.clone());
          }
          return networkRes;
        } catch {
          const keys = await bgCache.keys();
          if (keys.length > 0) {
            const fallback = await bgCache.match(keys[Math.floor(Math.random() * keys.length)]);
            if (fallback) return fallback;
          }
          const coreCache = await caches.open(CACHE_NAME);
          const defBg = await coreCache.match('./bg/bg-01.jpg');
          if (defBg) return defBg;
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        }
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const fetchPromise = fetch(req).then((networkRes) => {
        if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
          cache.put(req, networkRes.clone());
        }
        return networkRes;
      }).catch(() => null);

      if (cached) {
        event.waitUntil(fetchPromise);
        return cached;
      }
      const net = await fetchPromise;
      if (net) return net;
      return new Response('Offline', { status: 503, statusText: 'Offline' });
    })
  );
});
