const SW_BUILD_ID = '__FMCU_BUILD_ID__';
const CACHE_NAME = 'fmcu-teams-pwa-v8-' + SW_BUILD_ID;
const IMMUTABLE_STATIC_PATHS = new Set([
  '/assets/pdf.min.js',
  '/assets/pdf.worker.min.js',
  '/assets/COVER1.jpg',
  '/assets/WTRMRK.png',
  '/assets/divider-qsc-observation.jpg',
  '/assets/divider-opi-project-observation.jpg',
  '/assets/divider-finding-evidence.jpg',
  '/assets/divider-corrective-action.jpg',
  '/assets/divider-store-assignment.jpg',
]);
const PRECACHE_ASSETS = [
  '/assets/COVER1.jpg',
  '/assets/WTRMRK.png',
  '/assets/divider-qsc-observation.jpg',
  '/assets/divider-opi-project-observation.jpg',
  '/assets/divider-finding-evidence.jpg',
  '/assets/divider-corrective-action.jpg',
  '/assets/divider-store-assignment.jpg',
];

// Install: precache only immutable static media assets (never precache stale HTML)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => {})
  );
});

// Message listener for explicit skip waiting signal
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Activate: purge obsolete caches without hijacking/reloading active client tabs
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
  );
});

// Fetch: Network-First for HTML/navigation; safe cache for static assets
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept service worker script, manifest, external APIs, Firestore/Firebase, GAS, Cloudflare, or maps
  if (
    url.pathname === '/sw.js' ||
    url.pathname === '/site.webmanifest' ||
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('firebase.googleapis.com') ||
    url.hostname.includes('firebaseio.com') ||
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('pages.dev') ||
    url.hostname.includes('googleusercontent.com') ||
    url.hostname.includes('tile.openstreetmap.org') ||
    url.hostname.includes('basemaps.cartocdn.com') ||
    url.hostname.includes('arcgisonline.com') ||
    url.pathname.startsWith('/api') ||
    url.search.includes('action=')
  ) {
    return;
  }

  // 1. Navigation / HTML Document -> NETWORK-FIRST (Always get latest deployment)
  const isNavigate =
    event.request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname === '/index.html' ||
    event.request.headers.get('accept')?.includes('text/html');

  if (isNavigate) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone));
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match('/index.html').then(
            (cached) =>
              cached ||
              new Response(
                '<!doctype html><html><body style="font-family:sans-serif;padding:24px;text-align:center;"><h3>Koneksi Internet Terputus</h3><p>Silakan periksa jaringan Anda lalu muat ulang halaman.</p></body></html>',
                { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
              )
          )
        )
    );
    return;
  }

  // 2. Hashed JS/CSS/Media Assets -> Cache-First only for valid non-HTML 200 responses
  const isCodeOrAsset = /\.(js|mjs|css|woff2?|png|jpe?g|webp|svg|ico)(\?|$)/i.test(url.pathname);
  if (!isCodeOrAsset) return;

  const isSafeToCache = (resp) => {
    if (!resp || resp.status !== 200) return false;
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) return false;
    return true;
  };

  const isImmutableStatic =
    IMMUTABLE_STATIC_PATHS.has(url.pathname) || /^\/assets\/.+-[A-Za-z0-9_-]{6,}\.(js|mjs|css)$/.test(url.pathname);

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        if (!isImmutableStatic) {
          fetch(event.request)
            .then((networkResponse) => {
              if (isSafeToCache(networkResponse)) {
                caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse));
              }
            })
            .catch(() => {});
        }
        return cachedResponse;
      }

      return fetch(event.request)
        .then((networkResponse) => {
          if (isSafeToCache(networkResponse)) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match(event.request).then(
            (cached) => cached || new Response('', { status: 504, statusText: 'Offline' })
          )
        );
    })
  );
});
