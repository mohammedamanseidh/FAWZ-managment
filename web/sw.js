// keeps the last copy of the FAWZ page, so it opens without internet
const C = 'fawz-1';
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.add('/')).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), font = u.host === 'fonts.gstatic.com' || u.host === 'fonts.googleapis.com';
  if (e.request.method !== 'GET' || !font && !(u.origin === location.origin && u.pathname === '/')) return;
  const net = () => fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(font ? e.request : '/', k)) } return r });
  e.respondWith(font ? caches.match(e.request).then(r => r || net()) : net().catch(() => caches.match('/')));
});
