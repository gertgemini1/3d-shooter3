// Iron Reckoning offline worker: serves cached game files when the network is gone.
const CACHE = 'ir-offline-v1';
const RUNTIME = 'ir-runtime-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Server functions and auth always go to the network (multiplayer/account need it).
  if (url.origin === self.location.origin && /^\/(_serverFn|auth|api|_zite|__zite)/.test(url.pathname)) return;

  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    if (req.headers.get('x-ir-bypass')) return;
    e.respondWith((async () => {
      const c = await caches.open(CACHE); const mode = await c.match('/__ir-source').then(r => (r ? r.text() : 'local'));
      if (mode === 'web') { try { const res = await fetch(req); if (res.ok) return res; } catch { /* offline: fall back to the saved copy */ } }
      return (await caches.match(req, { ignoreSearch: true })) || fetch(req);
    })());
    return;
  }
  // Everything else (page, code, fonts, menu art): network first, cached copy when offline.
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(RUNTIME).then(c => c.put(req, copy)); }
      return res;
    }).catch(async () => {
      const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (hit) return hit;
      if (req.mode === 'navigate') return (await caches.match('/')) || Response.error();
      return Response.error();
    })
  );
});
