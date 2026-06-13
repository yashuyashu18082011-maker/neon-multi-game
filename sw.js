// Cyber Arena Service Worker v1.0
// Caches the app shell for fast loads and basic offline support

const CACHE_NAME = 'cyber-arena-v2';
const SHELL_URLS = [
  '/',
  '/index.html',
  '/pages/profile.html',
  '/pages/chess.html',
  '/pages/ludo.html',
  '/pages/carrom.html',
  '/css/style.css',
  '/js/shared.js',
  '/js/profile.js',
  '/js/chess.js',
  '/js/ludo.js',
  '/js/carrom.js',
  'https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;800&family=Space+Grotesk:wght@500;700&display=swap'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // Cache shell (ignore errors for CDN resources)
      return Promise.allSettled(SHELL_URLS.map(url => cache.add(url)));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Don't intercept Firebase, Google Analytics, or API calls
  if (url.hostname.includes('firebase') ||
      url.hostname.includes('google') ||
      url.hostname.includes('googleapis') ||
      url.pathname.startsWith('/api/')) {
    return;
  }

  // Cache-first for same-origin static assets
  // Cache-first for same-origin static assets
  if (url.origin === self.location.origin) {
    // For localhost development, use network-first to avoid caching stale scripts/HTML
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
      event.respondWith(
        fetch(event.request).catch(() => caches.match(event.request))
      );
      return;
    }

    event.respondWith(
      caches.match(event.request).then(cached => {
        if (cached) return cached;
        return fetch(event.request).then(res => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          }
          return res;
        });
      })
    );
  }
});
