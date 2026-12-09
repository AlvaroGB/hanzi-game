/* Duōmiàn service worker (root scope "/").
 *
 * Purpose: make the app installable and give a basic offline fallback,
 * WITHOUT ever being able to affect learner progress.
 *
 * - Only same-origin GET requests are handled. Everything else (POST/PUT,
 *   Firebase, googleapis, gstatic, accounts.google.com, analytics, Sentry)
 *   is never intercepted: no respondWith, the browser handles it natively.
 * - /api/* and Firebase auth helper paths (/__/*) are never intercepted.
 * - Navigations (HTML): network-first. A successful response is copied into
 *   the cache; only when the network fails do we serve the last cached copy
 *   of that page (or the cached /app/ shell).
 * - Hashed build assets (/assets/*) and /icons/*: stale-while-revalidate.
 * - The worker never touches localStorage, IndexedDB, or the app's own
 *   caches (e.g. duomian-tts-v1). It only manages caches it names itself
 *   plus the caches left behind by the previous Workbox worker.
 */
// v2: app closed (landing CTAs → #waitlist) — drops v1 page caches so no cached /app shell survives offline.
const VERSION = 'v2';
const PREFIX = 'duomian-sw-';
const PAGES = `${PREFIX}pages-${VERSION}`;
const STATIC = `${PREFIX}static-${VERSION}`;
const OWN = new Set([PAGES, STATIC]);
// Caches created by the old vite-plugin-pwa/Workbox worker (scope /app/).
const LEGACY = (name) =>
  name.startsWith('workbox-') ||
  ['google-fonts-css', 'google-fonts-webfonts', 'audio-cache', 'tales-art'].includes(name);

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const stale = names.filter((n) => (n.startsWith(PREFIX) && !OWN.has(n)) || LEGACY(n));
    await Promise.all(stale.map((n) => caches.delete(n)));
    await self.clients.claim();
    // No client.navigate() reload here on purpose: the SW cannot tell Today
    // from a mid-drill sitting (drills live in React state at /app/). The page
    // decides instead: src/utils/swReloadGuard.js reloads on controllerchange
    // only when idle on Today/landing, and defers mid-sitting until the app
    // is back on Today. Otherwise tabs pick up the new shell on next navigation.
  })());
});

const isBypassed = (url) =>
  url.pathname.startsWith('/api/') || url.pathname.startsWith('/__/');

async function networkFirstPage(event) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(event.request);
    if (res && res.ok && res.type === 'basic') {
      event.waitUntil(cache.put(event.request, res.clone()).catch(() => {}));
    }
    return res;
  } catch (err) {
    const url = new URL(event.request.url);
    const fallback = url.pathname.startsWith('/app') ? '/app/' : '/';
    const cached = (await cache.match(event.request, { ignoreSearch: true }))
      || (await cache.match(fallback))
      || (await cache.match('/app/'));
    if (cached) return cached;
    throw err;
  }
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(STATIC);
  const cached = await cache.match(event.request);
  const network = fetch(event.request).then((res) => {
    if (res && res.ok && res.type === 'basic') {
      cache.put(event.request, res.clone()).catch(() => {});
    }
    return res;
  });
  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }
  return network;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (isBypassed(url)) return;

  if (req.mode === 'navigate') {
    event.respondWith(networkFirstPage(event));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(staleWhileRevalidate(event));
  }
  // Everything else (audio, tales, JSON, manifest, sw.js…): not intercepted.
});
