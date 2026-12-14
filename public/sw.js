// Service worker for the owner's new-order alerts. Pushes arrive empty; we ask the server what's new.
self.addEventListener('push', e => e.waitUntil((async () => {
  let n = { title: 'Clay Charms', body: 'You have a new request', url: '/#requests', tag: 'clay' };
  try { const r = await fetch('/api/push/latest', { credentials: 'same-origin' }); if (r.ok) n = await r.json(); } catch {}
  await self.registration.showNotification(n.title, { body: n.body, icon: '/icon-512.png', badge: '/icon-512.png', tag: n.tag, renotify: true, data: { url: n.url } });
})()));

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/#requests';
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) { try { await w.navigate(url); return w.focus(); } catch {} }
    return clients.openWindow(url);
  })());
});
