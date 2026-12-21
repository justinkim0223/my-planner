/* V1 offline compatibility. Do not intercept other planner editions. */
const root = new URL(self.registration.scope);
const home = new URL('index.html', root);
const cacheName = 'my-planner:legacy-home:' + root.href + ':1';
const assets = new Set([
  'manifest.json', 'icon-192.png', 'icon-512.png',
  'apple-touch-icon.png', 'favicon-32.png'
].map(name => new URL(name, root).href));

function isHome(url) {
  return url.origin === root.origin &&
    (url.pathname === root.pathname || url.pathname === home.pathname);
}

function usableHome(response) {
  return response.ok && response.status === 200 &&
    isHome(new URL(response.url)) &&
    /^text\/html(?:\s*;|$)/i.test(response.headers.get('Content-Type') || '');
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const response = await fetch(home.href, {cache: 'reload'});
    if (!usableHome(response)) throw new Error('Planner home was not available');
    await cache.put(home.href, response);
    await Promise.allSettled([...assets].map(url => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  // The original worker used a shared name; leave existing caches untouched.
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && isHome(url)) {
    event.respondWith((async () => {
      let response;
      try {
        response = await fetch(request);
      } catch (error) {
        const cache = await caches.open(cacheName);
        const hit = await cache.match(home.href);
        if (hit) return hit;
        throw error;
      }
      if (usableHome(response)) {
        try {
          const cache = await caches.open(cacheName);
          await cache.put(home.href, response.clone());
        } catch { /* Cache write failures must not interrupt an online visit. */ }
      }
      return response;
    })());
  } else if (request.mode !== 'navigate' && assets.has(url.href)) {
    event.respondWith((async () => {
      let cache;
      try {
        cache = await caches.open(cacheName);
        const cached = await cache.match(request);
        if (cached) return cached;
      } catch { /* An online asset can still load without the cache. */ }
      const response = await fetch(request);
      if (cache && response.status === 200 && response.url === url.href) {
        try { await cache.put(request, response.clone()); } catch {}
      }
      return response;
    })());
  }
});
