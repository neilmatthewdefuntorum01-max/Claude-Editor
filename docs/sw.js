// Network muna para laging bago; cache kapag offline. Sariling files lang ng app.
const CACHE = 'ai-office-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || /^\/(api|ear)\/|\/signin(\.html)?$/.test(new URL(e.request.url).pathname)) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((k) => k.put(e.request, c))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
