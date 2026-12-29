import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import {describe, expect, it, vi} from 'vitest';

type FakeNotification = {
  tag: string;
  data?: Record<string, unknown>;
  closed: boolean;
  close: ReturnType<typeof vi.fn>;
};

function fakeNotification(tag: string, data?: Record<string, unknown>): FakeNotification {
  const notification: FakeNotification = {
    tag,
    data,
    closed: false,
    close: vi.fn(() => {
      notification.closed = true;
    }),
  };
  return notification;
}

function loadServiceWorker({
  visible = false,
  notifications = [],
  cacheKeys = [],
  language = '',
}: {
  visible?: boolean;
  notifications?: FakeNotification[];
  cacheKeys?: string[];
  language?: string;
} = {}) {
  const listeners = new Map<string, (event: unknown) => void>();
  const posted: Array<Record<string, unknown>> = [];
  const shown: Array<{title: string; options: Record<string, unknown>}> = [];
  const client = {
    url: 'https://inbox.example.ts.net:8990/',
    visibilityState: visible ? 'visible' : 'hidden',
    postMessage: vi.fn((message: Record<string, unknown>) => {
      posted.push(message);
    }),
    focus: vi.fn(),
    navigate: vi.fn(),
  };
  const registration = {
    showNotification: vi.fn(async (title: string, options: Record<string, unknown>) => {
      shown.push({title, options});
    }),
    getNotifications: vi.fn(async (filter?: {tag?: string}) =>
      notifications.filter((entry) => !entry.closed && (!filter?.tag || entry.tag === filter.tag)),
    ),
  };
  const self = {
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      listeners.set(type, listener);
    },
    skipWaiting: vi.fn(async () => {}),
    caches: {
      keys: vi.fn(async () => cacheKeys),
      delete: vi.fn(async () => true),
    },
    clients: {
      claim: vi.fn(async () => {}),
      matchAll: vi.fn(async () => [client]),
      openWindow: vi.fn(),
    },
    registration,
    location: {origin: 'https://inbox.example.ts.net:8990'},
    ...(language ? {navigator: {language}} : {}),
  };

  const source = readFileSync(resolve(process.cwd(), 'public', 'sw.js'), 'utf8');
  runInNewContext(source, {self, URL, Promise, console, setTimeout, clearTimeout});
  return {listeners, posted, shown, registration, client, caches: self.caches, clients: self.clients};
}

async function dispatchPush(
  sw: {listeners: Map<string, (event: unknown) => void>},
  payload: Record<string, unknown>,
) {
  const {promise, resolve, reject} = Promise.withResolvers<void>();
  const listener = sw.listeners.get('push');
  if (!listener) throw new Error('push listener is missing');
  listener({
    data: {json: () => payload},
    waitUntil: (value: Promise<unknown>) => {
      Promise.resolve(value).then(() => resolve(), reject);
    },
  });
  await promise;
}

describe('Service Worker notifications', () => {
  it('posts a refresh and skips OS notifications when the app is visible', async () => {
    const sw = loadServiceWorker({visible: true});
    await dispatchPush(sw, {
      title: 'Atlas is waiting for your reply',
      body: 'Please check',
      tag: 'orca-bot-chat-uid-1',
      url: '/?uid=uid-1',
      hostId: 'local',
      botId: 'Atlas',
    });
    expect(sw.shown).toHaveLength(0);
    expect(sw.posted).toEqual([{type: 'orca-bot-chat:refresh'}]);
  });

  it('shows an OS notification when the app is hidden and keeps reference data', async () => {
    const sw = loadServiceWorker({visible: false});
    await dispatchPush(sw, {
      title: 'Atlas is waiting for your reply',
      body: 'Please check',
      tag: 'orca-bot-chat-uid-1',
      url: '/?uid=uid-1',
      hostId: 'local',
      botId: 'Atlas',
    });
    expect(sw.shown).toHaveLength(1);
    expect(sw.shown[0]).toMatchObject({
      title: 'Atlas is waiting for your reply',
      options: {
        body: 'Please check',
        tag: 'orca-bot-chat-uid-1',
        renotify: true,
        data: {url: '/?uid=uid-1', hostId: 'local', botId: 'Atlas'},
      },
    });
  });

  it('uses the app name and new app icons when title and icon are missing', async () => {
    const sw = loadServiceWorker({visible: false});
    await dispatchPush(sw, {body: 'Please check'});
    expect(sw.shown).toHaveLength(1);
    expect(sw.shown[0]).toMatchObject({
      title: 'Orca Bot Chat',
      options: {
        body: 'Please check',
        icon: '/icon-192.png?v=2',
        badge: '/badge-96.png?v=2',
      },
    });
  });

  it('falls back to English when title and body are missing regardless of browser language', async () => {
    for (const language of ['ja-JP', 'en-US', '']) {
      const sw = loadServiceWorker({visible: false, language});
      await dispatchPush(sw, {});
      expect(sw.shown[0]).toMatchObject({
        title: 'Orca Bot Chat',
        options: {body: 'A new confirmation has arrived'},
      });
    }
  });

  it('deletes every old cache including old icons on activate and claims clients', async () => {
    const sw = loadServiceWorker({cacheKeys: ['orca-bot-chat-/icon-192.png', '/icon-192.png']});
    const {promise, resolve, reject} = Promise.withResolvers<void>();
    const listener = sw.listeners.get('activate');
    if (!listener) throw new Error('activate listener is missing');
    listener({
      waitUntil: (value: Promise<unknown>) => {
        Promise.resolve(value).then(() => resolve(), reject);
      },
    });
    await promise;
    expect(sw.caches.delete).toHaveBeenCalledWith('orca-bot-chat-/icon-192.png');
    expect(sw.caches.delete).toHaveBeenCalledWith('/icon-192.png');
    expect(sw.clients.claim).toHaveBeenCalled();
  });

  it('shows test notifications from Settings even when the app is visible', async () => {
    const sw = loadServiceWorker({visible: true});
    await dispatchPush(sw, {
      title: 'Test notification',
      body: 'Notifications work',
      tag: 'orca-bot-chat-test',
      url: '/',
    });
    expect(sw.shown).toHaveLength(1);
  });

  it('closes dismissed notifications after the push event completes when hidden', async () => {
    const target = fakeNotification('orca-bot-chat-uid-a');
    const sw = loadServiceWorker({visible: false, notifications: [target]});
    await dispatchPush(sw, {
      type: 'dismiss',
      tag: 'orca-bot-chat-uid-a',
      activeTags: [],
    });
    expect(target.close).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(target.close).toHaveBeenCalled());
  });

  it('closes the target and stale notifications on dismiss while keeping test and other notifications', async () => {
    const target = fakeNotification('orca-bot-chat-uid-a');
    const active = fakeNotification('orca-bot-chat-uid-b');
    const stale = fakeNotification('orca-bot-chat-uid-c');
    const testNotice = fakeNotification('orca-bot-chat-test');
    const other = fakeNotification('other-app');
    const sw = loadServiceWorker({
      visible: true,
      notifications: [target, active, stale, testNotice, other],
    });

    await dispatchPush(sw, {
      type: 'dismiss',
      tag: 'orca-bot-chat-uid-a',
      activeTags: ['orca-bot-chat-uid-b'],
    });

    expect(target.close).toHaveBeenCalled();
    expect(stale.close).toHaveBeenCalled();
    expect(active.close).not.toHaveBeenCalled();
    expect(testNotice.close).not.toHaveBeenCalled();
    expect(other.close).not.toHaveBeenCalled();
    expect(sw.shown).toHaveLength(0);
    expect(sw.posted).toEqual([{type: 'orca-bot-chat:refresh'}]);
  });
});
