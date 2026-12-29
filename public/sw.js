const PWA_ICON = '/icon-192.png?v=2';
const PWA_BADGE = '/badge-96.png?v=2';
const NOTIFICATION_TAG_PREFIX = 'orca-bot-chat-';
const TEST_NOTIFICATION_TAG = 'orca-bot-chat-test';

function safePath(value) {
  if (typeof value !== 'string' || value.length === 0 || value.charAt(0) !== '/') return '/';
  if (value.charAt(1) === '/') return '/';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f || value.charAt(i) === '\\') return '/';
  }
  return value;
}

async function visibleWindowClients() {
  if (!self.clients || typeof self.clients.matchAll !== 'function') return [];
  const clients = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
  return (clients || []).filter((client) => client && client.visibilityState === 'visible');
}

function postRefresh(clients) {
  for (const client of clients || []) {
    try {
      client.postMessage({type: 'orca-bot-chat:refresh'});
    } catch {}
  }
}

async function handleDismiss(data) {
  const targetTag = typeof data.tag === 'string' ? data.tag : '';
  const hasActiveTags = Array.isArray(data.activeTags);
  const activeTags = new Set(
    hasActiveTags ? data.activeTags.filter((tag) => typeof tag === 'string') : [],
  );
  const toClose = [];
  if (self.registration && typeof self.registration.getNotifications === 'function') {
    const notifications = (await self.registration.getNotifications()) || [];
    for (const notification of notifications) {
      const tag = notification && typeof notification.tag === 'string' ? notification.tag : '';
      if (!tag.startsWith(NOTIFICATION_TAG_PREFIX) || tag === TEST_NOTIFICATION_TAG) continue;
      if (tag === targetTag || (hasActiveTags && !activeTags.has(tag))) {
        toClose.push(notification);
      }
    }
  }
  const closeAll = () => {
    for (const notification of toClose) {
      try {
        notification.close();
      } catch {}
    }
  };
  const visible = await visibleWindowClients();
  if (visible.length > 0) {
    closeAll();
    postRefresh(visible);
    return;
  }
  if (toClose.length > 0) {
    // Ending a push event with no notifications and no visible client triggers Chromium's
    // silent push penalty, so close notifications in a task after the event completes.
    setTimeout(closeAll, 0);
  }
}

async function handleIncoming(payload) {
  // Test notifications are sent from Settings, so show them as OS notifications even in front.
  if (payload.tag !== TEST_NOTIFICATION_TAG) {
    const visible = await visibleWindowClients();
    if (visible.length > 0) {
      postRefresh(visible);
      return;
    }
  }
  const data = {url: payload.url};
  if (payload.hostId) data.hostId = payload.hostId;
  if (payload.botId) data.botId = payload.botId;
  await self.registration.showNotification(payload.title, {
    body: payload.body,
    icon: payload.icon,
    badge: PWA_BADGE,
    tag: payload.tag,
    renotify: true,
    data,
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  const clearAll = self.caches
    .keys()
    .then((keys) => Promise.all((keys || []).map((key) => self.caches.delete(key))))
    .then(() => self.clients.claim());
  event.waitUntil(clearAll);
});

self.addEventListener('push', (event) => {
  let data = null;
  try {
    data = event.data && typeof event.data.json === 'function' ? event.data.json() : null;
  } catch {
    data = null;
  }

  if (data && typeof data === 'object' && data.type === 'dismiss') {
    event.waitUntil(handleDismiss(data));
    return;
  }

  let title = 'Orca Bot Chat';
  let body = 'A new confirmation has arrived';
  let url = '/';
  let tag = 'orca-bot-chat';
  let icon = PWA_ICON;
  let hostId;
  let botId;

  if (data && typeof data === 'object') {
    if (typeof data.title === 'string' && data.title) title = data.title;
    if (typeof data.body === 'string' && data.body) body = data.body;
    if (typeof data.tag === 'string' && data.tag) tag = data.tag;
    url = safePath(data.url);
    if (typeof data.icon === 'string' && data.icon) {
      const candidateIcon = safePath(data.icon);
      if (candidateIcon !== '/') icon = candidateIcon;
    }
    if (typeof data.hostId === 'string' && data.hostId) hostId = data.hostId;
    if (typeof data.botId === 'string' && data.botId) botId = data.botId;
  }

  event.waitUntil(handleIncoming({title, body, url, tag, icon, hostId, botId}));
});

self.addEventListener('notificationclick', (event) => {
  if (event.notification) event.notification.close();
  const relative = safePath(event.notification?.data?.url);
  const origin = self.location.origin;
  const target = origin + relative;

  const openOrFocus = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clients) => {
      for (const client of clients || []) {
        if (client && typeof client.url === 'string' && client.url.startsWith(`${origin}/`)) {
          try {
            client.postMessage({ type: 'orca-bot-chat:navigate', url: relative });
          } catch {}
          if (typeof client.focus === 'function') client.focus();
          if (typeof client.navigate === 'function') return client.navigate(target);
          return client;
        }
      }
      return self.clients.openWindow(target);
    });

  event.waitUntil(openOrFocus);
});
