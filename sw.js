// Generated at build time: keeps the game playable without a connection.
const CACHE = 'atelier-c64f032acaf7';
const FILES = ["./","manifest.webmanifest","icons/icon.svg","icons/icon-192.png","icons/icon-512.png","icons/apple-touch-icon.png","assets/index-Zb3hKq8a.js","assets/web-BcozNcoj.js","assets/web-CL94E1tV.js","assets/web-CdSM_QJX.js","assets/web-D0Cz3iAZ.js","assets/index-BxCVHvR_.css","assets/nunito-latin-CjueodBP.woff2"];
const MARKER = 'id="app"';

async function isGame(response) {
  if (!response.ok || response.redirected || response.type !== 'basic') return false;
  const type = response.headers.get('content-type') || '';
  if (!type.includes('text/html')) return true;
  // A sign-in or error page served in place of the game must never be cached as the game.
  return (await response.clone().text()).includes(MARKER);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        FILES.map(async (file) => {
          try {
            const response = await fetch(file, { cache: 'no-cache' });
            if (await isGame(response)) await cache.put(file, response);
          } catch {
            // Offline during install: the file will be cached the next time it is fetched.
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('atelier-') && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (request.mode === 'navigate') {
        try {
          const fresh = await fetch(request);
          if (await isGame(fresh)) await cache.put('./', fresh.clone());
          return fresh;
        } catch {
          return (await cache.match('./')) || Response.error();
        }
      }
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      const response = await fetch(request);
      if (await isGame(response)) await cache.put(request, response.clone());
      return response;
    })(),
  );
});
