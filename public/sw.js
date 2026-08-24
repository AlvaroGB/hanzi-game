/* Root-scope service worker recovery (post-landing split)
 *
 * Purpose: Some clients still have an older SW registered at scope "/"
 * from before the landing/app split. That stale worker can serve an old
 * cached SPA shell for "/" and cause a black screen. Shipping this file
 * at /sw.js lets that old registration update to this "self-destroying"
 * worker, which then unregisters itself, clears its caches, and reloads
 * all controlled windows so "/" and "/app" fetch fresh documents.
 *
 * This SW is not registered by the current app; it is only fetched by
 * existing root-scope registrations during their periodic update check.
 */

self.addEventListener('install', (event) => {
  // Take control immediately so we can clean up without waiting.
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      // Drop all old caches owned by the root-scope worker.
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map((name) => caches.delete(name).catch(() => {})));
    } catch (_) { /* ignore */ }

    try {
      // Unregister this root-scope worker so "/" is no longer controlled.
      await self.registration.unregister();
    } catch (_) { /* ignore */ }

    try {
      // Reload all open windows so they pick up the fresh landing/app documents.
      const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of allClients) {
        // Navigate to the same URL to force a network fetch of the current page.
        client.navigate(client.url).catch(() => {});
      }
    } catch (_) { /* ignore */ }
  })());
});

// Be transparent if any fetch slips through before unregister completes.
self.addEventListener('fetch', (event) => {
  event.respondWith(fetch(event.request));
});

