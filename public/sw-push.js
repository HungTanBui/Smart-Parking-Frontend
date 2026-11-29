/* global self, clients */

const DEFAULT_TITLE = 'SPACEIN Smart Parking';

const getSafeRelativeUrl = (url) => {
  if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')) {
    return url;
  }
  return '/';
};

self.addEventListener('push', (event) => {
  let title = DEFAULT_TITLE;
  let body = '';
  let linkUrl = '/';
  let priority = 'Normal';

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        title = parsed.title || DEFAULT_TITLE;
        body = parsed.body ?? '';
        linkUrl = parsed.linkUrl || '/';
        priority = parsed.priority || 'Normal';
      }
    } catch {
      title = DEFAULT_TITLE;
      body = typeof event.data.text === 'function' ? (event.data.text() ?? '') : '';
    }
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      data: { linkUrl, priority },
      requireInteraction: priority === 'High',
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = getSafeRelativeUrl(event.notification?.data?.linkUrl);

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          return client.focus().then((focused) => {
            if (focused && 'navigate' in focused) {
              return focused.navigate(targetUrl).catch(() => focused);
            }
            return focused;
          });
        }
      }
      return clients.openWindow(targetUrl);
    })
  );
});
