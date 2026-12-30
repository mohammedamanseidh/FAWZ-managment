// Keeps the last copy of the FAWZ app page (/app), so it opens without internet. Inside the Android
// app this file is loaded as /sw.js?a=1, and there / is always the app and never the website.
const C = 'fawz-2', A = new URL(self.location).searchParams.has('a');
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.add('/app')).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.delete('fawz-1').then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), font = u.host === 'fonts.gstatic.com' || u.host === 'fonts.googleapis.com';
  if (e.request.method !== 'GET' || !font && !(u.origin === location.origin && ['/', '/app'].includes(u.pathname))) return;
  const net = () => fetch(A && !font ? '/app' : e.request).then(r => { if (r.ok && (font || r.headers.get('X-Fawz'))) { const k = r.clone(); caches.open(C).then(c => c.put(font ? e.request : '/app', k)) } return r });
  e.respondWith(font ? caches.match(e.request).then(r => r || net()) : net().catch(() => caches.match('/app')));
});
// a sale by the staff, while FAWZ is closed or behind something else
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json() } catch { return }
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.some(c => c.visibilityState === 'visible') ? null : self.registration.showNotification(d.title, { body: d.body, tag: d.tag, icon: '/icon.png' })));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => { const c = l.find(c => /^\/(app)?$/.test(new URL(c.url).pathname)); return c ? c.focus().then(c => c.navigate('/app#bell')) : self.clients.openWindow('/app#bell') }));
});
