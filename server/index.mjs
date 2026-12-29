#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants as zlibConstants, gzip } from 'node:zlib';
import { createAccessGate, renderDeniedPage, resolveAccessConfigPath } from './accessGate.mjs';
import { createLinkIconLoader } from './linkIcons.mjs';
import {
  localizeServerError,
  normalizeLocale,
  replyWaitingTitle,
  resolveLocale,
  testNotificationTexts,
} from './messages.mjs';
import {
  defaultItemAttachmentsRoot,
  isSafeRemoteItemAttachmentPath,
  OrcaMultiHostClient,
  resolveLocalItemAttachment,
  stripOrcaSystemEnvelope,
} from './orcaRpc.mjs';
import { createUsageCollector } from './providerUsage.mjs';
import { parseScheduleTarget, parseScheduleUpdate } from './schedule.mjs';
import {
  USAGE_PUSH_MAX_BYTES,
  USAGE_PUSH_RATE_LIMIT,
  USAGE_PUSH_RATE_WINDOW_MS,
  createUsagePushStore,
  validateUsagePushPayload,
} from './usagePush.mjs';
import {
  generateVapidKeyPair,
  loadVapidKeyPair,
  pushTopicForUid,
  sendWebPush,
  validateEndpoint,
  validateSubscription,
} from './webpush.mjs';

const brotliCompressAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);
const COMPRESSIBLE_EXTENSIONS = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest']);
const BROTLI_QUALITY = 5;

function chooseContentEncoding(header) {
  if (!header) return null;
  const weights = new Map();
  for (const part of String(header).split(',')) {
    const [rawName, ...params] = part.trim().split(';');
    const name = rawName.trim().toLowerCase();
    if (!name) continue;
    let q = 1;
    for (const param of params) {
      const [key, value] = param.trim().split('=');
      if (key?.trim().toLowerCase() === 'q') {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) q = parsed;
      }
    }
    weights.set(name, Math.max(weights.get(name) ?? 0, q));
  }
  const wildcard = weights.get('*') ?? 0;
  const brQ = weights.has('br') ? weights.get('br') : wildcard;
  const gzipQ = weights.has('gzip') ? weights.get('gzip') : wildcard;
  if (brQ <= 0 && gzipQ <= 0) return null;
  return brQ >= gzipQ ? 'br' : 'gzip';
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

function encodeRfc5987(value) {
  let out = '';
  for (const byte of Buffer.from(String(value), 'utf8')) {
    const ch = String.fromCharCode(byte);
    if (/[A-Za-z0-9!#$&+\-.^_`|~]/.test(ch)) out += ch;
    else out += `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return out;
}

function attachmentContentDisposition(disposition, fileName) {
  const name = String(fileName || 'attachment').replace(/[\r\n]/g, ' ').trim() || 'attachment';
  const fallback = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_') || 'attachment';
  return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encodeRfc5987(name)}`;
}

const CSP =
  "default-src 'self'; img-src 'self' data: blob:; connect-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'self' blob: data:; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'";

const VISUAL_FRAME_CSP =
  "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'unsafe-inline'; img-src data: blob:; font-src data:";

export function buildSandboxedVisualDocument(rawHtml, { colorMode = 'light', frameId = '' } = {}) {
  const vars =
    colorMode === 'dark'
      ? ':root{color-scheme:dark;--background:#191918;--foreground:#f2f2ef;--card:#222220;--card-foreground:#f2f2ef;--muted:#252523;--muted-foreground:#9a9a92;--accent:#5b97ff;--accent-foreground:#0e1726;--border:rgba(255,255,255,0.12);--radius:10px;--font-sans:system-ui,-apple-system,sans-serif;--font-mono:ui-monospace,monospace;--chart-1:#5b97ff;--chart-2:#38bdf8;--chart-3:#34d399;--chart-4:#fbbf24;--chart-5:#f87171;}'
      : ':root{color-scheme:light;--background:#ffffff;--foreground:#151514;--card:#f6f6f5;--card-foreground:#151514;--muted:#efefed;--muted-foreground:#73736d;--accent:#1d5bbf;--accent-foreground:#ffffff;--border:rgba(20,20,19,0.12);--radius:10px;--font-sans:system-ui,-apple-system,sans-serif;--font-mono:ui-monospace,monospace;--chart-1:#1d5bbf;--chart-2:#0284c7;--chart-3:#059669;--chart-4:#d97706;--chart-5:#dc2626;}';
  const safeId = JSON.stringify(String(frameId || ''));
  const headInjection = `<meta name="viewport" content="width=device-width, initial-scale=1" /><style>${vars}*,*::before,*::after{box-sizing:border-box;}html{height:auto;}body{margin:0;width:100%;height:auto;background:var(--background);color:var(--foreground);font-family:var(--font-sans);font-size:13px;line-height:1.5;overflow-x:auto;overflow-y:hidden;}</style><script>(function(){var id=${safeId},last=0,sent=false,prevHeight=0,prevInner=window.innerHeight||0,locked=false,viewportHeight=0;try{var vp=new URLSearchParams(location.search).get('vp');if(vp){viewportHeight=Math.max(0,Math.round(Number(vp))||0);}}catch(e){}function send(h){if(!id)return;if(!sent||Math.abs(h-last)>1){sent=true;last=h;parent.postMessage({__orcaVisualId:id,height:h},'*');}}function post(){if(locked)return;var b=document.body;if(!b)return;var h=Math.ceil(b.getBoundingClientRect().height);var inner=window.innerHeight||0;var dh=h-prevHeight,dinner=inner-prevInner;prevHeight=h;prevInner=inner;if(h<0)return;if((dh>0&&dinner>0)||(dh<0&&dinner<0)){locked=true;var target=viewportHeight>0?viewportHeight:inner;if(viewportHeight>0&&inner>viewportHeight+(h-inner)+1)target=inner;send(target);return;}send(h);}window.addEventListener('load',post);window.addEventListener('resize',post);if(typeof ResizeObserver==='function'&&document.body){new ResizeObserver(post).observe(document.body);}else{window.addEventListener('DOMContentLoaded',function(){if(typeof ResizeObserver==='function'&&document.body)new ResizeObserver(post).observe(document.body);post();});}setTimeout(post,40);setTimeout(post,180);})();</script>`;
  if (/<head[^>]*>/i.test(rawHtml)) {
    return rawHtml.replace(/<head[^>]*>/i, (m) => `${m}${headInjection}`);
  }
  return `<!doctype html><html><head><meta charset="utf-8" />${headInjection}</head><body>${rawHtml}</body></html>`;
}

const MAX_SUBSCRIPTIONS = 32;
const MAX_NOTIFIED_KEYS = 500;
const MAX_CHAT_ATTACHMENTS = 8;
const MAX_CHAT_SEND_JSON_BYTES = 32 * 1024 * 1024;
const MAX_CHAT_ATTACHMENT_TOKENS = 512;
const DEFAULT_PUSH_SUBJECT = 'mailto:noreply@example.com';

export function readSqliteUserVersion(dbPath) {
  const fd = openSync(dbPath, 'r');
  try {
    const buf = Buffer.alloc(68);
    const bytes = readSync(fd, buf, 0, 68, 0);
    if (bytes < 64 || buf.subarray(0, 15).toString('ascii') !== 'SQLite format 3') {
      throw new Error('Cannot read the bot-items.sqlite header');
    }
    return buf.readUInt32BE(60);
  } finally {
    closeSync(fd);
  }
}

// The app and API default to English; ?lang=ja selects Japanese.
function requestLocale(url) {
  return resolveLocale({lang: url?.searchParams?.get('lang')});
}

export function ownerLoginFromTailscale(env = process.env) {
  if (env.ORCA_BOT_CHAT_OWNER) return env.ORCA_BOT_CHAT_OWNER;
  try {
    const raw = execFileSync('tailscale', ['status', '--json'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const status = JSON.parse(raw);
    const login = status?.User?.[String(status?.Self?.UserID)]?.LoginName;
    return typeof login === 'string' && login.trim() ? login.trim() : null;
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
}

const WRITE_FAILURE_REASONS = new Set(['unreachable', 'timeout', 'rejected', 'other']);
const UNREACHABLE_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  'ECONNABORTED',
]);

function classifyWriteFailureReason(err) {
  if (err && typeof err === 'object' && WRITE_FAILURE_REASONS.has(err.reason)) return err.reason;
  const code = err && typeof err === 'object' && typeof err.code === 'string' ? err.code : '';
  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT') return 'timeout';
  if (UNREACHABLE_ERROR_CODES.has(code)) return 'unreachable';
  const message = err instanceof Error ? err.message : String(err ?? '');
  if (/timed? ?out|timeout/i.test(message)) return 'timeout';
  if (
    /ECONNREFUSED|connection refused|ECONNRESET|ENOTFOUND|EHOSTUNREACH|ENETUNREACH|EPIPE|not connected|offline|socket hang up|websocket.*(?:error|closed)/i.test(
      message,
    )
  ) {
    return 'unreachable';
  }
  if (/reject|refus/i.test(message)) return 'rejected';
  return 'other';
}

function writeHostKind(rpcClient, hostId, orcaBotId) {
  if (typeof rpcClient?.hostKind === 'function') {
    try {
      const kind = rpcClient.hostKind(hostId, orcaBotId);
      if (kind === 'local' || kind === 'remote') return kind;
    } catch {}
  }
  return hostId && hostId !== 'local' ? 'remote' : 'local';
}

function logFailedWrite(log, kind, rpcClient, hostId, orcaBotId, err) {
  try {
    log(
      JSON.stringify({
        kind,
        host: writeHostKind(rpcClient, hostId, orcaBotId),
        reason: classifyWriteFailureReason(err),
      }),
    );
  } catch {}
}

function sendJson(res, status, data) {
  const payload =
    res.locale === 'ja' &&
    data &&
    typeof data === 'object' &&
    data.ok === false &&
    typeof data.error === 'string'
      ? {...data, error: localizeServerError('ja', data.error)}
      : data;
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', String(body.length));
  res.end(body);
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let total = 0;
    let failed = false;
    req.on('data', (chunk) => {
      if (failed) return;
      total += chunk.length;
      if (total > maxBytes) {
        failed = true;
        const error = new Error('Request is too large');
        error.code = 'too_large';
        rejectBody(error);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (failed) return;
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        rejectBody(new Error('The request body is not valid JSON'));
      }
    });
    req.on('error', (err) => {
      if (!failed) rejectBody(err);
    });
  });
}

function writeSecretFile(target, value) {
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  const tmp = `${target}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, target);
}

function writeSecretJson(dir, filename, value) {
  writeSecretFile(join(dir, filename), value);
}

function readSecretJson(dir, filename) {
  const target = join(dir, filename);
  if (!existsSync(target)) return null;
  try {
    return JSON.parse(readFileSync(target, 'utf8'));
  } catch {
    return null;
  }
}

function buildItemQuestionKey(item) {
  const hostPart = item.hostId || 'local';
  const rawToken = item.questionId || '';
  const qPart = rawToken
    ? String(rawToken)
    : createHash('sha256').update(String(item.question || ''), 'utf8').digest('hex').slice(0, 16);
  return `${hostPart}::${item.uid}::${qPart}`;
}

/** Previous notification key format, used only to avoid re-notifying items without a questionId. */
function buildPreviousQuestionKey(item) {
  const hostPart = item.hostId || 'local';
  const rawToken = item.questionId || item.othersEventNum || '';
  const qPart = rawToken
    ? String(rawToken)
    : createHash('sha256').update(String(item.question || ''), 'utf8').digest('hex').slice(0, 16);
  return `${hostPart}::${item.uid}::${qPart}`;
}

/** Every connected host, including hosts with no waiting items. */
function connectedHosts(bots, items) {
  return new Set([...Object.values(bots || {}), ...items].map((entry) => entry.hostId || 'local'));
}

function buildLegacyQuestionKey(item) {
  const rawToken = item.questionId || item.othersEventNum || '';
  return `${item.uid}::${rawToken}`;
}

function isItemDeferred(deferredMap, item) {
  const entry = deferredMap[item.uid];
  if (!entry || typeof entry !== 'object') return false;
  if (!entry.questionKey) return true;
  return (
    entry.questionKey === buildItemQuestionKey(item) ||
    entry.questionKey === buildPreviousQuestionKey(item) ||
    entry.questionKey === buildLegacyQuestionKey(item)
  );
}

function isBotFailed(failedBots, botId, profile) {
  if (!Array.isArray(failedBots) || failedBots.length === 0) return false;
  const names = [botId, profile?.name, profile?.id].filter(
    (name) => typeof name === 'string' && name.length > 0,
  );
  const hostNames = [profile?.hostName, profile?.hostId].filter(
    (name) => typeof name === 'string' && name.length > 0,
  );
  for (const label of failedBots) {
    if (typeof label !== 'string') continue;
    for (const name of names) {
      if (label === name) return true;
      if (label.startsWith(`${name} (`) && label.endsWith(')')) {
        const labelHost = label.slice(name.length + 2, -1);
        if (hostNames.length === 0 || hostNames.includes(labelHost)) return true;
      }
    }
  }
  return false;
}

function hostHasFailedBot(hostId, bots, failedBots) {
  if (!Array.isArray(failedBots) || failedBots.length === 0) return false;
  for (const [botKey, profile] of Object.entries(bots || {})) {
    if ((profile?.hostId || 'local') !== hostId) continue;
    if (isBotFailed(failedBots, botKey, profile)) return true;
  }
  return false;
}

function isActiveRecordResponseSuccessful(record, bots, failedBots, offlineHosts) {
  const match = Object.entries(bots || {}).find(
    ([botKey, profile]) =>
      botKey === record.botId ||
      (record.botName && profile?.name === record.botName) ||
      profile?.id === record.botId,
  );
  if (!match) return false;
  const [botKey, profile] = match;
  if (record.hostId && (profile?.hostId || 'local') !== record.hostId) return false;
  const hostNames = [profile?.hostId, profile?.hostName].filter(
    (name) => typeof name === 'string' && name.length > 0,
  );
  if (Array.isArray(offlineHosts) && offlineHosts.some((name) => hostNames.includes(name))) {
    return false;
  }
  return !isBotFailed(failedBots, botKey, profile);
}

function limitNotifiedKeys(keys, protectedKeys) {
  const unique = Array.from(new Set(keys.filter((key) => typeof key === 'string' && key)));
  if (unique.length <= MAX_NOTIFIED_KEYS) return unique;
  const protectedSet = new Set(protectedKeys);
  const keptProtected = unique.filter((key) => protectedSet.has(key));
  const unprotected = unique.filter((key) => !protectedSet.has(key));
  const room = Math.max(0, MAX_NOTIFIED_KEYS - keptProtected.length);
  const keptSet = new Set([...keptProtected, ...unprotected.slice(-room)]);
  return unique.filter((key) => keptSet.has(key));
}

function readStoredVapidKey(stateDir, vapidKeyFile) {
  if (vapidKeyFile) {
    if (!existsSync(vapidKeyFile)) return null;
    try {
      return JSON.parse(readFileSync(vapidKeyFile, 'utf8'));
    } catch {
      return null;
    }
  }
  return readSecretJson(stateDir, 'push-vapid.json');
}

function createPushCoordinator({
  stateDir,
  rpcClient,
  pushSender,
  pushSubject = DEFAULT_PUSH_SUBJECT,
  loadDeferredMap,
  vapidKeyFile,
}) {
  let vapid = null;
  let scanning = false;
  let generation = 0;
  const protectedKeys = new Set();

  function ensureVapid() {
    if (vapid) return vapid;
    const saved = readStoredVapidKey(stateDir, vapidKeyFile);
    if (saved?.privateKey) {
      try {
        vapid = loadVapidKeyPair(saved.privateKey);
        return vapid;
      } catch {}
    }
    vapid = generateVapidKeyPair();
    const next = { privateKey: vapid.pem };
    if (vapidKeyFile) writeSecretFile(vapidKeyFile, next);
    else writeSecretJson(stateDir, 'push-vapid.json', next);
    return vapid;
  }

  function loadSubscriptions() {
    const data = readSecretJson(stateDir, 'push-subscriptions.json');
    return Array.isArray(data?.subscriptions) ? data.subscriptions : [];
  }

  function saveSubscriptions(list) {
    writeSecretJson(stateDir, 'push-subscriptions.json', {
      subscriptions: list.slice(-MAX_SUBSCRIPTIONS),
    });
  }

  function loadNotified() {
    const data = readSecretJson(stateDir, 'push-notified.json');
    const empty = {seededHosts: [], keys: [], activeMap: new Map(), handledUids: new Set()};
    if (!data || !Array.isArray(data.keys)) return empty;
    let seededHosts = [];
    if (Array.isArray(data.seededHosts)) seededHosts = data.seededHosts;
    else if (data.seeded === true) seededHosts = ['local'];
    const activeMap = new Map();
    if (Array.isArray(data.activeUids)) {
      for (const entry of data.activeUids) {
        if (typeof entry === 'string' && entry) {
          activeMap.set(entry, {uid: entry});
          continue;
        }
        if (!entry || typeof entry !== 'object' || typeof entry.uid !== 'string' || !entry.uid) {
          continue;
        }
        activeMap.set(entry.uid, {
          uid: entry.uid,
          ...(typeof entry.hostId === 'string' ? {hostId: entry.hostId} : {}),
          ...(typeof entry.hostName === 'string' ? {hostName: entry.hostName} : {}),
          ...(typeof entry.botId === 'string' ? {botId: entry.botId} : {}),
          ...(typeof entry.botName === 'string' ? {botName: entry.botName} : {}),
          ...(typeof entry.key === 'string' ? {key: entry.key} : {}),
        });
      }
    }
    const handledUids = new Set(
      Array.isArray(data.handledUids)
        ? data.handledUids.filter((uid) => typeof uid === 'string' && uid)
        : [],
    );
    return {
      seededHosts,
      keys: data.keys.filter((key) => typeof key === 'string' && key),
      activeMap,
      handledUids,
    };
  }

  function saveNotified(notified) {
    const keysToProtect = new Set([
      ...protectedKeys,
      ...Array.from(notified.activeMap.values())
        .map((record) => record.key)
        .filter((key) => typeof key === 'string' && key),
    ]);
    writeSecretJson(stateDir, 'push-notified.json', {
      seeded: true,
      seededHosts: Array.from(new Set(notified.seededHosts)),
      keys: limitNotifiedKeys(notified.keys, keysToProtect),
      activeUids: Array.from(notified.activeMap.values()),
      handledUids: Array.from(notified.handledUids),
    });
  }

  async function deliverToSub(sub, payloadObj, {topic, ttl} = {}) {
    const payloadBytes = Buffer.from(JSON.stringify(payloadObj), 'utf8');
    if (typeof pushSender === 'function') {
      return pushSender(sub, payloadBytes, {
        ...(topic ? {topic} : {}),
        ...(ttl ? {ttl} : {}),
      });
    }
    const keyPair = ensureVapid();
    return sendWebPush(sub, payloadBytes, {
      privateKey: keyPair.privateKey,
      publicKeyB64: keyPair.publicKeyB64,
      subject: pushSubject,
      ...(topic ? {topic} : {}),
      ...(ttl ? {ttl} : {}),
    });
  }

  async function sendDismissToSubs(subs, uid, activeTags, goneEndpoints) {
    if (subs.length === 0) return;
    const payload = {type: 'dismiss', tag: `orca-bot-chat-${uid}`, activeTags};
    const options = {topic: pushTopicForUid(uid), ttl: '300'};
    for (const sub of subs) {
      if (goneEndpoints.has(sub.endpoint)) continue;
      const res = await deliverToSub(sub, payload, options);
      if (res === 'gone') goneEndpoints.add(sub.endpoint);
    }
  }

  async function seedExistingItemsIfNeeded() {
    const current = loadNotified();
    if (current.seededHosts.length > 0) return;
    try {
      const {bots, items} = await rpcClient.fetchAllInbox();
      const pending = (items || []).filter((it) => it.status === 'needs_you');
      for (const item of pending) {
        protectedKeys.add(buildItemQuestionKey(item));
      }
      const seen = new Set(current.keys);
      const keys = [...current.keys];
      for (const item of pending) {
        const key = buildItemQuestionKey(item);
        if (seen.has(key)) continue;
        seen.add(key);
        keys.push(key);
      }
      saveNotified({
        seededHosts: ['local', ...connectedHosts(bots, pending)],
        keys,
        activeMap: current.activeMap,
        handledUids: current.handledUids,
      });
    } catch {}
  }

  async function subscribe(rawData, locale = 'en') {
    const sub = validateSubscription(rawData);
    await seedExistingItemsIfNeeded();
    const list = loadSubscriptions().filter((s) => s.endpoint !== sub.endpoint);
    list.push({ ...sub, lang: normalizeLocale(locale) ?? 'en', createdAt: Date.now() });
    saveSubscriptions(list);
  }

  function unsubscribe(rawData) {
    const endpoint = validateEndpoint(rawData?.endpoint);
    const list = loadSubscriptions().filter((s) => s.endpoint !== endpoint);
    saveSubscriptions(list);
  }

  function isSubscribed(rawData, locale) {
    const endpoint = validateEndpoint(rawData?.endpoint);
    const list = loadSubscriptions();
    const index = list.findIndex((s) => s.endpoint === endpoint);
    if (index === -1) return false;
    const nextLang = normalizeLocale(locale);
    if (nextLang && list[index].lang !== nextLang) {
      const updated = list.slice();
      updated[index] = {...list[index], lang: nextLang};
      saveSubscriptions(updated);
    }
    return true;
  }

  async function sendTest(rawData, locale = 'en') {
    const endpoint = validateEndpoint(rawData?.endpoint);
    const list = loadSubscriptions();
    const target = list.find((s) => s.endpoint === endpoint);
    if (!target) {
      return { status: 404, ok: false, error: 'Subscription not found. Turn notifications on again.' };
    }
    const outcome = await deliverToSub(target, {
      ...testNotificationTexts(locale),
      tag: 'orca-bot-chat-test',
      url: '/',
    });
    if (outcome === 'gone') {
      saveSubscriptions(list.filter((s) => s.endpoint !== endpoint));
      return { status: 410, ok: false, error: 'The notification subscription expired. Turn notifications on again.' };
    }
    if (outcome !== 'ok') {
      return { status: 502, ok: false, error: 'Could not send the test notification' };
    }
    return { status: 200, ok: true };
  }

  async function scanOnce() {
    if (scanning) return;
    scanning = true;
    try {
      const scanGeneration = generation;
      const subs = loadSubscriptions();
      const notified = loadNotified();
      const {bots, items, failedBots = [], offlineHosts = []} = await rpcClient.fetchAllInbox(
        undefined,
        {fresh: true},
      );
      if (scanGeneration !== generation) return;

      const nowMs = Date.now();
      const deferredMap = loadDeferredMap();
      const allNeedsYou = (items || []).filter((it) => it.status === 'needs_you');
      for (const item of allNeedsYou) {
        protectedKeys.add(buildItemQuestionKey(item));
      }
      const pending = allNeedsYou.filter(
        (it) => !(Number(it.snoozedUntil) > nowMs) && !isItemDeferred(deferredMap, it),
      );

      const seededHostSet = new Set(notified.seededHosts);
      const seenSet = new Set(notified.keys);
      const nextKeys = [...notified.keys];
      const activeMap = new Map(notified.activeMap);
      const handledUids = new Set(notified.handledUids);
      const goneEndpoints = new Set();
      let stateChanged = false;

      const addKey = (key) => {
        if (!key || seenSet.has(key)) return;
        seenSet.add(key);
        nextKeys.push(key);
        stateChanged = true;
      };
      const saveState = () => {
        saveNotified({
          seededHosts: Array.from(seededHostSet),
          keys: nextKeys,
          activeMap,
          handledUids,
        });
        stateChanged = false;
      };

      const presentHosts = connectedHosts(bots, allNeedsYou);
      if (seededHostSet.size === 0) presentHosts.add('local');
      for (const hostId of presentHosts) {
        if (seededHostSet.has(hostId)) continue;
        for (const item of allNeedsYou) {
          if ((item.hostId || 'local') === hostId) addKey(buildItemQuestionKey(item));
        }
        if (!hostHasFailedBot(hostId, bots, failedBots)) {
          seededHostSet.add(hostId);
          stateChanged = true;
        }
      }

      for (const item of allNeedsYou) {
        const key = buildItemQuestionKey(item);
        if (seenSet.has(key)) continue;
        if (
          seenSet.has(buildPreviousQuestionKey(item)) ||
          seenSet.has(buildLegacyQuestionKey(item))
        ) {
          addKey(key);
        }
      }

      if (failedBots.length === 0 && offlineHosts.length === 0) {
        const presentUids = new Set(allNeedsYou.map((item) => item.uid));
        for (const uid of Array.from(handledUids)) {
          if (!presentUids.has(uid)) {
            handledUids.delete(uid);
            stateChanged = true;
          }
        }
      }

      const eligibleByUid = new Map(pending.map((item) => [item.uid, item]));
      const dismissedUids = [];
      for (const [uid, record] of Array.from(activeMap.entries())) {
        if (eligibleByUid.has(uid)) continue;
        if (!isActiveRecordResponseSuccessful(record, bots, failedBots, offlineHosts)) continue;
        activeMap.delete(uid);
        dismissedUids.push(uid);
        stateChanged = true;
      }
      if (stateChanged) saveState();

      if (dismissedUids.length > 0) {
        const activeTags = Array.from(activeMap.keys()).map((uid) => `orca-bot-chat-${uid}`);
        for (const uid of dismissedUids) {
          await sendDismissToSubs(subs, uid, activeTags, goneEndpoints);
        }
      }
      if (goneEndpoints.size > 0) {
        saveSubscriptions(subs.filter((sub) => !goneEndpoints.has(sub.endpoint)));
      }
      if (generation !== scanGeneration) return;

      for (const item of pending) {
        const key = buildItemQuestionKey(item);
        const previousKey = buildPreviousQuestionKey(item);
        const legacyKey = buildLegacyQuestionKey(item);
        if (seenSet.has(key) || seenSet.has(legacyKey) || handledUids.has(item.uid)) continue;

        if (subs.length === 0) {
          addKey(key);
          continue;
        }

        const botProfile = bots?.[item.botId];
        const botName = botProfile?.name || item.botId;
        const rawAvatar = botProfile?.avatarUrl;
        const pushIcon = typeof rawAvatar === 'string' ? rawAvatar.replace(/^\.\//, '/') : undefined;
        const hostId = item.hostId || botProfile?.hostId || 'local';
        const basePayload = {
          body: item.question,
          tag: `orca-bot-chat-${item.uid}`,
          url: `/?uid=${encodeURIComponent(item.uid)}`,
          hostId,
          botId: item.botId,
          ...(pushIcon ? {icon: pushIcon} : {}),
        };
        const options = {topic: pushTopicForUid(item.uid)};

        let deliveredAny = false;
        for (const sub of subs) {
          if (goneEndpoints.has(sub.endpoint)) continue;
          const payload = {
            title: replyWaitingTitle(sub.lang === 'ja' ? 'ja' : 'en', botName),
            ...basePayload,
          };
          const res = await deliverToSub(sub, payload, options);
          if (res === 'ok') deliveredAny = true;
          else if (res === 'gone') goneEndpoints.add(sub.endpoint);
        }
        const allGone = subs.every((sub) => goneEndpoints.has(sub.endpoint));
        const activeRecord = {
          uid: item.uid,
          hostId,
          hostName: item.hostName || botProfile?.hostName,
          botId: item.botId,
          botName,
          key,
        };

        if (generation !== scanGeneration) {
          if (deliveredAny || allGone) {
            const latest = loadNotified();
            const latestHandled =
              latest.handledUids.has(item.uid) ||
              latest.keys.includes(key) ||
              latest.keys.includes(previousKey) ||
              latest.keys.includes(legacyKey) ||
              isItemDeferred(loadDeferredMap(), item);
            if (deliveredAny && latestHandled) {
              latest.activeMap.delete(item.uid);
              if (!latest.keys.includes(key)) latest.keys.push(key);
              saveNotified(latest);
              const activeTags = Array.from(latest.activeMap.keys()).map(
                (activeUid) => `orca-bot-chat-${activeUid}`,
              );
              await sendDismissToSubs(subs, item.uid, activeTags, goneEndpoints);
            } else if (!latest.keys.includes(key)) {
              latest.keys.push(key);
              if (deliveredAny) latest.activeMap.set(item.uid, activeRecord);
              saveNotified(latest);
            }
          }
          if (goneEndpoints.size > 0) {
            saveSubscriptions(subs.filter((sub) => !goneEndpoints.has(sub.endpoint)));
          }
          return;
        }

        if (deliveredAny || allGone) {
          addKey(key);
          if (deliveredAny) {
            activeMap.set(item.uid, activeRecord);
            stateChanged = true;
          }
          saveState();
        }
      }

      if (stateChanged) saveState();
      if (goneEndpoints.size > 0) {
        saveSubscriptions(subs.filter((sub) => !goneEndpoints.has(sub.endpoint)));
      }
    } finally {
      scanning = false;
    }
  }

  async function markHandled({uid, keys = [], dismiss = false} = {}) {
    generation += 1;
    const notified = loadNotified();
    const candidateKeys = new Set(keys.filter((key) => typeof key === 'string' && key.length > 0));
    const activeRecord = notified.activeMap.get(uid);
    if (candidateKeys.size === 0 && activeRecord?.key) {
      candidateKeys.add(activeRecord.key);
    }
    let changed = false;
    for (const key of candidateKeys) {
      if (notified.keys.includes(key)) continue;
      notified.keys.push(key);
      changed = true;
    }
    if (candidateKeys.size === 0 && uid) {
      if (!notified.handledUids.has(uid)) {
        notified.handledUids.add(uid);
        changed = true;
      }
    }
    let shouldDismiss = false;
    if (dismiss && activeRecord) {
      notified.activeMap.delete(uid);
      shouldDismiss = true;
      changed = true;
    }
    if (changed) saveNotified(notified);
    if (shouldDismiss) {
      const subs = loadSubscriptions();
      if (subs.length > 0) {
        const goneEndpoints = new Set();
        const activeTags = Array.from(notified.activeMap.keys()).map(
          (activeUid) => `orca-bot-chat-${activeUid}`,
        );
        await sendDismissToSubs(subs, uid, activeTags, goneEndpoints);
        if (goneEndpoints.size > 0) {
          saveSubscriptions(subs.filter((sub) => !goneEndpoints.has(sub.endpoint)));
        }
      }
    }
  }

  return {
    publicKey: () => ensureVapid().publicKeyB64,
    subscribe,
    unsubscribe,
    isSubscribed,
    sendTest,
    scanOnce,
    markHandled,
  };
}

export function extractVisualDirectives(rawText) {
  const visuals = [];
  const lines = String(rawText ?? '').split('\n');
  const kept = [];
  for (const line of lines) {
    const m = line.trim().match(/^::orca-visual\{([^}]+)\}$/);
    if (!m) {
      kept.push(line);
      continue;
    }
    const attrs = m[1];
    const fileMatch = attrs.match(/file="([a-zA-Z0-9._-]+\.html)"/);
    if (!fileMatch) {
      kept.push(line);
      continue;
    }
    const titleMatch = attrs.match(/title="([^"]+)"/);
    visuals.push({
      file: fileMatch[1],
      title: titleMatch ? titleMatch[1] : fileMatch[1],
    });
  }
  return {
    cleanText: kept.join('\n').trim(),
    visuals,
  };
}

function summarizeAgentMailItem(body, rawText) {
  const text = String(rawText || '');
  const fromMatch = text.match(/^\s*────\s*From:\s*([^\n─]+?)\s*────/m);
  const subjMatch = text.match(/^\s*Subject:\s*(.+)$/m);
  const eventMatch = text.match(/^\s*\[Orca event:\s*([^\]]+)\]/m);
  let sender = '';
  if (fromMatch) {
    sender = fromMatch[1]
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\[HIGH\]/gi, '')
      .trim();
    if (/^ORCA:ITEMS$/i.test(sender)) sender = 'Items';
    else if (/^STRUCTWORKER_/i.test(sender)) sender = 'Worker';
    else if (/^ORCA_SESSION_ID:/i.test(sender)) sender = 'Bot';
  } else if (Array.isArray(body?.from?.senders) && body.from.senders[0]?.label) {
    sender = String(body.from.senders[0].label);
  }
  if (eventMatch) {
    return eventMatch[1].trim();
  }
  if (subjMatch) {
    const subj = subjMatch[1].trim();
    return sender ? `${sender} · ${subj}` : subj;
  }
  const cleaned = stripOrcaSystemEnvelope(text).replace(/\s+/g, ' ').trim();
  const short = cleaned.length > 72 ? `${cleaned.slice(0, 72)}…` : cleaned;
  return sender && short ? `${sender} · ${short}` : short || sender;
}

function isAgentOrSystemUserMessage(body, rawText) {
  if (body?.from && typeof body.from === 'object' && body.from.kind === 'agent') {
    return true;
  }
  if (body?.origin === 'automation' || body?.origin === 'bot-created') {
    return true;
  }
  const t = String(rawText || '');
  return /^\s*────\s*From:/m.test(t) || /^\s*\[Orca event:/m.test(t);
}

function extractFileAttachmentLines(
  rawText,
  registerAttachmentPath,
  {includeFileUrls = false} = {},
) {
  const files = [];
  const inlineImages = [];
  const keptLines = [];
  for (const line of String(rawText || '').split('\n')) {
    const m = line.trim().match(/^\[(?:Attachment|\u6DFB\u4ED8\u30D5\u30A1\u30A4\u30EB):\s*(.+?)\s*\(([^()]+)\)\]$/);
    if (m && m[1]) {
      const filePath = m[2]?.trim();
      const fileUrl =
        includeFileUrls && filePath && typeof registerAttachmentPath === 'function'
          ? registerAttachmentPath(filePath)
          : '';
      files.push({name: m[1].trim(), ...(fileUrl ? {url: fileUrl} : {})});
      continue;
    }
    const imgM = line.trim().match(/^\[Attachment:\s*image\/[a-zA-Z0-9.+_-]+\s*\(([^()]+)\)\]$/i);
    if (imgM && imgM[1] && typeof registerAttachmentPath === 'function') {
      const p = imgM[1].trim();
      const proxied = registerAttachmentPath(p);
      if (proxied) {
        inlineImages.push({ url: proxied, alt: basename(p.replace(/\\/g, '/')) || 'image' });
        continue;
      }
    }
    keptLines.push(line);
  }
  return {
    textWithoutFiles: keptLines.join('\n').trim(),
    files,
    inlineImages,
  };
}

function rewriteLocalMarkdownImages(rawText, registerAttachmentPath) {
  if (!rawText || typeof registerAttachmentPath !== 'function') return rawText;
  return String(rawText).replace(
    /!\[([^\]]*)\]\(((?:file:\/\/)?\/[^\s)]+\.(?:png|jpe?g|gif|webp|svg|bmp|ico))\)/gi,
    (full, alt, rawTarget) => {
      const fsPath = rawTarget.startsWith('file://')
        ? decodeURIComponent(rawTarget.slice('file://'.length))
        : rawTarget;
      const proxied = registerAttachmentPath(fsPath);
      if (!proxied) return full;
      return `![${alt || basename(fsPath) || 'image'}](${proxied})`;
    },
  );
}

function truncateStepDetail(value, maxLen = 110) {
  const clean = String(value || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

function summarizeToolStepDetail(input) {
  if (!input || typeof input !== 'object') return '';
  const summary = input.description || input.toolSummary || input.Description;
  if (typeof summary === 'string' && summary.trim()) {
    return truncateStepDetail(summary);
  }
  const rawPath = input.Path || input.file_path || input.path || input.ScriptPath;
  if (typeof rawPath === 'string' && rawPath.trim()) {
    return truncateStepDetail(basename(rawPath.replace(/\\/g, '/')) || rawPath);
  }
  const rawCmd = input.command || input.CommandLine || input.query || input.url || input.Prompt;
  if (typeof rawCmd === 'string' && rawCmd.trim()) {
    const firstLine = rawCmd.trim().split('\n')[0] || '';
    return truncateStepDetail(firstLine, 96);
  }
  return '';
}

function extractBlocksImages(blocks, registerAttachmentPath) {
  const images = [];
  for (const b of blocks) {
    if (!b || b.type !== 'image-ref') continue;
    if (typeof b.url === 'string' && b.url.startsWith('data:image/')) {
      images.push({ url: b.url, alt: typeof b.alt === 'string' && b.alt ? b.alt : 'image' });
    } else if (typeof b.path === 'string' && b.path && typeof registerAttachmentPath === 'function') {
      const proxiedUrl = registerAttachmentPath(b.path);
      if (proxiedUrl) {
        const alt =
          typeof b.alt === 'string' && b.alt
            ? b.alt
            : basename(b.path.replace(/\\/g, '/')) || 'image';
        images.push({ url: proxiedUrl, alt });
      }
    }
  }
  return images;
}

export function normalizeChatThreadItems(
  rawItems,
  { registerAttachmentPath, queuedMessages } = {},
) {
  const entries = [];
  let pendingTools = [];
  let pendingSteps = [];
  let pendingActivityCount = 0;
  let activityStartId = '';

  const flushActivity = () => {
    if (pendingActivityCount === 0) return;
    entries.push({
      id: `act-${activityStartId}`,
      kind: 'activity',
      count: pendingActivityCount,
      tools: Array.from(new Set(pendingTools)).slice(0, 5),
      ...(pendingSteps.length > 0 ? { steps: pendingSteps } : {}),
    });
    pendingTools = [];
    pendingSteps = [];
    pendingActivityCount = 0;
    activityStartId = '';
  };

  for (const item of rawItems ?? []) {
    const body = item?.body;
    if (!body || typeof body !== 'object') continue;
    const itemId = String(item.itemId || `it-${entries.length}`);
    const rawObservedAt = Number(item?.observedAt);
    const observedAt =
      Number.isFinite(rawObservedAt) && rawObservedAt > 0 ? rawObservedAt : undefined;

    if (
      body.kind === 'tool-call' ||
      body.kind === 'diff' ||
      (body.kind === 'message' && body.role === 'reasoning')
    ) {
      if (!activityStartId) activityStartId = itemId;
      pendingActivityCount += 1;
      if (body.kind === 'tool-call') {
        const toolName = typeof body.name === 'string' && body.name ? body.name : 'tool';
        pendingTools.push(toolName);
        if (pendingSteps.length < 24) {
          pendingSteps.push({
            kind: 'tool',
            label: toolName,
            detail: summarizeToolStepDetail(body.input),
          });
        }
      } else if (body.kind === 'diff') {
        const rawDiffPath = typeof body.path === 'string' ? body.path : '';
        if (pendingSteps.length < 24) {
          pendingSteps.push({
            kind: 'diff',
            label: 'diff',
            detail: truncateStepDetail(
              basename(rawDiffPath.replace(/\\/g, '/')) || rawDiffPath,
            ),
          });
        }
      } else if (pendingSteps.length < 24) {
        const rBlocks = Array.isArray(body.blocks) ? body.blocks : [];
        const rText = rBlocks
          .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
          .map((b) => b.text)
          .join(' ')
          .trim();
        if (rText) {
          pendingSteps.push({
            kind: 'thought',
            label: 'Thinking',
            detail: truncateStepDetail(rText, 120),
          });
        }
      }
      continue;
    }

    if (body.kind === 'message' && (body.role === 'user' || body.role === 'assistant')) {
      const blocks = Array.isArray(body.blocks) ? body.blocks : [];
      const joined = blocks
        .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text)
        .join('\n')
        .trim();
      const images = extractBlocksImages(blocks, registerAttachmentPath);

      if (body.role === 'user') {
        if (isAgentOrSystemUserMessage(body, joined)) {
          const summary = summarizeAgentMailItem(body, joined);
          if (!summary) continue;
          flushActivity();
          entries.push({
            id: itemId,
            kind: 'mail',
            summary,
            ...(observedAt !== undefined ? {observedAt} : {}),
          });
          continue;
        }
        const rawCleaned = stripOrcaSystemEnvelope(joined);
        const { textWithoutFiles, files, inlineImages } = extractFileAttachmentLines(
          rawCleaned,
          registerAttachmentPath,
        );
        const finalUserText = rewriteLocalMarkdownImages(textWithoutFiles, registerAttachmentPath);
        const allUserImages = [...images, ...inlineImages];
        if (!finalUserText && allUserImages.length === 0 && files.length === 0) continue;
        flushActivity();
        entries.push({
          id: itemId,
          kind: 'message',
          role: 'user',
          text: finalUserText,
          visuals: [],
          ...(allUserImages.length > 0 ? { images: allUserImages } : {}),
          ...(files.length > 0 ? { files } : {}),
          ...(observedAt !== undefined ? {observedAt} : {}),
        });
      } else {
        if ((!joined || joined === 'NO_REPLY') && images.length === 0) continue;
        const { cleanText, visuals } = extractVisualDirectives(joined === 'NO_REPLY' ? '' : joined);
        const rewrittenText = rewriteLocalMarkdownImages(cleanText, registerAttachmentPath);
        if (!rewrittenText && visuals.length === 0 && images.length === 0) continue;
        flushActivity();
        entries.push({
          id: itemId,
          kind: 'message',
          role: 'assistant',
          text: rewrittenText,
          visuals,
          ...(images.length > 0 ? { images } : {}),
          ...(observedAt !== undefined ? {observedAt} : {}),
        });
      }
    }
  }

  flushActivity();

  if (Array.isArray(queuedMessages)) {
    queuedMessages.forEach((qm, idx) => {
      if (!qm || typeof qm !== 'object') return;
      if (qm.state === 'withdrawn' || qm.state === 'dispatched') return;
      const qBody = qm.body;
      const blocks = Array.isArray(qBody?.blocks) ? qBody.blocks : [];
      const joined = blocks
        .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text)
        .join('\n')
        .trim();
      const images = extractBlocksImages(blocks, registerAttachmentPath);
      const rawCleaned = stripOrcaSystemEnvelope(joined);
      const { textWithoutFiles, files, inlineImages } = extractFileAttachmentLines(
        rawCleaned,
        registerAttachmentPath,
        {includeFileUrls: true},
      );
      const finalUserText = rewriteLocalMarkdownImages(textWithoutFiles, registerAttachmentPath);
      const allUserImages = [...images, ...inlineImages];
      if (!finalUserText && allUserImages.length === 0 && files.length === 0) return;
      const queuedMessageId =
        typeof qm.messageId === 'string' && qm.messageId.trim() ? qm.messageId.trim() : undefined;
      const rawReturned = qm.returnedReason ?? qm.returnedRejection;
      const returnedReason =
        typeof rawReturned === 'string'
          ? rawReturned
          : rawReturned && typeof rawReturned === 'object'
            ? typeof rawReturned.message === 'string'
              ? rawReturned.message
              : typeof rawReturned.code === 'string'
                ? rawReturned.code
                : ''
            : '';
      entries.push({
        id: `queued-${String(qm.messageId || idx)}`,
        ...(queuedMessageId ? { queuedMessageId } : {}),
        kind: 'message',
        role: 'user',
        queued: true,
        ...(typeof qm.state === 'string' && qm.state ? { queuedState: qm.state } : {}),
        ...(returnedReason ? { returnedReason } : {}),
        text: finalUserText,
        visuals: [],
        ...(allUserImages.length > 0 ? { images: allUserImages } : {}),
        ...(files.length > 0 ? { files } : {}),
      });
    });
  }

  return entries;
}

function isAssistantMessageEntry(entry) {
  return (
    entry?.kind === 'message' &&
    entry.role === 'assistant' &&
    typeof entry.id === 'string' &&
    entry.id.length > 0
  );
}

function isUserMessageEntry(entry) {
  return entry?.kind === 'message' && entry.role === 'user';
}

function computeFirstUnreadEntryId(entries, previousSeenEntryId, unreadHint, acknowledgedAt = 0) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const firstAssistantAfter = (startIndex) => {
    for (let i = startIndex + 1; i < entries.length; i += 1) {
      if (isAssistantMessageEntry(entries[i])) return entries[i].id;
    }
    return null;
  };
  const hasAssistantObservedAt = entries.some(
    (entry) =>
      isAssistantMessageEntry(entry) &&
      typeof entry.observedAt === 'number' &&
      Number.isFinite(entry.observedAt),
  );
  if (Number.isFinite(acknowledgedAt) && acknowledgedAt > 0 && hasAssistantObservedAt) {
    for (const entry of entries) {
      if (!isAssistantMessageEntry(entry)) continue;
      if (
        typeof entry.observedAt === 'number' &&
        Number.isFinite(entry.observedAt) &&
        entry.observedAt > acknowledgedAt
      ) {
        return entry.id;
      }
    }
    return null;
  }
  if (previousSeenEntryId) {
    const seenIndex = entries.findIndex((entry) => entry.id === previousSeenEntryId);
    if (seenIndex !== -1) return firstAssistantAfter(seenIndex);
  }
  if (!unreadHint) return null;
  let lastBoundaryIndex = -1;
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (isUserMessageEntry(entries[i]) || entries[i]?.kind === 'mail') {
      lastBoundaryIndex = i;
      break;
    }
  }
  if (lastBoundaryIndex !== -1) return firstAssistantAfter(lastBoundaryIndex);
  let lastAssistantIndex = -1;
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (isAssistantMessageEntry(entries[i])) {
      lastAssistantIndex = i;
      break;
    }
  }
  if (lastAssistantIndex === -1) return null;
  let runStart = lastAssistantIndex;
  while (runStart > 0 && isAssistantMessageEntry(entries[runStart - 1])) {
    runStart -= 1;
  }
  return entries[runStart].id;
}

function injectVisualPointerBridge(html, frameId) {
  const id = String(frameId || '');
  if (!id) return html;
  const safeId = JSON.stringify(id);
  const script = `<script>(function(){
    var id = ${safeId};
    if (!id) return;
    var active = null, startX = 0, startY = 0, suppressClick = false;
    function scrollableX(el) {
      for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth + 2) {
          var ox = getComputedStyle(n).overflowX;
          if (ox === 'auto' || ox === 'scroll') return true;
        }
      }
      var se = document.scrollingElement || document.documentElement;
      if (se && se.scrollWidth > se.clientWidth + 2) {
        var sox = getComputedStyle(se).overflowX;
        if (sox === 'auto' || sox === 'scroll') return true;
      }
      return false;
    }
    function excluded(el) {
      if (!el || typeof el.closest !== 'function') return false;
      if (el.closest('textarea, input, select')) return true;
      if (el.closest('[contenteditable]:not([contenteditable="false"])')) return true;
      return scrollableX(el);
    }
    function send(phase, pid, e) {
      if (!e) return;
      var x = typeof e.clientX === 'number' ? e.clientX : 0;
      var y = typeof e.clientY === 'number' ? e.clientY : 0;
      var screenX = typeof e.screenX === 'number' ? e.screenX : x;
      var screenY = typeof e.screenY === 'number' ? e.screenY : y;
      try {
        parent.postMessage({__orcaVisualPointer: {id: id, phase: phase, pointerId: pid, x: x, y: y, sx: screenX, sy: screenY}}, '*');
      } catch (err) {}
    }
    function markHorizontalMove(x, y) {
      if (suppressClick) return;
      var dx = x - startX;
      var dy = y - startY;
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) suppressClick = true;
    }
    function start(pid, e) {
      if (active !== null) return;
      if (excluded(e.target)) return;
      active = pid;
      startX = typeof e.clientX === 'number' ? e.clientX : 0;
      startY = typeof e.clientY === 'number' ? e.clientY : 0;
      try {
        var t = e.target;
        if (t && typeof t.setPointerCapture === 'function') t.setPointerCapture(pid);
      } catch (err) {}
      send('down', pid, e);
    }
    function move(pid, e) {
      if (active !== pid) return;
      markHorizontalMove(typeof e.clientX === 'number' ? e.clientX : 0, typeof e.clientY === 'number' ? e.clientY : 0);
      send('move', pid, e);
    }
    function end(pid, phase, e) {
      if (active !== pid) return;
      active = null;
      send(phase, pid, e);
    }
    if (window.PointerEvent) {
      document.addEventListener('pointerdown', function(e) {
        suppressClick = false;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        start(e.pointerId, e);
      }, true);
      document.addEventListener('pointermove', function(e) { move(e.pointerId, e); }, true);
      document.addEventListener('pointerup', function(e) { end(e.pointerId, 'up', e); }, true);
      document.addEventListener('pointercancel', function(e) { end(e.pointerId, 'cancel', e); }, true);
    } else {
      var touching = false;
      document.addEventListener('touchstart', function(e) {
        suppressClick = false;
        if (touching || e.touches.length !== 1) return;
        if (excluded(e.target)) return;
        touching = true;
        active = 'touch';
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        send('down', 'touch', e.touches[0]);
      }, {capture: true, passive: true});
      document.addEventListener('touchmove', function(e) {
        if (!touching || e.touches.length !== 1) return;
        markHorizontalMove(e.touches[0].clientX, e.touches[0].clientY);
        send('move', 'touch', e.touches[0]);
      }, {capture: true, passive: true});
      document.addEventListener('touchend', function(e) {
        if (!touching || e.changedTouches.length === 0) return;
        touching = false;
        active = null;
        send('up', 'touch', e.changedTouches[0]);
      }, true);
      document.addEventListener('touchcancel', function(e) {
        if (!touching || e.changedTouches.length === 0) return;
        touching = false;
        active = null;
        send('cancel', 'touch', e.changedTouches[0]);
      }, true);
    }
    document.addEventListener('click', function(e) {
      if (!suppressClick) return;
      suppressClick = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
  })();</script>`;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}${script}`);
  }
  return `${script}${html}`;
}

export function createInboxHttpServer({
  distDir,
  stateDir,
  publicOrigin,
  checkAccess,
  rpcClient,
  sqlitePath,
  expectedUserVersion = 8,
  pushSender,
  usageCollector,
  usagePushStore,
  linkIconLoader,
  pushCoordinator,
  deferredStore,
  vapidKeyFile,
  attachmentsRootDir,
  demo = false,
  log = (line) => console.log(line),
}) {
  const resolvedDist = realpathSync(resolve(distDir));
  const resolvedStateDir = resolve(stateDir || join(homedir(), '.local', 'state', 'orca-bot-chat'));
  const itemAttachmentsRoot = attachmentsRootDir || defaultItemAttachmentsRoot();
  let latestImagePaths = new Map();
  let latestFilePaths = new Map();
  let latestAvatarPaths = new Map();
  let latestRemoteAvatars = new Map();
  const knownBotNames = new Set();
  const remoteAvatarMemCache = new Map();
  const linkIcons = linkIconLoader || createLinkIconLoader();
  const chatAttachmentTokens = new Map();
  const lastSeenEntryByChat = new Map();
  let avatarHydratePromise = null;
  let lastAvatarHydrateAt = 0;

  function computeBytesEtag(buf) {
    return `"${createHash('sha256').update(buf).digest('hex').slice(0, 20)}"`;
  }

  function matchesIfNoneMatch(req, etag) {
    const raw = String(req.headers['if-none-match'] || '').trim();
    if (!raw) return false;
    if (raw === '*') return true;
    return raw
      .split(',')
      .map((part) => part.trim().replace(/^W\//i, ''))
      .includes(etag);
  }

  const staticFileCache = new Map();

  function loadStaticEntry(real, stat) {
    const cached = staticFileCache.get(real);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached;
    const bytes = readFileSync(real);
    const entry = {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      bytes,
      etag: computeBytesEtag(bytes),
      compressed: new Map(),
    };
    staticFileCache.set(real, entry);
    return entry;
  }

  function compressedVariant(entry, encoding) {
    let pending = entry.compressed.get(encoding);
    if (!pending) {
      pending =
        encoding === 'br'
          ? brotliCompressAsync(entry.bytes, {
              params: { [zlibConstants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY },
            })
          : gzipAsync(entry.bytes);
      pending = pending.catch((error) => {
        entry.compressed.delete(encoding);
        throw error;
      });
      entry.compressed.set(encoding, pending);
    }
    return pending;
  }

  function variantEtag(etag, encoding) {
    return encoding ? `${etag.slice(0, -1)}-${encoding}"` : etag;
  }

  function mergeHydratedAvatars(result) {
    if (result?.bots && typeof result.bots === 'object') {
      for (const name of Object.keys(result.bots)) {
        knownBotNames.add(name);
      }
    }
    if (Array.isArray(result?.groups)) {
      for (const group of result.groups) {
        if (group?.botId) knownBotNames.add(group.botId);
      }
    }
    if (result?.avatarPathsByBot instanceof Map) {
      for (const [k, v] of result.avatarPathsByBot) {
        latestAvatarPaths.set(k, v);
        knownBotNames.add(k);
      }
    }
    if (result?.remoteAvatarBots instanceof Map) {
      for (const [k, v] of result.remoteAvatarBots) {
        latestRemoteAvatars.set(k, v);
        knownBotNames.add(k);
      }
    }
    lastAvatarHydrateAt = Date.now();
  }

  async function ensureAvatarHydrated(botName) {
    if (latestAvatarPaths.has(botName) || latestRemoteAvatars.has(botName)) return;
    if (knownBotNames.has(botName)) return;
    if (!avatarHydratePromise && Date.now() - lastAvatarHydrateAt < 5000) return;
    if (!avatarHydratePromise) {
      avatarHydratePromise = (async () => {
        try {
          const fresh = await rpcClient.fetchAllInbox();
          mergeHydratedAvatars(fresh);
        } catch {
          lastAvatarHydrateAt = Date.now();
        } finally {
          avatarHydratePromise = null;
        }
      })();
    }
    await avatarHydratePromise;
  }

  function registerChatAttachment(hostId, sessionId, filePath) {
    const token = createHash('sha256')
      .update(`${hostId}\0${sessionId}\0${filePath}`, 'utf8')
      .digest('hex')
      .slice(0, 24);
    if (!chatAttachmentTokens.has(token) && chatAttachmentTokens.size >= MAX_CHAT_ATTACHMENT_TOKENS) {
      const oldest = chatAttachmentTokens.keys().next().value;
      if (oldest) chatAttachmentTokens.delete(oldest);
    }
    chatAttachmentTokens.set(token, { hostId, sessionId, path: filePath });
    return `./api/chats/${encodeURIComponent(sessionId)}/attachment?host=${encodeURIComponent(hostId)}&token=${token}`;
  }

  function loadDeferredMap() {
    if (typeof deferredStore?.load === 'function') {
      const items = deferredStore.load();
      return items && typeof items === 'object' ? { ...items } : {};
    }
    const saved = readSecretJson(resolvedStateDir, 'deferred.json');
    if (!saved || typeof saved.items !== 'object' || saved.items === null) return {};
    return { ...saved.items };
  }

  function saveDeferredMap(itemsObj) {
    if (typeof deferredStore?.save === 'function') {
      deferredStore.save({ ...itemsObj });
      return;
    }
    writeSecretJson(resolvedStateDir, 'deferred.json', { items: itemsObj });
  }

  const push =
    pushCoordinator ||
    createPushCoordinator({
      stateDir: resolvedStateDir,
      rpcClient,
      pushSender,
      loadDeferredMap,
      vapidKeyFile,
    });
  const resolvedPushStore = usagePushStore || createUsagePushStore();
  const usagePushTimes = [];
  const collectUsage =
    typeof usageCollector === 'function'
      ? usageCollector
      : createUsageCollector({
          rpcClient,
          stateDir: resolvedStateDir,
          usagePushStore: resolvedPushStore,
        });

  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', CSP);

    const method = req.method || 'GET';
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const locale = requestLocale(url, req);
    res.locale = locale;

    if (url.pathname === '/healthz' && method === 'GET') {
      return sendJson(res, 200, { ok: true });
    }

    const gate = await checkAccess(req.rawHeaders, { remoteAddress: req.socket.remoteAddress });
    if (!gate.admitted) {
      const html = Buffer.from(renderDeniedPage(gate.deviceName, locale), 'utf8');
      res.statusCode = 403;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Length', String(html.length));
      res.end(method === 'HEAD' ? undefined : html);
      return;
    }

    if (method === 'POST') {
      const origin = String(req.headers.origin || '');
      const ctype = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (origin !== publicOrigin) {
        return sendJson(res, 403, { ok: false, error: 'Invalid request origin' });
      }
      if (ctype !== 'application/json') {
        return sendJson(res, 415, { ok: false, error: 'Content-Type must be application/json' });
      }
    }

    if (url.pathname === '/api/link-icon' && (method === 'GET' || method === 'HEAD')) {
      const iconUrl = url.searchParams.get('url');
      let icon = null;
      if (iconUrl) {
        try {
          icon = await linkIcons.getIcon(iconUrl);
        } catch {
          icon = null;
        }
      }
      if (!icon) {
        res.statusCode = 404;
        res.end();
        return;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', icon.contentType);
      res.setHeader('Content-Length', String(icon.data.length));
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      res.end(method === 'HEAD' ? undefined : icon.data);
      return;
    }

    if (url.pathname === '/api/inbox' && method === 'GET') {
      try {
        if (rpcClient.needsPairing?.()) {
          return sendJson(res, 200, {
            ok: true,
            mode: demo ? 'demo' : 'live',
            ...(demo ? {demo: true} : {}),
            needsPairing: true,
            bots: {},
            items: [],
            failedBots: [],
            offlineHosts: [],
          });
        }
        if (sqlitePath) {
          const ver = readSqliteUserVersion(sqlitePath);
          if (ver !== expectedUserVersion) {
            return sendJson(res, 503, {
              ok: false,
              code: 'db_version_changed',
              error: `The Orca database format changed (user_version=${ver}, expected ${expectedUserVersion}). Stopped for safety.`,
            });
          }
        }
        const {
          bots,
          items,
          failedBots = [],
          offlineHosts = [],
          imagePathsByUid,
          filePathsByUid,
          avatarPathsByBot,
          remoteAvatarBots,
        } = await rpcClient.fetchAllInbox(undefined, {
          fresh: url.searchParams.get('fresh') === '1',
          locale,
        });
        latestImagePaths = imagePathsByUid;
        latestFilePaths = filePathsByUid instanceof Map ? filePathsByUid : new Map();
        mergeHydratedAvatars({ bots, avatarPathsByBot, remoteAvatarBots });

        const deferredMap = loadDeferredMap();
        let deferredDirty = false;
        const activeUids = new Set();
        const decoratedItems = (items || []).map((item) => {
          if (item.status !== 'needs_you') return item;
          activeUids.add(item.uid);
          const qKey = buildItemQuestionKey(item);
          const defEntry = deferredMap[item.uid];
          if (defEntry && typeof defEntry === 'object') {
            if (isItemDeferred(deferredMap, item)) {
              return { ...item, questionKey: qKey, deferred: true };
            }
            delete deferredMap[item.uid];
            deferredDirty = true;
          }
          return { ...item, questionKey: qKey, deferred: false };
        });

        if (failedBots.length === 0 && offlineHosts.length === 0) {
          for (const savedUid of Object.keys(deferredMap)) {
            if (!activeUids.has(savedUid)) {
              delete deferredMap[savedUid];
              deferredDirty = true;
            }
          }
        }
        if (deferredDirty) {
          saveDeferredMap(deferredMap);
        }

        return sendJson(res, 200, {
          ok: true,
          mode: demo ? 'demo' : 'live',
          ...(demo ? { demo: true } : {}),
          deviceName: gate.device?.name ?? null,
          bots,
          items: decoratedItems,
          failedBots,
          offlineHosts,
        });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not load items from Orca',
        });
      }
    }

    if (url.pathname === '/api/push/config' && method === 'GET') {
      try {
        return sendJson(res, 200, { ok: true, publicKey: push.publicKey() });
      } catch {
        return sendJson(res, 500, { ok: false, error: 'Could not prepare the notification key' });
      }
    }

    if (url.pathname === '/api/push/subscribe' && method === 'POST') {
      try {
        const body = await readJsonBody(req);
        await push.subscribe(body, locale);
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not save the notification subscription',
        });
      }
    }

    if (url.pathname === '/api/push/unsubscribe' && method === 'POST') {
      try {
        const body = await readJsonBody(req);
        push.unsubscribe(body);
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not remove the notification subscription',
        });
      }
    }

    if (url.pathname === '/api/push/status' && method === 'POST') {
      try {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, subscribed: push.isSubscribed(body, locale) });
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not check the subscription status',
        });
      }
    }

    if (url.pathname === '/api/push/test' && method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const result = await push.sendTest(body, locale);
        return sendJson(res, result.status, { ok: result.ok, error: result.error });
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not send the test notification',
        });
      }
    }

    const botAvatarMatch = url.pathname.match(/^\/api\/bots\/([^/]+)\/avatar$/);
    if (botAvatarMatch && (method === 'GET' || method === 'HEAD')) {
      const botName = decodeURIComponent(botAvatarMatch[1]);
      await ensureAvatarHydrated(botName);
      const avatarPath = latestAvatarPaths.get(botName);
      if (avatarPath) {
        try {
          const data = readFileSync(avatarPath);
          const etag = computeBytesEtag(data);
          res.setHeader(
            'Cache-Control',
            'private, max-age=604800, stale-while-revalidate=2592000',
          );
          res.setHeader('ETag', etag);
          if (matchesIfNoneMatch(req, etag)) {
            res.statusCode = 304;
            res.end();
            return;
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', MIME_TYPES[extname(avatarPath).toLowerCase()] || 'image/png');
          res.setHeader('Content-Length', String(data.length));
          res.end(method === 'HEAD' ? undefined : data);
        } catch {
          res.statusCode = 404;
          res.end();
        }
        return;
      }

      const remoteMeta = latestRemoteAvatars.get(botName);
      if (remoteMeta && typeof rpcClient.readRemoteBotAvatar === 'function') {
        const cacheKey = `${remoteMeta.hostId}:${remoteMeta.orcaBotId}:${remoteMeta.rev}`;
        try {
          let pngBuf = remoteAvatarMemCache.get(cacheKey);
          if (!pngBuf) {
            pngBuf = await rpcClient.readRemoteBotAvatar(remoteMeta);
            if (pngBuf) {
              if (remoteAvatarMemCache.size >= 32) {
                const oldest = remoteAvatarMemCache.keys().next().value;
                if (oldest) remoteAvatarMemCache.delete(oldest);
              }
              remoteAvatarMemCache.set(cacheKey, pngBuf);
            }
          }
          if (pngBuf) {
            res.statusCode = 200;
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Content-Type', 'image/png');
            res.setHeader('Content-Length', String(pngBuf.length));
            res.end(method === 'HEAD' ? undefined : pngBuf);
            return;
          }
        } catch {}
      }

      res.statusCode = 404;
      res.end();
      return;
    }

    const imgMatch = url.pathname.match(/^\/api\/items\/([^/]+)\/images\/(\d+)$/);
    if (imgMatch && (method === 'GET' || method === 'HEAD')) {
      const uid = decodeURIComponent(imgMatch[1]);
      const idx = Number.parseInt(imgMatch[2], 10);
      const list = latestImagePaths.get(uid);
      const entry = Array.isArray(list) ? list[idx] : null;
      if (!entry?.path) {
        res.statusCode = 404;
        res.end();
        return;
      }
      try {
        const { data, type } = entry.hostId
          ? await rpcClient.readRemoteImage(entry)
          : {
              data: readFileSync(entry.path),
              type: MIME_TYPES[extname(entry.path).toLowerCase()] || 'application/octet-stream',
            };
        res.statusCode = 200;
        if (entry.hostId) res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', type);
        res.setHeader('Content-Length', String(data.length));
        res.end(method === 'HEAD' ? undefined : data);
      } catch {
        res.statusCode = 404;
        res.end();
      }
      return;
    }

    const fileMatch = url.pathname.match(/^\/api\/items\/([^/]+)\/files\/(\d+)$/);
    if (fileMatch && (method === 'GET' || method === 'HEAD')) {
      const uid = decodeURIComponent(fileMatch[1]);
      const idx = Number.parseInt(fileMatch[2], 10);
      const list = latestFilePaths.get(uid);
      const entry = Array.isArray(list) ? list[idx] : null;
      if (!entry) {
        res.statusCode = 404;
        res.end();
        return;
      }
      try {
        let data;
        let name = typeof entry.name === 'string' && entry.name ? entry.name : 'attachment';
        if (entry.hostId) {
          if (!isSafeRemoteItemAttachmentPath(entry.path)) {
            throw new Error('Unsafe attachment path');
          }
          if (typeof rpcClient.readRemoteItemFile !== 'function') {
            throw new Error('Could not load the attachment');
          }
          const result = await rpcClient.readRemoteItemFile({
            hostId: entry.hostId,
            path: entry.path,
          });
          if (!Buffer.isBuffer(result?.data)) throw new Error('Could not load the attachment');
          data = result.data;
          res.setHeader('Cache-Control', 'no-store');
        } else if (Buffer.isBuffer(entry.bytes)) {
          data = entry.bytes;
        } else {
          const resolved = resolveLocalItemAttachment(entry.path, itemAttachmentsRoot);
          if (!resolved?.path) throw new Error('Attachment not found');
          data = readFileSync(resolved.path);
          if (!entry.name) name = resolved.name;
        }
        const isPdf = /\.pdf$/i.test(name);
        res.statusCode = 200;
        res.setHeader('Content-Type', isPdf ? 'application/pdf' : 'application/octet-stream');
        res.setHeader(
          'Content-Disposition',
          attachmentContentDisposition(isPdf ? 'inline' : 'attachment', name),
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Length', String(data.length));
        res.end(method === 'HEAD' ? undefined : data);
      } catch {
        res.statusCode = 404;
        res.end();
      }
      return;
    }

    const markMatch = url.pathname.match(/^\/api\/items\/([^/]+)\/mark$/);
    if (markMatch && method === 'POST') {
      let hostId;
      let orcaBotId = '';
      try {
        const uid = decodeURIComponent(markMatch[1]);
        const body = await readJsonBody(req);
        if (!body?.orcaBotId) {
          return sendJson(res, 400, { ok: false, error: 'orcaBotId is missing' });
        }
        hostId = typeof body.hostId === 'string' && body.hostId ? body.hostId : undefined;
        orcaBotId = String(body.orcaBotId);
        const seen = typeof body.seen === 'number' ? body.seen : undefined;
        await rpcClient.markItem({
          hostId,
          orcaBotId,
          uid,
          seen,
          unread: typeof body.unread === 'number' ? body.unread : undefined,
        });
        if (seen !== undefined) {
          const keys =
            typeof body.questionKey === 'string' && body.questionKey ? [body.questionKey] : [];
          await push.markHandled({uid, keys, dismiss: false});
        }
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        logFailedWrite(log, 'mark', rpcClient, hostId, orcaBotId, err);
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not update the read state',
        });
      }
    }

    const laterMatch = url.pathname.match(/^\/api\/items\/([^/]+)\/later$/);
    if (laterMatch && method === 'POST') {
      try {
        const uid = decodeURIComponent(laterMatch[1]);
        const body = await readJsonBody(req);
        const deferred = Boolean(body?.deferred);
        const questionKey = typeof body?.questionKey === 'string' ? body.questionKey : '';
        const deferredMap = loadDeferredMap();
        if (deferred) {
          deferredMap[uid] = { questionKey, deferredAt: Date.now() };
        } else {
          delete deferredMap[uid];
        }
        saveDeferredMap(deferredMap);
        if (deferred) {
          const keys = questionKey ? [questionKey] : [];
          await push.markHandled({uid, keys, dismiss: true});
        }
        return sendJson(res, 200, { ok: true, deferred });
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not save the Later state',
        });
      }
    }

    const ansMatch = url.pathname.match(/^\/api\/items\/([^/]+)\/answer$/);
    if (ansMatch && method === 'POST') {
      let hostId;
      let orcaBotId = '';
      try {
        const uid = decodeURIComponent(ansMatch[1]);
        const body = await readJsonBody(req, MAX_CHAT_SEND_JSON_BYTES);
        orcaBotId = typeof body?.orcaBotId === 'string' ? body.orcaBotId.trim() : '';
        const itemNumber = body?.itemNumber;
        const text = typeof body?.text === 'string' ? body.text.trim() : '';
        const questionId = typeof body?.questionId === 'string' && body.questionId ? body.questionId : undefined;
        const rawAttachments = Array.isArray(body?.attachments) ? body.attachments : [];
        if (rawAttachments.length > MAX_CHAT_ATTACHMENTS) {
          return sendJson(res, 400, { ok: false, error: 'Up to 8 attachments at a time' });
        }
        const attachments = rawAttachments.map((att) => ({
          name: typeof att?.name === 'string' ? att.name : 'attachment',
          mimeType: typeof att?.mimeType === 'string' ? att.mimeType : 'application/octet-stream',
          contentBase64: typeof att?.contentBase64 === 'string' ? att.contentBase64 : '',
        }));
        const requestInput =
          attachments.length > 0
            ? `${uid}\0${questionId ?? ''}\0${text}\0${attachments
                .map(
                  (att) =>
                    `${att.name}\0${att.mimeType}\0${createHash('sha256')
                      .update(att.contentBase64, 'utf8')
                      .digest('hex')}`,
                )
                .join('\0')}`
            : `${uid}\0${questionId ?? ''}\0${text}`;
        const fallbackDigest = createHash('sha256')
          .update(requestInput, 'utf8')
          .digest('hex')
          .slice(0, 24);
        const requestId =
          typeof body?.requestId === 'string' && body.requestId
            ? body.requestId
            : `inbox-ans-${fallbackDigest}`;

        if (!orcaBotId || !itemNumber || (!text && attachments.length === 0)) {
          return sendJson(res, 400, { ok: false, error: 'The reply is empty' });
        }

        hostId = typeof body?.hostId === 'string' && body.hostId ? body.hostId.trim() : undefined;
        const result = await rpcClient.submitAnswer({
          hostId,
          orcaBotId,
          itemNumber,
          text,
          questionId,
          requestId,
          attachments,
        });
        const deferredMap = loadDeferredMap();
        if (deferredMap[uid]) {
          delete deferredMap[uid];
          saveDeferredMap(deferredMap);
        }
        const keys = [];
        if (typeof body?.questionKey === 'string' && body.questionKey) {
          keys.push(body.questionKey);
        }
        if (questionId) {
          keys.push(`${hostId || 'local'}::${uid}::${questionId}`);
        }
        await push.markHandled({uid, keys, dismiss: true});
        return sendJson(res, 200, { ok: true, eventId: result?.eventId ?? null });
      } catch (err) {
        logFailedWrite(log, 'answer', rpcClient, hostId, orcaBotId, err);
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not send',
        });
      }
    }

    if (url.pathname === '/api/chats' && method === 'GET') {
      try {
        if (rpcClient.needsPairing?.()) {
          return sendJson(res, 200, { ok: true, needsPairing: true, groups: [], offlineHosts: [] });
        }
        if (typeof rpcClient.fetchAllChats !== 'function') {
          return sendJson(res, 200, { ok: true, groups: [], offlineHosts: [] });
        }
        const resChats = await rpcClient.fetchAllChats(undefined, {
          fresh: url.searchParams.get('fresh') === '1',
          locale,
        });
        mergeHydratedAvatars(resChats);
        return sendJson(res, 200, {
          ok: true,
          groups: resChats.groups ?? [],
          offlineHosts: resChats.offlineHosts ?? [],
        });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not load the chat list',
        });
      }
    }

    if (url.pathname === '/api/chats/new' && method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const orcaBotId = typeof body?.orcaBotId === 'string' ? body.orcaBotId.trim() : '';
        const hostId = typeof body?.hostId === 'string' && body.hostId ? body.hostId.trim() : undefined;
        const isHome = Boolean(body?.isHome);
        if (!orcaBotId) {
          return sendJson(res, 400, { ok: false, error: 'orcaBotId is missing' });
        }
        const created = isHome
          ? await rpcClient.openHomeChat({ hostId, orcaBotId })
          : await rpcClient.startBotSubChat({ hostId, orcaBotId });
        return sendJson(res, 200, { ok: true, sessionId: created.sessionId });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not start a new thread',
        });
      }
    }

    const chatVisualFrameMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/visual\/frame$/);
    if (chatVisualFrameMatch && method === 'GET') {
      try {
        const sessionId = decodeURIComponent(chatVisualFrameMatch[1]);
        const hostId = url.searchParams.get('host') || 'local';
        const file = url.searchParams.get('file') || '';
        const colorMode = url.searchParams.get('mode') === 'dark' ? 'dark' : 'light';
        const frameId = url.searchParams.get('id') || '';
        if (!/^[a-zA-Z0-9._-]+\.html$/.test(file)) {
          res.statusCode = 400;
          res.end();
          return;
        }
        const result = await rpcClient.readChatVisual({ hostId, sessionId, file });
        const doc = injectVisualPointerBridge(
          buildSandboxedVisualDocument(String(result?.html ?? ''), {
            colorMode,
            frameId,
          }),
          frameId,
        );
        const body = Buffer.from(doc, 'utf8');
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Content-Security-Policy', VISUAL_FRAME_CSP);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Length', String(body.length));
        res.end(body);
      } catch {
        res.statusCode = 502;
        res.end();
      }
      return;
    }

    const chatVisualMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/visual$/);
    if (chatVisualMatch && method === 'GET') {
      try {
        const sessionId = decodeURIComponent(chatVisualMatch[1]);
        const hostId = url.searchParams.get('host') || 'local';
        const file = url.searchParams.get('file') || '';
        if (!/^[a-zA-Z0-9._-]+\.html$/.test(file)) {
          return sendJson(res, 400, { ok: false, error: 'Invalid file name' });
        }
        const result = await rpcClient.readChatVisual({ hostId, sessionId, file });
        return sendJson(res, 200, { ok: true, html: result.html });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not load the visual',
        });
      }
    }

    const chatAttachmentMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/attachment$/);
    if (chatAttachmentMatch && (method === 'GET' || method === 'HEAD')) {
      const sessionId = decodeURIComponent(chatAttachmentMatch[1]);
      const hostId = url.searchParams.get('host') || 'local';
      const token = url.searchParams.get('token') || '';
      const entry = chatAttachmentTokens.get(token);
      if (!entry || entry.sessionId !== sessionId || entry.hostId !== hostId) {
        res.statusCode = 404;
        res.end();
        return;
      }
      try {
        const result = await rpcClient.readChatAttachment({ hostId, path: entry.path });
        res.statusCode = 200;
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', result.mimeType || 'image/png');
        res.setHeader('Content-Length', String(result.data.length));
        res.end(method === 'HEAD' ? undefined : result.data);
      } catch {
        res.statusCode = 404;
        res.end();
      }
      return;
    }

    if (url.pathname === '/api/voice/transcribe' && method === 'POST') {
      try {
        const body = await readJsonBody(req, 4 * 1024 * 1024);
        const pcm16Base64 = typeof body?.pcm16Base64 === 'string' ? body.pcm16Base64 : '';
        const sampleRate =
          typeof body?.sampleRate === 'number' && Number.isFinite(body.sampleRate)
            ? body.sampleRate
            : 16000;
        if (!pcm16Base64) {
          return sendJson(res, 400, { ok: false, error: 'The audio data is empty' });
        }
        const out = await rpcClient.transcribeVoice({ pcm16Base64, sampleRate });
        return sendJson(res, 200, { ok: true, text: String(out?.text ?? '') });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not transcribe the audio',
        });
      }
    }

    const chatSeenMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/seen$/);
    if (chatSeenMatch && method === 'POST') {
      try {
        const sessionId = decodeURIComponent(chatSeenMatch[1]);
        const body = await readJsonBody(req);
        const hostId =
          typeof body?.hostId === 'string' && body.hostId ? body.hostId.trim() : 'local';
        const orcaBotId =
          typeof body?.orcaBotId === 'string' && body.orcaBotId ? body.orcaBotId.trim() : undefined;
        await rpcClient.markChatSeen({ hostId, orcaBotId, sessionId });
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not update the read state',
        });
      }
    }

    const chatCloseMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/close$/);
    if (chatCloseMatch && method === 'POST') {
      try {
        const sessionId = decodeURIComponent(chatCloseMatch[1]);
        const body = await readJsonBody(req);
        const hostId =
          typeof body?.hostId === 'string' && body.hostId ? body.hostId.trim() : 'local';
        const orcaBotId =
          typeof body?.orcaBotId === 'string' && body.orcaBotId ? body.orcaBotId.trim() : undefined;
        await rpcClient.closeBotSubChat({ hostId, orcaBotId, sessionId });
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not close the subchat',
        });
      }
    }

    const chatSendMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/send$/);
    if (chatSendMatch && method === 'POST') {
      try {
        const sessionId = decodeURIComponent(chatSendMatch[1]);
        const body = await readJsonBody(req, MAX_CHAT_SEND_JSON_BYTES);
        const text = typeof body?.text === 'string' ? body.text.trim() : '';
        const hostId = typeof body?.hostId === 'string' && body.hostId ? body.hostId.trim() : 'local';
        const orcaBotId =
          typeof body?.orcaBotId === 'string' && body.orcaBotId ? body.orcaBotId.trim() : undefined;
        const rawAttachments = Array.isArray(body?.attachments) ? body.attachments : [];
        if (rawAttachments.length > MAX_CHAT_ATTACHMENTS) {
          return sendJson(res, 400, { ok: false, error: 'Up to 8 attachments at a time' });
        }
        const attachments = rawAttachments.map((att) => ({
          name: typeof att?.name === 'string' ? att.name : 'attachment',
          mimeType: typeof att?.mimeType === 'string' ? att.mimeType : 'application/octet-stream',
          contentBase64: typeof att?.contentBase64 === 'string' ? att.contentBase64 : '',
        }));
        if (!text && attachments.length === 0) {
          return sendJson(res, 400, { ok: false, error: 'The message is empty' });
        }
        const sent = await rpcClient.sendChatMessage({
          hostId,
          orcaBotId,
          sessionId,
          text,
          attachments,
          clientOperationId:
            typeof body?.clientOperationId === 'string' ? body.clientOperationId : undefined,
          expectedRuntimeFence:
            typeof body?.expectedRuntimeFence === 'number' ||
            typeof body?.expectedRuntimeFence === 'string'
              ? body.expectedRuntimeFence
              : undefined,
        });
        return sendJson(res, 200, { ok: true, operationId: sent?.operationId ?? null });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not send the message',
        });
      }
    }

    const chatQueuedMessageSendMatch = url.pathname.match(
      /^\/api\/chats\/([^/]+)\/queued-message-send$/,
    );
    if (chatQueuedMessageSendMatch && method === 'POST') {
      try {
        const sessionId = decodeURIComponent(chatQueuedMessageSendMatch[1]);
        const body = await readJsonBody(req);
        const hostId = typeof body?.hostId === 'string' && body.hostId ? body.hostId.trim() : 'local';
        const orcaBotId =
          typeof body?.orcaBotId === 'string' && body.orcaBotId ? body.orcaBotId.trim() : undefined;
        const messageId =
          typeof body?.messageId === 'string' && body.messageId.trim() ? body.messageId.trim() : '';
        if (!messageId) {
          return sendJson(res, 400, { ok: false, error: 'No queued message specified' });
        }
        await rpcClient.sendQueuedMessage({
          hostId,
          orcaBotId,
          sessionId,
          messageId,
          clientOperationId:
            typeof body?.clientOperationId === 'string' ? body.clientOperationId : undefined,
          expectedRuntimeFence:
            typeof body?.expectedRuntimeFence === 'number' ||
            typeof body?.expectedRuntimeFence === 'string'
              ? body.expectedRuntimeFence
              : undefined,
        });
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not send the queued message',
        });
      }
    }

    const chatThreadMatch = url.pathname.match(/^\/api\/chats\/([^/]+)$/);
    if (chatThreadMatch && method === 'GET') {
      try {
        const sessionId = decodeURIComponent(chatThreadMatch[1]);
        const hostId = url.searchParams.get('host') || 'local';
        const olderCursor = url.searchParams.get('older') || '';
        const prefetch = url.searchParams.get('prefetch') === '1';
        const isOlder = Boolean(olderCursor);
        const thread = await rpcClient.fetchChatThread({
          hostId,
          sessionId,
          limit: 100,
          ...(isOlder ? {before: olderCursor} : {}),
          locale,
        });
        const entries = Array.isArray(thread.entries)
          ? thread.entries
          : normalizeChatThreadItems(thread.rawItems, {
              queuedMessages: isOlder ? undefined : thread.queuedMessages,
              registerAttachmentPath: (filePath) =>
                registerChatAttachment(hostId, thread.sessionId || sessionId, filePath),
            });
        const resolvedSessionId = thread.sessionId || sessionId;
        const seenKey = `${hostId}\u0000${resolvedSessionId}`;
        const acknowledgedAt =
          typeof thread.acknowledgedAt === 'number' &&
          Number.isFinite(thread.acknowledgedAt) &&
          thread.acknowledgedAt > 0
            ? thread.acknowledgedAt
            : 0;
        const firstUnreadEntryId = isOlder
          ? null
          : computeFirstUnreadEntryId(
              entries,
              lastSeenEntryByChat.get(seenKey) ?? null,
              url.searchParams.get('unread') === '1',
              acknowledgedAt,
            );
        const submissions = Array.isArray(thread.submissions)
          ? thread.submissions
              .filter(
                (entry) =>
                  entry && typeof entry.clientMessageId === 'string' && entry.clientMessageId,
              )
              .map((entry) => ({
                clientMessageId: entry.clientMessageId,
                dispatchState:
                  typeof entry.dispatchState === 'string' ? entry.dispatchState : '',
                providerItemId:
                  typeof entry.providerItemId === 'string' && entry.providerItemId
                    ? entry.providerItemId
                    : null,
                ...(typeof entry.queuedMessageId === 'string' && entry.queuedMessageId
                  ? {queuedMessageId: entry.queuedMessageId}
                  : {}),
                ...(typeof entry.reason === 'string' && entry.reason
                  ? {reason: entry.reason}
                  : {}),
              }))
          : [];
        if (!isOlder && !prefetch) {
          const tailEntryId = entries.length > 0 ? entries[entries.length - 1]?.id : null;
          if (typeof tailEntryId === 'string' && tailEntryId) {
            lastSeenEntryByChat.set(seenKey, tailEntryId);
          } else if (entries.length === 0) {
            lastSeenEntryByChat.delete(seenKey);
          }
        }
        return sendJson(res, 200, {
          ok: true,
          sessionId: resolvedSessionId,
          fence: thread.fence ?? null,
          working: Boolean(thread.working),
          queuedMessageSendSupported: Boolean(thread.queuedMessageSendSupported),
          entries,
          submissions,
          firstUnreadEntryId,
          hasOlder: Boolean(thread.hasOlder),
          olderCursor:
            typeof thread.olderCursor === 'string' && thread.olderCursor
              ? thread.olderCursor
              : null,
        });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not load the thread',
        });
      }
    }

    if (url.pathname === '/api/schedule' && method === 'GET') {
      const base = {
        ok: true,
        mode: demo ? 'demo' : 'live',
        ...(demo ? { demo: true } : {}),
      };
      try {
        if (rpcClient.needsPairing?.()) {
          return sendJson(res, 200, {
            ...base,
            needsPairing: true,
            updatedAt: Date.now(),
            running: [],
            once: [],
            recurring: [],
            finished: [],
            bots: {},
            offlineHosts: [],
          });
        }
        if (typeof rpcClient.fetchSchedule !== 'function') {
          return sendJson(res, 200, {
            ...base,
            updatedAt: Date.now(),
            running: [],
            once: [],
            recurring: [],
            finished: [],
            bots: {},
            offlineHosts: [],
          });
        }
        const schedule = await rpcClient.fetchSchedule({
          fresh: url.searchParams.get('fresh') === '1',
          locale,
        });
        mergeHydratedAvatars({
          bots: schedule?.bots,
          avatarPathsByBot: schedule?.avatarPathsByBot,
          remoteAvatarBots: schedule?.remoteAvatarBots,
        });
        return sendJson(res, 200, {
          ...base,
          updatedAt: Date.now(),
          running: Array.isArray(schedule?.running) ? schedule.running : [],
          once: Array.isArray(schedule?.once) ? schedule.once : [],
          recurring: Array.isArray(schedule?.recurring) ? schedule.recurring : [],
          finished: Array.isArray(schedule?.finished) ? schedule.finished : [],
          bots: schedule?.bots && typeof schedule.bots === 'object' ? schedule.bots : {},
          offlineHosts: Array.isArray(schedule?.offlineHosts) ? schedule.offlineHosts : [],
        });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not load the schedule',
        });
      }
    }

    if (url.pathname === '/api/schedule/finished' && method === 'GET') {
      try {
        if (
          rpcClient.needsPairing?.() ||
          typeof rpcClient.fetchScheduleFinished !== 'function'
        ) {
          return sendJson(res, 200, {ok: true, finished: [], offlineHosts: []});
        }
        const finished = await rpcClient.fetchScheduleFinished({locale});
        return sendJson(res, 200, {
          ok: true,
          finished: Array.isArray(finished?.finished) ? finished.finished : [],
          offlineHosts: Array.isArray(finished?.offlineHosts) ? finished.offlineHosts : [],
        });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not load finished tasks',
        });
      }
    }

    if (url.pathname === '/api/schedule/item' && method === 'GET') {
      const hasHostId = url.searchParams.has('hostId');
      const parsed = parseScheduleTarget({
        id: url.searchParams.get('id') ?? undefined,
        ...(hasHostId ? {hostId: url.searchParams.get('hostId')} : {}),
      });
      if (!parsed.ok) return sendJson(res, 400, {ok: false, error: parsed.error});
      try {
        if (typeof rpcClient.fetchScheduleItemDetail !== 'function') {
          return sendJson(res, 404, {ok: false, error: 'Task not found'});
        }
        const item = await rpcClient.fetchScheduleItemDetail({
          hostId: parsed.value.hostId,
          id: parsed.value.id,
          locale,
        });
        if (!item) return sendJson(res, 404, {ok: false, error: 'Task not found'});
        return sendJson(res, 200, {ok: true, item});
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not load the task details',
        });
      }
    }

    if (url.pathname === '/api/schedule/update' && method === 'POST') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'The request body is not valid JSON',
        });
      }
      const parsed = parseScheduleUpdate(body);
      if (!parsed.ok) return sendJson(res, 400, { ok: false, error: parsed.error });
      try {
        if (typeof rpcClient.updateScheduleAutomation !== 'function') {
          throw new Error('Could not update the schedule');
        }
        await rpcClient.updateScheduleAutomation(parsed.value);
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not update the schedule',
        });
      }
    }

    if (url.pathname === '/api/schedule/run' && method === 'POST') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'The request body is not valid JSON',
        });
      }
      const parsed = parseScheduleTarget(body);
      if (!parsed.ok) return sendJson(res, 400, { ok: false, error: parsed.error });
      try {
        if (typeof rpcClient.runScheduleAutomation !== 'function') {
          throw new Error('Could not run the schedule now');
        }
        await rpcClient.runScheduleAutomation(parsed.value);
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not run the schedule now',
        });
      }
    }

    if (url.pathname === '/api/schedule/remove' && method === 'POST') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'The request body is not valid JSON',
        });
      }
      const parsed = parseScheduleTarget(body);
      if (!parsed.ok) return sendJson(res, 400, { ok: false, error: parsed.error });
      try {
        if (typeof rpcClient.removeScheduleAutomation !== 'function') {
          throw new Error('Could not remove the schedule');
        }
        const result = await rpcClient.removeScheduleAutomation(parsed.value);
        return sendJson(res, 200, { ok: true, removed: result?.removed !== false });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not remove the schedule',
        });
      }
    }

    if (url.pathname === '/api/usage/push' && method === 'POST') {
      const nowMs = Date.now();
      while (
        usagePushTimes.length > 0 &&
        usagePushTimes[0] <= nowMs - USAGE_PUSH_RATE_WINDOW_MS
      ) {
        usagePushTimes.shift();
      }
      if (usagePushTimes.length >= USAGE_PUSH_RATE_LIMIT) {
        res.setHeader('Retry-After', '60');
        return sendJson(res, 429, { ok: false, error: 'Too many usage pushes' });
      }
      usagePushTimes.push(nowMs);
      let body;
      try {
        body = await readJsonBody(req, USAGE_PUSH_MAX_BYTES);
      } catch (err) {
        const tooLarge = err && err.code === 'too_large';
        return sendJson(res, tooLarge ? 413 : 400, {
          ok: false,
          error: tooLarge ? 'Request is too large' : 'The request body is not valid JSON',
        });
      }
      const parsed = validateUsagePushPayload(body);
      if (!parsed.ok) return sendJson(res, 400, { ok: false, error: parsed.error });
      const saved = resolvedPushStore.put(parsed.value);
      return sendJson(res, 200, { ok: true, receivedAt: saved.receivedAt });
    }

    if (url.pathname === '/api/usage' && method === 'GET') {
      try {
        if (rpcClient.needsPairing?.()) {
          return sendJson(res, 200, {
            ok: true,
            needsPairing: true,
            updatedAt: Date.now(),
            indexing: false,
            pending: false,
            dailyUsage: null,
            providers: [],
          });
        }
        const snapshot = await collectUsage({
          fresh: url.searchParams.get('fresh') === '1',
          locale,
        });
        const safeProviders = (snapshot?.providers ?? []).map((p) => {
          const {
            email: _email,
            apiKey: _key,
            accountId: _accountId,
            accountFingerprint: _accountFingerprint,
            workspaceId: _workspaceId,
            orgId: _orgId,
            ...rest
          } = p;
          return rest;
        });
        return sendJson(res, 200, {
          ok: true,
          updatedAt: snapshot?.updatedAt ?? Date.now(),
          indexing: Boolean(snapshot?.indexing),
          pending: Boolean(snapshot?.pending),
          dailyUsage: snapshot?.dailyUsage ?? null,
          providers: safeProviders,
        });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not load usage',
        });
      }
    }

    if (method !== 'GET' && method !== 'HEAD') {
      res.statusCode = 405;
      res.end();
      return;
    }
    const relPath = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (relPath.includes('\0') || relPath.split('/').includes('..')) {
      res.statusCode = 404;
      res.end();
      return;
    }
    const candidate = resolve(resolvedDist, relPath);
    if (candidate !== resolvedDist && !candidate.startsWith(resolvedDist + sep)) {
      res.statusCode = 404;
      res.end();
      return;
    }
    try {
      const real = realpathSync(candidate);
      const stat = statSync(real);
      if (!real.startsWith(resolvedDist + sep) || !stat.isFile()) {
        res.statusCode = 404;
        res.end();
        return;
      }
      const entry = loadStaticEntry(real, stat);
      const ext = extname(real).toLowerCase();
      const compressible = COMPRESSIBLE_EXTENSIONS.has(ext);
      const encoding = compressible ? chooseContentEncoding(req.headers['accept-encoding']) : null;
      const etag = variantEtag(entry.etag, encoding);
      if (compressible) res.setHeader('Vary', 'Accept-Encoding');
      if (encoding) res.setHeader('Content-Encoding', encoding);
      if (relPath.startsWith('assets/')) {
        res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
        res.setHeader('ETag', etag);
        if (matchesIfNoneMatch(req, etag)) {
          res.statusCode = 304;
          res.end();
          return;
        }
      } else if (/\.(?:png|svg|ico|webp|webmanifest)$/i.test(relPath)) {
        res.setHeader(
          'Cache-Control',
          'private, max-age=86400, stale-while-revalidate=604800',
        );
        res.setHeader('ETag', etag);
        if (matchesIfNoneMatch(req, etag)) {
          res.statusCode = 304;
          res.end();
          return;
        }
      }
      const payload = encoding ? await compressedVariant(entry, encoding) : entry.bytes;
      res.statusCode = 200;
      if (relPath === 'sw.js') {
        res.setHeader('Service-Worker-Allowed', '/');
      }
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      res.setHeader('Content-Length', String(payload.length));
      res.end(method === 'HEAD' ? undefined : payload);
    } catch {
      res.statusCode = 404;
      res.end();
    }
  });

  server.scanPushOnce = () => push.scanOnce();
  return server;
}

if (process.argv[1] && basename(process.argv[1]) === 'index.mjs' && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const home = homedir();
  const host = process.env.ORCA_BOT_CHAT_HOST || '127.0.0.1';
  const port = Number.parseInt(process.env.ORCA_BOT_CHAT_PORT || '19900', 10);
  const bindHost = host === '::1' ? '[::1]' : host;
  const publicOrigin = (
    process.env.ORCA_BOT_CHAT_PUBLIC_ORIGIN || `http://${bindHost}:${port}`
  ).replace(/\/+$/, '');
  const distDir = process.env.ORCA_BOT_CHAT_DIST || join(home, '.local', 'share', 'orca-bot-chat', 'web');
  const stateDir = process.env.ORCA_BOT_CHAT_STATE || join(home, '.local', 'state', 'orca-bot-chat');
  const pairingFile = process.env.ORCA_BOT_CHAT_PAIRING || join(stateDir, 'pairing.json');
  const environmentsFile =
    process.env.ORCA_BOT_CHAT_ENVIRONMENTS || join(home, '.config', 'orca', 'orca-environments.json');
  const accessConfigFile = resolveAccessConfigPath({ home });
  const sqlitePath = process.env.ORCA_BOT_CHAT_SQLITE || join(home, '.config', 'orca', 'bot-items.sqlite');
  const scanIntervalMs = Number.parseInt(process.env.ORCA_BOT_CHAT_PUSH_INTERVAL_MS || '15000', 10);

  if (host !== '127.0.0.1' && host !== '::1') {
    throw new Error('Orca Bot Chat server must bind only to loopback behind Tailscale Serve');
  }

  const ownerLogin = ownerLoginFromTailscale();
  const checkAccess = createAccessGate({
    ownerLogin,
    accessConfigFile,
  });
  const rpcClient = new OrcaMultiHostClient({
    pairingFilePath: pairingFile,
    environmentsFilePath: environmentsFile,
  });
  const server = createInboxHttpServer({
    distDir,
    stateDir,
    publicOrigin,
    checkAccess,
    rpcClient,
    sqlitePath,
    expectedUserVersion: 8,
  });

  server.listen(port, host, () => {
    console.log(`orca-bot-chat: listening on http://${host}:${port} (public: ${publicOrigin})`);
    void server.scanPushOnce().catch(() => {});
    if (scanIntervalMs > 0) {
      const timer = setInterval(() => {
        void server.scanPushOnce().catch(() => {});
      }, scanIntervalMs);
      timer.unref();
    }
  });

}
