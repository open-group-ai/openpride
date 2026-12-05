/* OpenPride service worker: Web Push display and click handling only (no caching, no tracking). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : '' }; }
  const title = typeof data.title === 'string' && data.title ? data.title : 'OpenPride';
  // Only same-origin paths are accepted as click targets.
  const url = typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') ? data.url : '/me/notifications';
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof data.body === 'string' ? data.body : '',
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    tag: typeof data.tag === 'string' ? data.tag : undefined,
    data: { url },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url === target && 'focus' in c) return c.focus();
    }
    for (const c of all) {
      if (new URL(c.url).origin !== self.location.origin || !('navigate' in c)) continue;
      try { const w = await c.navigate(target); if (w) return w.focus(); } catch { /* uncontrolled client: open a window instead */ }
      break;
    }
    return self.clients.openWindow(target);
  })());
});
