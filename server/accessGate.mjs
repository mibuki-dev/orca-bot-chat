import { execFile } from 'node:child_process';
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { deniedPageTexts } from './messages.mjs';

export function resolveAccessConfigPath({ home = homedir(), env = process.env } = {}) {
  const configured = typeof env.ORCA_BOT_CHAT_ACCESS_CONFIG === 'string' ? env.ORCA_BOT_CHAT_ACCESS_CONFIG.trim() : '';
  if (configured) return configured;
  return join(home, '.config', 'orca-bot-chat', 'access.json');
}

export function parseAccessConfig(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('The access config is not valid JSON');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('The access config must be a JSON object');
  }
  const parseList = (arr, field) => {
    if (!Array.isArray(arr)) throw new Error(`${field} must be an array`);
    return arr.map((item) => {
      if (typeof item !== 'string' || !item.trim() || item !== item.trim()) {
        throw new Error(`${field} contains an invalid device name`);
      }
      return item.toLowerCase();
    });
  };
  return {
    computers: parseList(value.computers, 'computers'),
    blocked: parseList(value.blocked, 'blocked'),
  };
}

export function deviceAllowed(sources, device) {
  if (!device || typeof device.name !== 'string' || typeof device.os !== 'string') {
    return false;
  }
  const name = device.name.trim().toLowerCase();
  const os = device.os.trim().toLowerCase();
  if (!name || !os) return false;
  if (sources.blocked.includes(name)) return false;
  if (os === 'ios' || os === 'android') return true;
  return sources.computers.includes(name);
}

function isLoopbackAddress(address) {
  if (typeof address !== 'string') return false;
  const normalized = address.trim().toLowerCase();
  return (
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '::ffff:127.0.0.1'
  );
}

export function parseWhoisDevice(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const node = value && typeof value === 'object' ? value.Node : null;
  if (!node || typeof node !== 'object') return null;
  let name = typeof node.ComputedName === 'string' ? node.ComputedName.trim() : '';
  if (!name && typeof node.Name === 'string') {
    name = node.Name.replace(/\.$/, '').split('.')[0]?.trim() ?? '';
  }
  if (!name) return null;
  const os =
    node.Hostinfo && typeof node.Hostinfo === 'object' && typeof node.Hostinfo.OS === 'string'
      ? node.Hostinfo.OS.trim()
      : '';
  return { name, os };
}

export function whoisDevice(ip) {
  return new Promise((resolve) => {
    execFile(
      'tailscale',
      ['whois', '--json', ip],
      { encoding: 'utf8', timeout: 2000, maxBuffer: 1024 * 1024 },
      (error, stdout) => {
        resolve(error ? null : parseWhoisDevice(String(stdout ?? '')));
      },
    );
  });
}

export function singleHeader(rawHeaders, targetLower) {
  const values = [];
  for (let i = 0; i + 1 < rawHeaders.length; i += 2) {
    if (rawHeaders[i].toLowerCase() === targetLower) {
      values.push(rawHeaders[i + 1]);
    }
  }
  return values.length === 1 ? values[0] : null;
}

export function sourceFromHeaders(rawHeaders) {
  const value = singleHeader(rawHeaders, 'x-forwarded-for');
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed !== value || !trimmed || trimmed.includes(',') || /\s/.test(trimmed)) {
    return null;
  }
  return isIP(trimmed) === 4 || isIP(trimmed) === 6 ? trimmed : null;
}

function escapeHtml(value) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, (ch) => map[ch]);
}

export function renderDeniedPage(deviceName, locale = 'en') {
  const text = deniedPageTexts(locale === 'ja' ? 'ja' : 'en');
  const name = deviceName && deviceName.trim() ? deviceName.trim() : null;
  const deviceLine = name
    ? `<p class="device">${text.deviceLabel}: ${escapeHtml(name)}</p>\n`
    : '';
  const ask = text.ask(name);
  return `<!doctype html>
<html lang="${text.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${text.title}</title>
<style>
html { height: 100%; }
body { margin: 0; min-height: 100%; display: grid; place-items: center; background: #111; color: #f2f2f2; font-family: system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; }
main { width: min(100% - 2rem, 36rem); padding: 1rem 0; text-align: center; line-height: 1.9; }
.device { margin: 0 0 0.75rem; font-size: 1.35rem; font-weight: 600; overflow-wrap: anywhere; }
.ask { margin: 0; font-size: 1rem; overflow-wrap: anywhere; }
</style>
</head>
<body>
<main>
${deviceLine}<p class="ask">${escapeHtml(ask)}</p>
</main>
</body>
</html>
`;
}

export function createAccessGate({
  ownerLogin,
  accessConfigFile,
  lookupDevice = whoisDevice,
  loadConfigText = (file) => readFileSync(file, 'utf8'),
  cacheMs = 2 * 60 * 1000,
  now = () => Date.now(),
}) {
  const normalizedOwner =
    typeof ownerLogin === 'string' && ownerLogin.trim() ? ownerLogin.trim() : null;
  if (normalizedOwner && /\s/.test(normalizedOwner)) {
    throw new Error('Invalid ownerLogin');
  }
  const ownerDigest = normalizedOwner
    ? createHash('sha256').update(normalizedOwner, 'utf8').digest()
    : null;
  const cache = new Map();
  const inflight = new Map();

  async function resolveDevice(ip) {
    const hit = cache.get(ip);
    if (hit && now() - hit.at < cacheMs) return hit.device;
    if (inflight.has(ip)) return inflight.get(ip);
    const p = Promise.resolve()
      .then(() => lookupDevice(ip))
      .catch(() => null)
      .then((device) => {
        inflight.delete(ip);
        if (device) cache.set(ip, { device, at: now() });
        else cache.delete(ip);
        return device;
      });
    inflight.set(ip, p);
    return p;
  }

  return async function checkAccess(rawHeaders, context = {}) {
    const login = singleHeader(rawHeaders, 'tailscale-user-login');
    const forwarded = singleHeader(rawHeaders, 'x-forwarded-for');
    if (!login && !forwarded) {
      return {
        admitted: isLoopbackAddress(context.remoteAddress),
        deviceName: null,
        device: null,
      };
    }
    if (!ownerDigest || !login) return { admitted: false, deviceName: null };
    const digest = createHash('sha256').update(login, 'utf8').digest();
    if (!timingSafeEqual(digest, ownerDigest)) {
      return { admitted: false, deviceName: null };
    }
    const ip = sourceFromHeaders(rawHeaders);
    if (!ip) return { admitted: false, deviceName: null };
    const device = await resolveDevice(ip);
    if (!device) return { admitted: false, deviceName: null };
    const deviceName = device.name.trim() || null;
    let sources;
    try {
      sources = parseAccessConfig(loadConfigText(accessConfigFile));
    } catch {
      return { admitted: false, deviceName };
    }
    if (!deviceAllowed(sources, device)) {
      return { admitted: false, deviceName };
    }
    return { admitted: true, device };
  };
}
