// The app moved to vamshavali.netlify.app: this replaces the old offline helper, clears its
// saved files and removes itself, so phones always load the moving page fresh.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) await caches.delete(k);
      await self.registration.unregister();
    })(),
  ),
);
