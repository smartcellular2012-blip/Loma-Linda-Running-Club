/* Loma Linda Running Club — offline-first service worker (works at any sub-path) */
const CACHE = 'llrc-cache-v28';

// Everything is resolved relative to the folder that contains sw.js, so the
// same file works at https://host/ and at https://host/loma-linda-running-club/.
const BASE = new URL('./', self.location.href).href;
const abs = (p) => new URL(p, BASE).href;

const AV = 'v=8';
const HAIRS = {
  female: ['long-wavy', 'bob-bangs', 'low-ponytail'],
  male: ['side-pompadour', 'crew-cut', 'wavy-casual'],
};
// 3 characters x 3 hairstyles per gender = 18 avatars, each with 2 masks.
const AVATAR_FILES = ['female', 'male'].flatMap((g) =>
  [1, 2, 3].flatMap((v) => HAIRS[g].map((h) => `${g}-${v}-${h}`))
);
const AVATAR_ASSETS = AVATAR_FILES.flatMap((n) => [
  `avatars/${n}.png?${AV}`,
  `avatars/masks/${n}-top.png?${AV}`,
  `avatars/masks/${n}-pants.png?${AV}`,
]);

const ICON_V = 'v=28';
const CORE = [
  '',
  'index.html',
  `manifest.json?${ICON_V}`,
  `icons/icon-192.png?${ICON_V}`,
  `icons/icon-512.png?${ICON_V}`,
  `icons/apple-touch-icon.png?${ICON_V}`,
  `icons/favicon-32.png?${ICON_V}`,
  `icons/logo-mark.png?${ICON_V}`,
  'icons/logo-full.png',
  // v28 — personal finish card: logos, bundled fonts, sunrise banner
  'icons/logo-full-white.png',
  'icons/logo-full-white-orange.png',
  'icons/logo-full-green.png',
  'finish-sunrise.jpg',
  'fonts/inter.woff2',
  'fonts/playfair-regular.woff2',
  'fonts/playfair-italic.woff2',
  ...AVATAR_ASSETS,
].map(abs);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.all(CORE.map((u) => cache.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // let Supabase / OCR CDN requests pass through
  if (url.pathname.endsWith('/sw.js')) return;

  // Navigations: network first, fall back to cached app shell (offline).
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(abs('index.html'), copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(abs('index.html')).then((hit) => hit || caches.match(abs(''))).then((hit) => hit || Response.error()))
    );
    return;
  }

  // Assets: cache first, then network (and remember what we fetched).
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => Response.error());
    })
  );
});
