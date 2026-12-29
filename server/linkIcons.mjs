import {isIP} from 'node:net';

const MAX_ICON_BYTES = 256 * 1024;
const MAX_PAGE_BYTES = 128 * 1024;
const MAX_REDIRECTS = 3;
const MAX_LINK_ICON_CANDIDATES = 3;
const DEFAULT_TIMEOUT_MS = 4000;
const HIT_TTL_MS = 6 * 60 * 60 * 1000;
const MISS_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 64;
const FETCH_USER_AGENT = 'OrcaBotChat/0.2 (link icon)';

// Workspace subdomains carry customer names; fetch and cache them as the parent site.
const TENANT_BASE_HOSTS = ['slack.com', 'notion.site'];

const IMAGE_CONTENT_TYPES = new Map([
  ['image/png', 'image/png'],
  ['image/jpeg', 'image/jpeg'],
  ['image/gif', 'image/gif'],
  ['image/webp', 'image/webp'],
  ['image/avif', 'image/avif'],
  ['image/bmp', 'image/bmp'],
  ['image/svg+xml', 'image/svg+xml'],
  ['image/x-icon', 'image/x-icon'],
  ['image/vnd.microsoft.icon', 'image/x-icon'],
  ['image/ico', 'image/x-icon'],
  ['image/icon', 'image/x-icon'],
]);

function normalizeHostname(hostname) {
  let host = String(hostname || '')
    .trim()
    .toLowerCase();
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  return host.replace(/\.+$/, '');
}

export function isBlockedIconHost(hostname) {
  const host = normalizeHostname(hostname);
  if (!host) return true;
  if (isIP(host) !== 0) return true;
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host.endsWith('.ts.net') || host.endsWith('.local')) return true;
  if (!host.includes('.')) return true;
  return false;
}

export function canonicalIconHost(hostname) {
  const host = normalizeHostname(hostname);
  for (const base of TENANT_BASE_HOSTS) {
    if (host === base || host.endsWith(`.${base}`)) return base;
  }
  return host;
}

export function parseLinkIconTarget(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return null;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (isBlockedIconHost(parsed.hostname)) return null;
  const host = canonicalIconHost(parsed.hostname);
  if (isBlockedIconHost(host)) return null;
  return {host, pageUrl: `https://${host}/`};
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&amp;/gi, '&');
}

function readHtmlAttributes(tag) {
  const attrs = {};
  const attrRegex =
    /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match;
  while ((match = attrRegex.exec(tag))) {
    attrs[match[1].toLowerCase()] = decodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

function extractIconCandidates(html, pageUrl) {
  const iconUrls = [];
  const touchUrls = [];
  const seen = new Set();
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = readHtmlAttributes(match[0]);
    const rels = (attrs.rel || '').toLowerCase().split(/\s+/).filter(Boolean);
    const isIcon = rels.includes('icon');
    const isTouch =
      rels.includes('apple-touch-icon') || rels.includes('apple-touch-icon-precomposed');
    if ((!isIcon && !isTouch) || !attrs.href) continue;
    let resolved;
    try {
      resolved = new URL(attrs.href.trim(), pageUrl);
    } catch {
      continue;
    }
    if (resolved.protocol !== 'https:' || isBlockedIconHost(resolved.hostname)) continue;
    const href = resolved.href;
    if (seen.has(href)) continue;
    seen.add(href);
    if (isIcon) iconUrls.push(href);
    else touchUrls.push(href);
  }
  return [...iconUrls, ...touchUrls];
}

async function readLimited(response, maxBytes, {truncate = false} = {}) {
  if (!truncate) {
    const lengthHeader = response.headers.get('content-length');
    if (lengthHeader !== null) {
      const declared = Number(lengthHeader);
      if (Number.isFinite(declared) && declared > maxBytes) return null;
    }
  }
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      if (!value) continue;
      const remaining = maxBytes - total;
      if (value.byteLength > remaining) {
        if (truncate) {
          if (remaining > 0) {
            chunks.push(Buffer.from(value.subarray(0, remaining)));
            total += remaining;
          }
          await reader.cancel().catch(() => {});
          break;
        }
        await reader.cancel().catch(() => {});
        return null;
      }
      total += value.byteLength;
      chunks.push(Buffer.from(value));
    }
  } catch {
    return null;
  }
  return Buffer.concat(chunks, total);
}

async function fetchWithRedirects(fetchImpl, startUrl, {accept, maxBytes, signal, truncate = false}) {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (signal?.aborted) return null;
    let parsed;
    try {
      parsed = new URL(current);
    } catch {
      return null;
    }
    if (parsed.protocol !== 'https:' || isBlockedIconHost(parsed.hostname)) return null;
    let response;
    try {
      response = await fetchImpl(current, {
        redirect: 'manual',
        signal,
        headers: {accept, 'user-agent': FETCH_USER_AGENT},
      });
    } catch {
      return null;
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => {});
      if (!location || hop === MAX_REDIRECTS) return null;
      let next;
      try {
        next = new URL(location, current);
      } catch {
        return null;
      }
      if (next.protocol !== 'https:' || isBlockedIconHost(next.hostname)) return null;
      current = next.href;
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return null;
    }
    const body = await readLimited(response, maxBytes, {truncate});
    if (!body) return null;
    return {response, body, finalUrl: current};
  }
  return null;
}

async function discoverIconCandidates(host, fetchImpl, signal) {
  const fallbackUrl = `https://${host}/favicon.ico`;
  const page = await fetchWithRedirects(fetchImpl, `https://${host}/`, {
    accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
    maxBytes: MAX_PAGE_BYTES,
    signal,
    truncate: true,
  });
  if (!page) return [fallbackUrl];
  const mime = (page.response.headers.get('content-type') || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (mime !== 'text/html' && mime !== 'application/xhtml+xml') return [fallbackUrl];
  const fromPage = extractIconCandidates(page.body.toString('utf8'), page.finalUrl).slice(
    0,
    MAX_LINK_ICON_CANDIDATES,
  );
  const candidates = fromPage.filter((url) => url !== fallbackUrl);
  candidates.push(fallbackUrl);
  return candidates;
}

async function fetchIconForHost(host, {fetchImpl, signal, maxIconBytes}) {
  const candidates = await discoverIconCandidates(host, fetchImpl, signal);
  for (const candidate of candidates) {
    const result = await fetchWithRedirects(fetchImpl, candidate, {
      accept: 'image/avif,image/webp,image/png,image/svg+xml,image/*,*/*;q=0.5',
      maxBytes: maxIconBytes,
      signal,
    });
    if (!result) continue;
    const rawType = (result.response.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const contentType = IMAGE_CONTENT_TYPES.get(rawType);
    if (!contentType) continue;
    return {data: result.body, contentType};
  }
  return null;
}

export function createLinkIconLoader({
  fetchImpl = globalThis.fetch,
  now = Date.now,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxIconBytes = MAX_ICON_BYTES,
} = {}) {
  const cache = new Map();
  const inFlight = new Map();

  function remember(host, icon) {
    const entry = {icon, expiresAt: now() + (icon ? HIT_TTL_MS : MISS_TTL_MS)};
    if (cache.has(host)) {
      cache.delete(host);
    } else if (cache.size >= MAX_CACHE_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(host, entry);
  }

  async function getIcon(rawUrl) {
    const target = parseLinkIconTarget(rawUrl);
    if (!target) return null;
    const cached = cache.get(target.host);
    if (cached) {
      if (cached.expiresAt > now()) {
        cache.delete(target.host);
        cache.set(target.host, cached);
        return cached.icon;
      }
      cache.delete(target.host);
    }
    const pending = inFlight.get(target.host);
    if (pending) return pending;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const promise = (async () => {
      try {
        return await fetchIconForHost(target.host, {
          fetchImpl,
          signal: controller.signal,
          maxIconBytes,
        });
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    })()
      .then((icon) => {
        remember(target.host, icon);
        return icon;
      })
      .finally(() => {
        inFlight.delete(target.host);
      });
    inFlight.set(target.host, promise);
    return promise;
  }

  return {getIcon};
}
