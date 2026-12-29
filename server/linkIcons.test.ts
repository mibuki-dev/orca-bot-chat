import {readdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {createInboxHttpServer} from './index.mjs';
import {
  canonicalIconHost,
  createLinkIconLoader,
  isBlockedIconHost,
  parseLinkIconTarget,
} from './linkIcons.mjs';

const tempDirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, {recursive: true, force: true});
  }
});

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
const ICO_BYTES = Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x10, 0x10]);

type FakeRoute = {
  status?: number;
  contentType?: string;
  location?: string;
  body?: string | Buffer;
  omitLength?: boolean;
};

async function startFakeSite(routes: Record<string, FakeRoute>) {
  const server = createServer((req, res) => {
    // local fake sites answer for the rewritten https host in x-test-host
    const host = String(req.headers['x-test-host'] || '');
    const pathname = new URL(req.url || '/', 'http://fake.invalid').pathname;
    const route = routes[`${host}${pathname}`] ?? {status: 404, body: 'not found'};
    if (res.destroyed) return;
    const body =
      route.body === undefined
        ? Buffer.alloc(0)
        : Buffer.isBuffer(route.body)
          ? route.body
          : Buffer.from(route.body);
    res.statusCode = route.status ?? 200;
    if (route.contentType) res.setHeader('content-type', route.contentType);
    if (route.location) res.setHeader('location', route.location);
    if (!route.omitLength) res.setHeader('content-length', String(body.length));
    res.end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

function fakeHttpsFetch(fakeOrigin: string) {
  const requested: string[] = [];
  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    requested.push(url.href);
    const headers = new Headers(init?.headers);
    headers.set('x-test-host', url.hostname);
    return fetch(`${fakeOrigin}${url.pathname}${url.search}`, {
      ...init,
      headers,
      redirect: 'manual',
    });
  };
  return {fetchImpl, requested};
}

type LinkIconLoader = {
  getIcon(rawUrl: string | null): Promise<{data: Buffer; contentType: string} | null>;
};

async function startInboxServer(loader: LinkIconLoader) {
  const distDir = mkdtempSync(join(tmpdir(), 'orca-link-icon-dist-'));
  const stateDir = mkdtempSync(join(tmpdir(), 'orca-link-icon-state-'));
  tempDirs.push(distDir, stateDir);
  writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>ok</title>');
  const server = createInboxHttpServer({
    distDir,
    stateDir,
    publicOrigin: 'https://inbox.example.ts.net:8990',
    checkAccess: async () => ({admitted: true, device: {name: 'work-laptop'}}),
    rpcClient: {
      fetchAllInbox: async () => ({bots: {}, items: [], imagePathsByUid: new Map()}),
    },
    pushSender: async () => 'ok',
    linkIconLoader: loader,
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    base: `http://127.0.0.1:${port}`,
    stateDir,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

describe('Site icon lookup for item links', () => {
  it('normalizes Slack subdomains to slack.com, caches the icon, and serves images from memory only', async () => {
    const fake = await startFakeSite({
      'slack.com/': {
        contentType: 'text/html; charset=utf-8',
        body: '<html><head><link rel="icon" type="image/png" href="/icons/slack.png"></head></html>',
      },
      'slack.com/icons/slack.png': {contentType: 'image/png', body: PNG_BYTES},
    });
    const {fetchImpl, requested} = fakeHttpsFetch(fake.origin);
    const loader = createLinkIconLoader({fetchImpl});
    const inbox = await startInboxServer(loader);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const first = await fetch(
        `${inbox.base}/api/link-icon?url=${encodeURIComponent('https://example.slack.com/archives/C123')}`,
      );
      expect(first.status).toBe(200);
      expect(first.headers.get('content-type')).toBe('image/png');
      expect(first.headers.get('cache-control')).toBe('no-store');
      expect(first.headers.get('content-security-policy')).toContain("default-src 'none'");
      expect(Buffer.from(await first.arrayBuffer())).toEqual(PNG_BYTES);
      expect(requested).toEqual(['https://slack.com/', 'https://slack.com/icons/slack.png']);
      expect(logSpy).not.toHaveBeenCalled();

      const second = await fetch(
        `${inbox.base}/api/link-icon?url=${encodeURIComponent('https://another.slack.com/archives/C999')}`,
      );
      expect(second.status).toBe(200);
      expect(Buffer.from(await second.arrayBuffer())).toEqual(PNG_BYTES);
      expect(requested).toHaveLength(2);
      expect(readdirSync(inbox.stateDir)).toEqual([]);

      const page = await fetch(`${inbox.base}/`);
      expect(page.headers.get('content-security-policy')).toContain("img-src 'self' data: blob:");
      expect(page.headers.get('content-security-policy')).not.toContain('https:');
    } finally {
      logSpy.mockRestore();
      await inbox.close();
      await fake.close();
    }
  });

  it('falls back to /favicon.ico when link rel=icon is missing and follows only https redirects', async () => {
    const fake = await startFakeSite({
      'fallback.example/': {contentType: 'text/html', body: '<html><head></head></html>'},
      'fallback.example/favicon.ico': {contentType: 'image/x-icon', body: ICO_BYTES},
      'touch.example/': {
        contentType: 'text/html',
        body: '<html><head><link rel="apple-touch-icon" href="/touch.png"></head></html>',
      },
      'touch.example/touch.png': {contentType: 'image/png', body: PNG_BYTES},
      'redirect.example/': {contentType: 'text/html', body: '<html></html>'},
      'redirect.example/favicon.ico': {status: 302, location: '/real.png'},
      'redirect.example/real.png': {contentType: 'image/png', body: PNG_BYTES},
      'downgrade.example/': {contentType: 'text/html', body: '<html></html>'},
      'downgrade.example/favicon.ico': {
        status: 302,
        location: 'http://downgrade.example/icon.png',
      },
      'downgrade.example/icon.png': {contentType: 'image/png', body: PNG_BYTES},
      'not-image.example/': {contentType: 'text/html', body: '<html></html>'},
      'not-image.example/favicon.ico': {contentType: 'text/html', body: '<html>no</html>'},
      'huge.example/': {contentType: 'text/html', body: '<html></html>'},
      'huge.example/favicon.ico': {
        contentType: 'image/png',
        body: Buffer.alloc(256 * 1024 + 1, 1),
        omitLength: true,
      },
      'long-page.example/': {
        contentType: 'text/html',
        body:
          '<html><head><link rel="icon" href="/long.png"></head><body>' +
          'x'.repeat(200 * 1024) +
          '</body></html>',
      },
      'long-page.example/long.png': {contentType: 'image/png', body: PNG_BYTES},
    });
    const {fetchImpl, requested} = fakeHttpsFetch(fake.origin);
    const loader = createLinkIconLoader({fetchImpl});
    try {
      expect(await loader.getIcon('https://fallback.example/page')).toMatchObject({
        contentType: 'image/x-icon',
        data: ICO_BYTES,
      });
      expect(await loader.getIcon('https://long-page.example/page')).toMatchObject({
        contentType: 'image/png',
        data: PNG_BYTES,
      });
      expect(await loader.getIcon('https://touch.example/page')).toMatchObject({
        contentType: 'image/png',
        data: PNG_BYTES,
      });
      expect(await loader.getIcon('https://redirect.example/page')).toMatchObject({
        contentType: 'image/png',
        data: PNG_BYTES,
      });
      expect(requested).toContain('https://redirect.example/real.png');

      expect(await loader.getIcon('https://downgrade.example/page')).toBeNull();
      expect(requested.some((url) => url.startsWith('http://'))).toBe(false);
      expect(await loader.getIcon('https://not-image.example/page')).toBeNull();
      expect(await loader.getIcon('https://huge.example/page')).toBeNull();
    } finally {
      await fake.close();
    }
  });

  it('refuses to fetch http, IP addresses, localhost, and Tailscale hosts', async () => {
    const fake = await startFakeSite({});
    const {fetchImpl, requested} = fakeHttpsFetch(fake.origin);
    const loader = createLinkIconLoader({fetchImpl});
    try {
      for (const url of [
        'http://example.com/page',
        'https://192.0.2.10/page',
        'https://[2001:db8::1]/page',
        'https://localhost:8443/page',
        'https://work-laptop.example.ts.net:8443/page',
        'https://printer.local/page',
      ]) {
        expect(await loader.getIcon(url), url).toBeNull();
      }
      expect(requested).toEqual([]);
      expect(isBlockedIconHost('example.slack.com')).toBe(false);
      expect(isBlockedIconHost('192.0.2.10')).toBe(true);
      expect(isBlockedIconHost('work-laptop.example.ts.net')).toBe(true);
      expect(isBlockedIconHost('localhost')).toBe(true);
      expect(canonicalIconHost('example.slack.com')).toBe('slack.com');
      expect(canonicalIconHost('www.slack.com')).toBe('slack.com');
      expect(canonicalIconHost('team.notion.site')).toBe('notion.site');
      expect(parseLinkIconTarget('https://example.slack.com/archives/C1')).toEqual({
        host: 'slack.com',
        pageUrl: 'https://slack.com/',
      });
      expect(parseLinkIconTarget('http://example.slack.com/archives/C1')).toBeNull();
    } finally {
      await fake.close();
    }
  });

  it('gives up on timeout when a site does not respond and returns 404 without a URL', async () => {
    const hangingFetch = (_input: RequestInfo | URL, init?: RequestInit) => {
      const {promise, reject} = Promise.withResolvers<Response>();
      init?.signal?.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'));
      });
      return promise;
    };
    const loader = createLinkIconLoader({fetchImpl: hangingFetch, timeoutMs: 20});
    expect(await loader.getIcon('https://slow.example/')).toBeNull();

    const inbox = await startInboxServer(
      createLinkIconLoader({fetchImpl: async () => new Response('missing', {status: 404})}),
    );
    try {
      const missing = await fetch(`${inbox.base}/api/link-icon`);
      expect(missing.status).toBe(404);
    } finally {
      await inbox.close();
    }
  });
});
