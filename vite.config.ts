import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const SERVICE_WORKER = `// Generated at build time: keeps the game playable without a connection.
const CACHE = 'atelier-__VERSION__';
const FILES = __FILES__;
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
`;

/** Emits sw.js with the list of built files, so the whole game is available offline. */
function serviceWorker(): Plugin {
  return {
    name: 'atelier-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((name) => !name.endsWith('.map') && name !== 'index.html');
      const files = ['./', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', ...built];
      const hash = createHash('sha256');
      for (const name of Object.keys(bundle).sort()) {
        const item = bundle[name];
        hash.update(name);
        hash.update(item.type === 'chunk' ? item.code : item.source);
      }
      const source = SERVICE_WORKER.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [serviceWorker()],
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'preact' },
  },
  build: {
    target: ['es2020', 'safari14'],
    assetsInlineLimit: 0,
  },
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  // A level of a hundred metres simulated from end to end takes seconds, and several times as
  // long on a machine busy with something else: the default of 5 s failed tests at random.
  test: { testTimeout: 120000 },
});
