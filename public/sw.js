// Ladybird Group of Schools Desktop PWA Service Worker
// Caches ONLY non-sensitive application shell & static assets (HTML, JS, CSS, icons, dictionary).
// NEVER caches Supabase REST, Auth, or Storage API responses containing student marks, fees, or PII.

const CACHE_VERSION = 'ladybird-shell-v2.5.0';
const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/logo.jpg',
];

function isSensitiveOrApiRequest(url) {
  const host = url.hostname.toLowerCase();
  const path = url.pathname.toLowerCase();
  if (host.includes('supabase.co') || host.includes('supabase.in')) return true;
  if (
    path.startsWith('/rest/') ||
    path.startsWith('/auth/') ||
    path.startsWith('/storage/') ||
    path.startsWith('/realtime/') ||
    path.startsWith('/functions/')
  ) {
    return true;
  }
  return false;
}

function isStaticAppAsset(url) {
  const path = url.pathname.toLowerCase();
  return (
    path.startsWith('/assets/') ||
    path.startsWith('/vendor/') ||
    path.startsWith('/data/') ||
    path.endsWith('.js') ||
    path.endsWith('.mjs') ||
    path.endsWith('.css') ||
    path.endsWith('.png') ||
    path.endsWith('.jpg') ||
    path.endsWith('.svg') ||
    path.endsWith('.woff2') ||
    path.endsWith('.json')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('ladybird-shell-') && k !== CACHE_VERSION)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isSensitiveOrApiRequest(url)) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() =>
          caches.match('/index.html').then((cached) => cached || caches.match('/')),
        ),
    );
    return;
  }

  if (isStaticAppAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      }),
    );
  }
});
