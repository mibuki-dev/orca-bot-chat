import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, resolve, sep } from 'node:path';
import nacl from 'tweetnacl';
import WebSocket from 'ws';
import {
  appendOwnerMemo,
  buildFinishedSchedule,
  buildRunTaskDetail,
  finalizeSchedule,
  findWorktreeAgentDetail,
  normalizeHostSchedule,
  scheduleFinishedCutoff,
} from './schedule.mjs';

const IMAGE_ATTACHMENT_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.svg',
  '.webp',
  '.bmp',
  '.ico',
]);

const MIME_TO_IMAGE_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
  'image/webp': '.webp',
  'image/bmp': '.bmp',
  'image/x-icon': '.ico',
};

const ATTACHMENT_CHUNK_BYTES = 262_144;
const MAX_SINGLE_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const BOTS_ITEM_COMMENT_ATTACHMENTS_CAPABILITY = 'bots.item-comment-attachments.v1';
const BOTS_ITEM_ATTACHMENT_STAGING_CAPABILITY = 'bots.item-attachment-staging.v1';
const ORCA_ATTACHMENTS_DIR_NAME = 'agent-session-attachments';
const ATTACHMENT_UPLOAD_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ATTACHMENT_MENTION_SOURCE = String.raw`@(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|([^\s]+))`;
const REMOTE_ATTACHMENT_READ_CHUNK_BYTES = 128 * 1024;

function formatOrcaPathMention(filePath) {
  const p = String(filePath);
  if (!/[\s@]/.test(p) && !/^["']/.test(p)) return `@${p}`;
  if (p.includes('"')) {
    return p.includes("'") ? `@"${p.replace(/"/g, '\\"')}"` : `@'${p}'`;
  }
  return `@"${p}"`;
}

function appendOrcaPathMentions(text, paths) {
  const lines = paths.map(formatOrcaPathMention).join('\n');
  if (!lines) return text;
  const trimmed = String(text || '').trimEnd();
  return trimmed ? `${trimmed}\n${lines}` : lines;
}

export function defaultItemAttachmentsRoot() {
  const home = homedir();
  if (process.platform === 'darwin') {
    return join(home, 'Library', 'Application Support', 'orca', ORCA_ATTACHMENTS_DIR_NAME);
  }
  if (process.platform === 'win32') {
    return join(
      process.env.APPDATA || join(home, 'AppData', 'Roaming'),
      'orca',
      ORCA_ATTACHMENTS_DIR_NAME,
    );
  }
  return join(process.env.XDG_CONFIG_HOME || join(home, '.config'), 'orca', ORCA_ATTACHMENTS_DIR_NAME);
}

function splitAttachmentPath(filePath) {
  return String(filePath).split(/[\\/]+/);
}

function attachmentNameFromPath(filePath) {
  const parts = splitAttachmentPath(filePath).filter(Boolean);
  const leaf = parts[parts.length - 1];
  return leaf && leaf !== '.' && leaf !== '..' ? leaf : 'attachment';
}

function isAttachmentStorePath(filePath) {
  return (
    typeof filePath === 'string' &&
    filePath.length > 0 &&
    !filePath.includes('\0') &&
    splitAttachmentPath(filePath).includes(ORCA_ATTACHMENTS_DIR_NAME)
  );
}

export function isSafeRemoteItemAttachmentPath(filePath) {
  if (typeof filePath !== 'string' || !filePath || filePath.includes('\0')) return false;
  if (!/^(?:\/|[A-Za-z]:[\\/])/.test(filePath)) return false;
  const parts = splitAttachmentPath(filePath);
  if (parts.includes('..')) return false;
  const store = parts.lastIndexOf(ORCA_ATTACHMENTS_DIR_NAME);
  if (store < 1) return false;
  if (parts.length !== store + 3) return false;
  if (parts[store - 1] !== 'orca') return false;
  if (!ATTACHMENT_UPLOAD_ID_RE.test(parts[store + 1] || '')) return false;
  const name = parts[store + 2];
  return Boolean(name) && name !== '.upload.part';
}

function mentionPathFromMatch(doubleQuoted, singleQuoted, bare) {
  if (doubleQuoted !== undefined) return doubleQuoted.replace(/\\(["\\])/g, '$1');
  if (singleQuoted !== undefined) return singleQuoted;
  return bare;
}

function bareLineAttachmentPath(line) {
  const trimmed = String(line).trim();
  if (!trimmed.startsWith('@') || trimmed.startsWith('@"') || trimmed.startsWith("@'")) {
    return null;
  }
  const candidate = trimmed.slice(1).trim();
  if (!candidate || !/\s/.test(candidate) || candidate.includes(' @')) return null;
  return isAttachmentStorePath(candidate) ? candidate : null;
}

function isWithinDirectory(parent, child) {
  return child === parent || child.startsWith(`${parent}${sep}`);
}

export function resolveLocalItemAttachment(filePath, rootDir) {
  if (typeof filePath !== 'string' || !filePath || filePath.includes('\0')) return null;
  if (!isAbsolute(filePath)) return null;
  if (splitAttachmentPath(filePath).includes('..')) return null;
  const rootLex = resolve(String(rootDir));
  let rootReal = rootLex;
  try {
    rootReal = realpathSync(rootLex);
  } catch {}
  const candidate = resolve(filePath);
  if (!isWithinDirectory(rootLex, candidate) && !isWithinDirectory(rootReal, candidate)) {
    return null;
  }
  const name = attachmentNameFromPath(filePath);
  try {
    lstatSync(candidate);
  } catch (err) {
    if (err && typeof err === 'object' && err.code === 'ENOENT') {
      let ancestor = dirname(candidate);
      while (ancestor !== dirname(ancestor) && !existsSync(ancestor)) {
        ancestor = dirname(ancestor);
      }
      try {
        if (!isWithinDirectory(rootReal, realpathSync(ancestor))) return null;
      } catch {
        return null;
      }
      return {missing: true, name};
    }
    return null;
  }
  let real;
  try {
    real = realpathSync(candidate);
  } catch {
    return null;
  }
  if (!isWithinDirectory(rootReal, real)) return null;
  try {
    const stats = statSync(real);
    if (!stats.isFile()) return null;
    return {path: real, size: stats.size, name};
  } catch {
    return null;
  }
}

export function stripAttachmentMentions(rawText) {
  if (typeof rawText !== 'string' || !rawText.includes('@')) return rawText;
  let stripped = false;
  const kept = [];
  for (const line of rawText.split('\n')) {
    if (bareLineAttachmentPath(line)) {
      stripped = true;
      continue;
    }
    let touched = false;
    let rewritten = line.replace(
      new RegExp(ATTACHMENT_MENTION_SOURCE, 'g'),
      (full, doubleQuoted, singleQuoted, bare) => {
        const filePath = mentionPathFromMatch(doubleQuoted, singleQuoted, bare);
        if (!isAttachmentStorePath(filePath)) return full;
        touched = true;
        return '';
      },
    );
    if (rewritten.includes(ORCA_ATTACHMENTS_DIR_NAME)) {
      const storeIndex = line.indexOf(ORCA_ATTACHMENTS_DIR_NAME);
      const atIndex = storeIndex >= 0 ? line.lastIndexOf('@', storeIndex) : -1;
      if (atIndex >= 0 && /^(?:\/|[A-Za-z]:[\\/])/.test(line.slice(atIndex + 1))) {
        rewritten = line.slice(0, atIndex).trimEnd();
        touched = true;
      }
    }
    if (!touched) {
      kept.push(line);
      continue;
    }
    stripped = true;
    const compact = rewritten.replace(/[ \t]{2,}/g, ' ').trimEnd();
    if (compact.trim() !== '') kept.push(compact);
  }
  if (!stripped) return rawText;
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function extractItemAttachmentRefs(raw) {
  const refs = [];
  const seen = new Set();
  for (const {field, text} of collectItemTextEntries(raw)) {
    if (field === 'questionGist') continue;
    for (const line of text.split('\n')) {
      const bareLinePath = bareLineAttachmentPath(line);
      const filePaths = bareLinePath
        ? [bareLinePath]
        : [...line.matchAll(new RegExp(ATTACHMENT_MENTION_SOURCE, 'g'))].map((match) =>
            mentionPathFromMatch(match[1], match[2], match[3]),
          );
      for (const filePath of filePaths) {
        if (!isAttachmentStorePath(filePath)) continue;
        const trimmed = filePath.trim();
        if (!trimmed || seen.has(trimmed)) continue;
        seen.add(trimmed);
        refs.push({path: trimmed, name: attachmentNameFromPath(trimmed)});
      }
    }
  }
  return refs;
}

async function inspectRemoteItemAttachment(call, filePath) {
  if (!isSafeRemoteItemAttachmentPath(filePath)) return null;
  try {
    const resp = await call('agentSessionAttachment.readTextChunk', {
      path: filePath,
      offset: 0,
      length: 1,
    });
    if (!resp?.ok) {
      const message = String(resp?.error?.message || resp?.error || '');
      const code = String(resp?.error?.code || '');
      if (/ENOENT|no such file|not found|not_found/i.test(`${code} ${message}`)) {
        return {missing: true};
      }
      if (/not a committed|committed chat attachment|outside|invalid path/i.test(message)) {
        return null;
      }
      return {unavailable: true};
    }
    const size = Number(resp.result?.size);
    if (typeof resp.result?.contentBase64 !== 'string' || !Number.isFinite(size) || size < 0) {
      return {unavailable: true};
    }
    return {size};
  } catch {
    return {unavailable: true};
  }
}

function normalizeUploadFileName(rawName, rawMimeType) {
  const cleanedBase = basename(String(rawName || 'attachment').replace(/\\/g, '/'))
    .replace(/[\x00-\x1f/\\]/g, '_')
    .trim();
  let safeName = cleanedBase || 'attachment';
  if (safeName === '.' || safeName === '..') safeName = 'attachment';
  if (safeName.length > 180) {
    const ext = extname(safeName);
    safeName = `${safeName.slice(0, 180 - ext.length)}${ext}`;
  }
  const mime = String(rawMimeType || '').split(';')[0].trim().toLowerCase();
  const currentExt = extname(safeName).toLowerCase();
  if (mime.startsWith('image/') && !IMAGE_ATTACHMENT_EXTS.has(currentExt)) {
    const fallbackExt = MIME_TO_IMAGE_EXT[mime] || '.png';
    safeName = `${safeName}${fallbackExt}`;
  }
  return safeName;
}

const QUEUED_MESSAGES_RUNTIME_CAPABILITY = 'agent-session.queued-messages.v2';

export const SESSION_CAPABILITIES = [
  'agent-session.structured.v1',
  'agent-session.structured.claude.v1',
  'agent-session.structured.registered-agents.v1',
  'agent-session.current-requests.v1',
  'agent-session.snapshot-catch-up.v1',
  'agent-session.account-usage.phone.v1',
  'agent-session.accepted-send.v1',
  'agent-session.turn-item.v1',
  QUEUED_MESSAGES_RUNTIME_CAPABILITY,
  'agent-session.queue-batch-live.v1',
  'agent-session.attachments.v1',
  'agent-session.attachments.phone.v1',
];

const PROVIDER_DISPLAY_NAMES = {
  claude: 'Claude',
  codex: 'Codex',
  openai: 'OpenAI',
  gemini: 'Gemini',
  antigravity: 'Antigravity',
  opencode: 'OpenCode',
  'opencode-go': 'OpenCode Go',
  opencodego: 'OpenCode Go',
  grok: 'Grok',
  cursor: 'Cursor',
  copilot: 'GitHub Copilot',
  deepseek: 'DeepSeek',
};

export function stripOrcaSystemEnvelope(rawText) {
  let s = String(rawText ?? '');
  const urMatch = s.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
  if (urMatch) {
    s = urMatch[1];
  }
  s = s.replace(/────+\s*From:[\s\S]*?────+\s*/g, '');
  s = s.replace(/\[(?:Payload|Reply|Agent mail\.)[\s\S]*?\]/g, '');
  s = s.replace(/\[(?:Orca|Your MEMORY\.md|Your memory\/)[^\]]*\][^\n]*\n(?:(?:Added:|Changed:)[^\n]*\n)*<<<[\s\S]*?>>>\s*/g, '');
  s = s.replace(/\[Your SOUL\.md was updated[^\]]*\][\s\S]*?(?=\[Orca:|\n\n[^\n#<-\s]|$)/g, '');
  s = s.replace(/^\[(?:Orca|Your memory\/)[^\]]*\][^\n]*$/gm, '');
  return s.trim();
}

export function summarizeChatPreview(raw) {
  const cleaned = stripOrcaSystemEnvelope(raw)
    .replace(/^Subject:\s*[^\n]+\n+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned === 'NO_REPLY') return '';
  return cleaned.length > 90 ? `${cleaned.slice(0, 90)}…` : cleaned;
}

export function shouldIncludeSubChatInTree(treeEntry, recentlyOpenedSet) {
  if (!treeEntry || treeEntry.closed) return false;
  if (treeEntry.origin === 'home' || treeEntry.origin === 'automation') return false;
  if (treeEntry.tab === true) return true;
  if (recentlyOpenedSet instanceof Set && treeEntry.chatId && recentlyOpenedSet.has(treeEntry.chatId)) {
    return true;
  }
  return false;
}

export function paneKeyForSession(sessionId) {
  const id = String(sessionId ?? '');
  const hex = createHash('sha256').update(id, 'utf8').digest('hex').slice(0, 32);
  const uuidLike = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  return `structured-agent-session-${id}:${uuidLike}`;
}

function latestEffectiveAssistantObservedAt(items) {
  if (!Array.isArray(items)) return null;
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const body = items[i]?.body;
    if (!body || body.kind !== 'message' || body.role !== 'assistant') continue;
    const blocks = Array.isArray(body.blocks) ? body.blocks : [];
    const hasImage = blocks.some((b) => b && b.type === 'image-ref');
    const text = blocks
      .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text)
      .join('\n')
      .trim();
    if (!hasImage && (!text || text === 'NO_REPLY')) continue;
    const observedAt = Number(items[i]?.observedAt);
    return Number.isFinite(observedAt) && observedAt > 0 ? observedAt : null;
  }
  return null;
}

export function shouldMarkChatUnread(tc, lc, live) {
  if (!tc?.unread) return false;
  if (live && live !== 'idle') return false;
  if (lc && typeof lc === 'object') {
    const said = summarizeChatPreview(lc.lastSaid ?? '');
    if (!said) return false;
    const asked = summarizeChatPreview(lc.lastAsked ?? '');
    const preview = summarizeChatPreview(tc.preview ?? '');
    if (asked && preview && preview === asked && preview !== said) return false;
    return true;
  }
  const preview = summarizeChatPreview(tc.preview ?? '');
  return Boolean(preview);
}

export function hasUnreadAssistantReplyInTail(items) {
  if (!Array.isArray(items) || items.length === 0) return false;
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const body = items[i]?.body;
    if (!body || body.kind !== 'message') continue;
    if (body.role === 'user') return false;
    if (body.role === 'assistant') {
      const blocks = Array.isArray(body.blocks) ? body.blocks : [];
      if (blocks.some((b) => b && b.type === 'image-ref')) return true;
      const text = blocks
        .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text)
        .join('\n')
        .trim();
      return Boolean(text && text !== 'NO_REPLY');
    }
  }
  return false;
}

const BOT_TONE_CLASSES = [
  'bot-tone-slate',
  'bot-tone-amber',
  'bot-tone-stone',
  'bot-tone-teal',
  'bot-tone-ink',
  'bot-tone-olive',
];

function botMonogram(name) {
  const chars = Array.from(String(name ?? '').trim());
  return chars.length > 0 ? chars.slice(0, 2).join('') : '?';
}

function botToneClass(name) {
  let hash = 0;
  for (const ch of String(name ?? '')) {
    hash = (Math.imul(hash, 31) + (ch.codePointAt(0) ?? 0)) >>> 0;
  }
  return BOT_TONE_CLASSES[hash % BOT_TONE_CLASSES.length];
}

export function parseEventNumber(eventId) {
  if (typeof eventId !== 'string' || !eventId.startsWith('e')) return 0;
  const n = Number.parseInt(eventId.slice(1), 10);
  return Number.isFinite(n) ? n : 0;
}

export function computeItemUnread(item, bot) {
  const othersEv = parseEventNumber(item.othersLastEventId || item.lastEventId);
  const marks = bot.itemActivityMarks && typeof bot.itemActivityMarks === 'object' ? bot.itemActivityMarks : {};
  const mark = marks[item.uid];
  if (mark && typeof mark === 'object') {
    const unreadAt = typeof mark.unread === 'number' ? mark.unread : 0;
    const seenAt = typeof mark.seen === 'number' ? mark.seen : 0;
    if (unreadAt > 0 && unreadAt >= seenAt && othersEv <= Math.max(unreadAt, othersEv)) {
      if (seenAt < othersEv || unreadAt >= seenAt) return true;
    }
    if (seenAt >= othersEv && unreadAt < seenAt) return false;
  }
  const botSeen = typeof bot.itemsSeen === 'number' ? bot.itemsSeen : 0;
  return othersEv > botSeen;
}

export function splitOptionLabel(rawLabel, explicitDetail) {
  if (explicitDetail) {
    return { label: rawLabel, detail: explicitDetail, rawLabel };
  }
  const sepIndex = rawLabel.indexOf('\uFF5C');
  if (sepIndex > 0) {
    return {
      label: rawLabel.slice(0, sepIndex).trim(),
      detail: rawLabel.slice(sepIndex + 1).trim(),
      rawLabel,
    };
  }
  return { label: rawLabel, rawLabel };
}

export function extractMarkdownLinks(text) {
  if (!text) return [];
  const found = [];
  const seen = new Set();
  const mdRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  for (const match of text.matchAll(mdRegex)) {
    const label = match[1].trim();
    const url = match[2].trim();
    if (!seen.has(url)) {
      seen.add(url);
      found.push({ label, url });
    }
  }
  const bareRegex = /(?<!\()(https?:\/\/[^\s)\]>]+)/g;
  for (const match of text.matchAll(bareRegex)) {
    const url = match[1].replace(/[\u3002\u3001.,]+$/, '');
    if (!seen.has(url)) {
      seen.add(url);
      found.push({
        label: 'Open link',
        url,
      });
    }
  }
  return found;
}

function collectItemTextEntries(raw) {
  const question = raw?.question ?? null;
  const decisions = Array.isArray(question?.decisions) ? question.decisions : [];
  const entries = [];
  const pushText = (field, value) => {
    if (typeof value === 'string' && value.trim()) entries.push({field, text: value});
  };
  pushText('questionText', question?.text);
  pushText('questionGist', question?.gist);
  pushText('description', raw?.description);
  pushText(
    'waitingAsk',
    typeof raw?.waitingAsk === 'string' ? raw.waitingAsk : raw?.waitingAsk?.text,
  );
  pushText('waitText', raw?.wait?.text);
  pushText('closeNote', raw?.closeNote);
  const pushComment = (comment) => {
    if (typeof comment === 'string') {
      pushText('comment', comment);
    } else if (comment && typeof comment === 'object') {
      pushText('comment', comment.text);
      pushText('comment', comment.body);
    }
  };
  pushComment(raw?.comment);
  if (Array.isArray(raw?.comments)) {
    for (const comment of raw.comments) pushComment(comment);
  }
  for (const decision of decisions) pushText('decisionQuestion', decision?.question);
  return entries;
}

function collectItemLinkTexts(raw) {
  return collectItemTextEntries(raw).map((entry) => entry.text);
}

export function extractItemLinks(raw) {
  return extractMarkdownLinks(collectItemLinkTexts(raw).join('\n'));
}

export function cleanContextBody(rawText) {
  if (!rawText) return { summary: '', fullContext: '' };
  const lines = rawText
    .split('\n')
    .filter((line) => !/^\s*-\s+.+\(recommended\)/i.test(line));
  const cleaned = lines.join('\n').replace(/\*\*(.+?)\*\*/g, '$1').trim();
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const summary = paragraphs[0] ?? cleaned.slice(0, 140);
  return { summary, fullContext: cleaned };
}

export function formatRelativeAge(updatedAtMs, nowMs = Date.now()) {
  const diffMin = Math.max(0, Math.round((nowMs - updatedAtMs) / 60000));
  if (diffMin < 1) return { minutes: 0, label: 'Just now' };
  if (diffMin < 60) return { minutes: diffMin, label: `${diffMin}m ago` };
  const hours = Math.round(diffMin / 60);
  if (hours < 24) return { minutes: diffMin, label: `${hours}h ago` };
  const days = Math.round(hours / 24);
  return { minutes: diffMin, label: days === 1 ? 'Yesterday' : `${days}d ago` };
}

export function formatOwnerAnswerComment(decisions, pickedAnswers, freeNote) {
  const note = (freeNote ?? '').trim();
  if (!Array.isArray(decisions) || decisions.length === 0) {
    return note || 'Acknowledged';
  }
  if (decisions.length === 1) {
    const picked = (pickedAnswers[0] ?? '').trim();
    if (picked && note) return `${picked}\n${note}`;
    return picked || note;
  }
  const lines = decisions.flatMap((d, idx) => {
    const ans = (pickedAnswers[idx] ?? '').replace(/\s+/g, ' ').trim();
    if (!ans) return [];
    const qHead = String(d.question ?? '').replace(/\s+/g, ' ').trim();
    return [`${qHead} → ${ans}`];
  });
  if (note) {
    const safeNote = note
      .split('\n')
      .map((l) => (l.includes('→') ? `> ${l}` : l))
      .join('\n');
    lines.push(safeNote);
  }
  return lines.join('\n');
}

function resolveSafeBotAvatar(botsRootDir, folder) {
  if (!botsRootDir || typeof folder !== 'string') return null;
  if (!/^[a-zA-Z0-9._-]+$/.test(folder) || folder === '.' || folder === '..') return null;
  if (!existsSync(botsRootDir)) return null;
  try {
    const realRoot = realpathSync(botsRootDir);
    const candidate = join(realRoot, folder, 'avatar.png');
    if (!existsSync(candidate)) return null;
    const realFile = realpathSync(candidate);
    if (!realFile.startsWith(realRoot + sep) || !statSync(realFile).isFile()) return null;
    return realFile;
  } catch {
    return null;
  }
}

export class PairingRequiredError extends Error {
  constructor() {
    super('Not connected to Orca');
    this.name = 'PairingRequiredError';
    this.code = 'PAIRING_REQUIRED';
  }
}

function failureError(message, reason) {
  const err = new Error(message);
  err.reason = reason;
  return err;
}

export class OrcaPairedRpcClient {
  constructor(pairingFilePath, options = {}) {
    this.pairingFilePath = pairingFilePath;
    this.directOffer = options.offer ?? null;
    this.hostId = options.hostId ?? 'local';
    this.hostName = options.hostName ?? 'local';
    this.isLocal = options.isLocal ?? this.hostId === 'local';
    this.connectTimeoutMs = options.connectTimeoutMs ?? (this.isLocal ? 5000 : 2500);
    this.botsRootDir = this.isLocal
      ? (options.botsRootDir ?? join(homedir(), '.orca', 'bots'))
      : null;
    this.attachmentsRootDir = this.isLocal
      ? (options.attachmentsRootDir ?? defaultItemAttachmentsRoot())
      : null;
    this.recentlyOpenedTabs = new Map();
  }

  readPairing() {
    const raw = this.directOffer ?? JSON.parse(readFileSync(this.pairingFilePath, 'utf8'));
    if (!raw?.endpoint || !raw?.publicKeyB64 || !raw?.deviceToken) {
      throw new Error('The pairing file is incomplete');
    }
    return raw;
  }

  async withSession(fn) {
    const offer = this.readPairing();
    const clientKeys = nacl.box.keyPair();
    const NativeU8 = clientKeys.publicKey.constructor;
    const toNativeU8 = (src) => {
      const out = new NativeU8(src.length);
      out.set(src);
      return out;
    };
    const serverPub = toNativeU8(Buffer.from(offer.publicKeyB64, 'base64'));
    const sharedKey = nacl.box.before(serverPub, clientKeys.secretKey);

    const encrypt = (txt) => {
      const nonce = nacl.randomBytes(24);
      const plainBytes = toNativeU8(Buffer.from(txt, 'utf8'));
      const box = nacl.box.after(plainBytes, nonce, sharedKey);
      const out = new NativeU8(24 + box.length);
      out.set(nonce, 0);
      out.set(box, 24);
      return Buffer.from(out).toString('base64');
    };
    const decrypt = (b64) => {
      const raw = Buffer.from(b64, 'base64');
      if (raw.length < 40) return null;
      const plain = nacl.box.open.after(
        toNativeU8(raw.subarray(24)),
        toNativeU8(raw.subarray(0, 24)),
        sharedKey,
      );
      return plain ? Buffer.from(plain).toString('utf8') : null;
    };

    const timeoutMs = this.connectTimeoutMs;
    const ws = new WebSocket(offer.endpoint);
    try {
      await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(failureError('The Orca WebSocket connection timed out', 'timeout')), timeoutMs);
        ws.once('open', () => { clearTimeout(t); resolve(); });
        ws.once('error', (err) => { clearTimeout(t); reject(err); });
      });

      ws.send(JSON.stringify({
        type: 'e2ee_hello',
        publicKeyB64: Buffer.from(clientKeys.publicKey).toString('base64'),
      }));
      const ready = await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(failureError('Orca did not return e2ee_ready', 'timeout')), timeoutMs);
        ws.once('message', (d) => {
          clearTimeout(t);
          try { resolve(JSON.parse(d.toString())); } catch (e) { reject(e); }
        });
      });
      if (ready?.type !== 'e2ee_ready') {
        throw new Error('The Orca E2EE handshake failed');
      }

      ws.send(
        encrypt(
          JSON.stringify({
            type: 'e2ee_auth',
            deviceToken: offer.deviceToken,
            clientCapabilities: SESSION_CAPABILITIES,
          }),
        ),
      );
      const authRaw = await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(failureError('Orca did not return e2ee_authenticated', 'timeout')), timeoutMs);
        ws.once('message', (d) => { clearTimeout(t); resolve(d.toString()); });
      });
      const authPlain = decrypt(authRaw);
      const authMsg = authPlain ? JSON.parse(authPlain) : null;
      if (authMsg?.type !== 'e2ee_authenticated') {
        throw failureError('Orca rejected the pairing authentication', 'rejected');
      }

      let seq = 0;
      const pending = new Map();
      ws.on('message', (d) => {
        const txt = decrypt(d.toString());
        if (!txt) return;
        let msg;
        try { msg = JSON.parse(txt); } catch { return; }
        if (msg.id && pending.has(msg.id)) {
          const entry = pending.get(msg.id);
          pending.delete(msg.id);
          clearTimeout(entry.timer);
          entry.resolve(msg);
        }
      });

      const call = (method, params = {}) =>
        new Promise((resolve, reject) => {
          const id = `inbox-${Date.now()}-${++seq}`;
          const timer = setTimeout(() => {
            pending.delete(id);
            reject(failureError(`${method} timed out`, 'timeout'));
          }, 10000);
          pending.set(id, { resolve, timer });
          ws.send(encrypt(JSON.stringify({ id, deviceToken: offer.deviceToken, method, params })));
        });

      return await fn(call);
    } finally {
      try { ws.close(); } catch {}
    }
  }

  async fetchAllInbox(nowMs = Date.now()) {
    return this.withSession(async (call) => {
      const botsResp = await call('bots.list', {});
      if (!botsResp.ok) {
        throw new Error(botsResp.error?.message || 'Could not load the bot list');
      }
      await this.enableSessionCaps(call);
      const bots = botsResp.result?.bots ?? [];
      const botProfiles = {};
      const items = [];
      const failedBots = [];
      const imagePathsByUid = new Map();
      const filePathsByUid = new Map();
      const avatarPathsByBot = new Map();
      const remoteAvatarBots = new Map();

      await Promise.all(
        bots.map(async (bot) => {
          const profile = this.buildBotProfile(bot, avatarPathsByBot, remoteAvatarBots);
          botProfiles[bot.name] = profile;

          let listResp;
          try {
            listResp = await call('bots.items.owner.list', {
              botId: bot.id,
              summary: false,
              closedLimit: 5,
            });
          } catch {
            failedBots.push(bot.name);
            return;
          }
          if (!listResp?.ok) {
            failedBots.push(bot.name);
            return;
          }

          for (const raw of listResp.result?.items ?? []) {
            if (raw.status !== 'needs_you') continue;
            const q = raw.question ?? null;
            const decisions = Array.isArray(q?.decisions)
              ? q.decisions.map((d) => ({
                  question: stripAttachmentMentions(d.question),
                  options: (d.replies ?? []).map((r) => splitOptionLabel(r.label, r.detail)),
                }))
              : [];
            const mainQuestion =
              decisions.length === 1
                ? decisions[0].question
                : decisions.length > 1
                  ? `${decisions[0].question} · +${decisions.length - 1} more`
                  : q?.gist || raw.title;

            const { summary, fullContext } = cleanContextBody(
              stripAttachmentMentions(q?.text || raw.description || ''),
            );
            const strippedGist = stripAttachmentMentions(String(q?.gist ?? ''));
            const extractedLinks = extractItemLinks(raw);
            for (const l of raw.links ?? []) {
              if (l.kind === 'url' && typeof l.ref === 'string' && !extractedLinks.some((e) => e.url === l.ref)) {
                extractedLinks.push({ label: 'Open link', url: l.ref });
              }
            }

            const rawImages = Array.isArray(q?.images) ? q.images : [];
            if (rawImages.length > 0) {
              imagePathsByUid.set(
                raw.uid,
                rawImages.map((img) => ({
                  path: img.path,
                  name: img.name || 'image.png',
                  ...(this.isLocal
                    ? {}
                    : { hostId: this.hostId, worktree: `folder:${bot.folderWorkspaceId}` }),
                })),
              );
            }

            const attachmentRefs = extractItemAttachmentRefs(raw);
            const resolvedAttachments = await Promise.all(
              attachmentRefs.map((ref) =>
                this.isLocal
                  ? Promise.resolve(resolveLocalItemAttachment(ref.path, this.attachmentsRootDir))
                  : inspectRemoteItemAttachment(call, ref.path),
              ),
            );
            const itemFiles = [];
            const itemFileEntries = [];
            for (let refIndex = 0; refIndex < attachmentRefs.length; refIndex += 1) {
              const ref = attachmentRefs[refIndex];
              const resolved = resolvedAttachments[refIndex];
              if (!resolved) continue;
              if (resolved.missing) {
                itemFiles.push({name: ref.name, missing: true});
                itemFileEntries.push(null);
                continue;
              }
              if (resolved.unavailable) {
                itemFiles.push({name: ref.name, unavailable: true});
                itemFileEntries.push(null);
                continue;
              }
              const fileIndex = itemFiles.length;
              itemFiles.push({
                name: ref.name,
                size: resolved.size,
                url: `./api/items/${encodeURIComponent(raw.uid)}/files/${fileIndex}`,
              });
              itemFileEntries.push(
                this.isLocal
                  ? {path: resolved.path, name: ref.name}
                  : {hostId: this.hostId, path: ref.path, name: ref.name},
              );
            }
            if (itemFiles.length > 0) filePathsByUid.set(raw.uid, itemFileEntries);

            const age = formatRelativeAge(raw.lastActivityAt || raw.updatedAt || nowMs, nowMs);
            const othersEvNum = parseEventNumber(raw.othersLastEventId || raw.lastEventId);
            const snoozedUntilRaw = Number(raw.snoozedUntil);
            const snoozedUntil = Number.isFinite(snoozedUntilRaw) ? snoozedUntilRaw : 0;
            const baseProject =
              raw.chat?.title && raw.chat.title !== 'Home' ? raw.chat.title : profile.role;
            const projectLabel = this.isLocal ? baseProject : `${this.hostName} · ${baseProject}`;

            items.push({
              uid: raw.uid,
              number: raw.number,
              botId: bot.name,
              orcaBotId: bot.id,
              hostId: this.hostId,
              hostName: this.hostName,
              project: projectLabel,
              title: raw.title,
              questionId: q?.eventId ?? '',
              othersEventNum: othersEvNum,
              snoozedUntil,
              question: stripAttachmentMentions(mainQuestion),
              decisions,
              summary: strippedGist && strippedGist.length > 12 ? strippedGist : summary,
              fullContext,
              options: decisions[0]?.options ?? [],
              links: extractedLinks,
              images: rawImages.map((img, idx) => ({
                name: img.name || `Attached image ${idx + 1}`,
                url: `./api/items/${encodeURIComponent(raw.uid)}/images/${idx}`,
              })),
              ...(itemFiles.length > 0 ? {files: itemFiles} : {}),
              updatedAtMinutesAgo: age.minutes,
              updatedLabel: age.label,
              unread: computeItemUnread(raw, bot),
              status: 'needs_you',
            });
          }
        }),
      );

      if (bots.length > 0 && failedBots.length === bots.length) {
        throw new Error('Could not load the Needs You list from the bots');
      }

      const botOrder = new Map(bots.map((b, idx) => [b.name, idx]));
      failedBots.sort((a, b) => (botOrder.get(a) ?? 999) - (botOrder.get(b) ?? 999));

      items.sort(
        (a, b) => Number(b.unread) - Number(a.unread) || a.updatedAtMinutesAgo - b.updatedAtMinutesAgo,
      );

      return {
        bots: botProfiles,
        items,
        failedBots,
        offlineHosts: [],
        imagePathsByUid,
        filePathsByUid,
        avatarPathsByBot,
        remoteAvatarBots,
      };
    });
  }

  async fetchScheduleHostData() {
    return this.withSession(async (call) => {
      const [automationsResp, worktreesResp, botsResp, reposResp] = await Promise.all([
        call('automation.list', {}),
        call('worktree.ps', {}).catch(() => null),
        call('bots.list', {}).catch(() => null),
        call('repo.list', {}).catch(() => null),
      ]);
      if (!automationsResp?.ok) {
        throw new Error(automationsResp?.error?.message || 'Could not load the schedule');
      }
      const bots =
        botsResp?.ok && Array.isArray(botsResp.result?.bots) ? botsResp.result.bots : [];
      const botProfiles = {};
      const avatarPathsByBot = new Map();
      const remoteAvatarBots = new Map();
      for (const bot of bots) {
        if (typeof bot?.name !== 'string' || !bot.name) continue;
        botProfiles[bot.name] = this.buildBotProfile(bot, avatarPathsByBot, remoteAvatarBots);
      }
      return {
        automations: Array.isArray(automationsResp.result?.automations)
          ? automationsResp.result.automations
          : [],
        worktrees:
          worktreesResp?.ok && Array.isArray(worktreesResp.result?.worktrees)
            ? worktreesResp.result.worktrees
            : [],
        bots,
        repos: reposResp?.ok && Array.isArray(reposResp.result?.repos) ? reposResp.result.repos : [],
        botProfiles,
        avatarPathsByBot,
        remoteAvatarBots,
      };
    });
  }

  async fetchScheduleFinishedHostData({now = Date.now()} = {}) {
    return this.withSession(async (call) => {
      const [automationsResp, worktreesResp, botsResp, reposResp] = await Promise.all([
        call('automation.list', {}),
        call('worktree.ps', {}).catch(() => null),
        call('bots.list', {}).catch(() => null),
        call('repo.list', {}).catch(() => null),
      ]);
      if (!automationsResp?.ok) {
        throw new Error(automationsResp?.error?.message || 'Could not load the schedule');
      }
      const cutoff = scheduleFinishedCutoff(now);
      const runs = [];
      let cursor = null;
      for (let pageIndex = 0; pageIndex < 40; pageIndex += 1) {
        const params = {limit: 25, ...(cursor ? {cursor} : {})};
        const runsResp = await call('automation.runs', params).catch(() => null);
        if (!runsResp?.ok) break;
        const result = runsResp.result ?? runsResp;
        const pageRuns = Array.isArray(result?.runs)
          ? result.runs
          : Array.isArray(result)
            ? result
            : [];
        runs.push(...pageRuns);
        const nextCursor = result?.nextCursor ?? result?.cursor ?? null;
        if (
          pageRuns.some((run) => {
            const at =
              typeof run?.createdAt === 'number'
                ? run.createdAt
                : typeof run?.startedAt === 'number'
                  ? run.startedAt
                  : typeof run?.dispatchedAt === 'number'
                    ? run.dispatchedAt
                    : null;
            return at !== null && at < cutoff;
          })
        ) {
          break;
        }
        if (typeof nextCursor !== 'string' || !nextCursor) break;
        cursor = nextCursor;
      }
      const bots =
        botsResp?.ok && Array.isArray(botsResp.result?.bots) ? botsResp.result.bots : [];
      return {
        automations: Array.isArray(automationsResp.result?.automations)
          ? automationsResp.result.automations
          : [],
        worktrees:
          worktreesResp?.ok && Array.isArray(worktreesResp.result?.worktrees)
            ? worktreesResp.result.worktrees
            : [],
        bots,
        repos: reposResp?.ok && Array.isArray(reposResp.result?.repos) ? reposResp.result.repos : [],
        runs,
        now,
      };
    });
  }

  async fetchScheduleItemDetail({id}) {
    if (typeof id !== 'string' || !id.trim()) return null;
    if (id.startsWith('run:')) {
      const rest = id.slice(4);
      const splitAt = rest.lastIndexOf(':');
      if (splitAt <= 0 || splitAt === rest.length - 1) return null;
      const automationId = rest.slice(0, splitAt);
      const runId = rest.slice(splitAt + 1);
      return this.withSession(async (call) => {
        const [runResp, showResp, worktreesResp, botsResp, reposResp] = await Promise.all([
          call('automation.runs', {automationId, runId}),
          call('automation.show', {id: automationId}).catch(() => null),
          call('worktree.ps', {}).catch(() => null),
          call('bots.list', {}).catch(() => null),
          call('repo.list', {}).catch(() => null),
        ]);
        if (!runResp?.ok) return null;
        const run = runResp.result?.run ?? runResp.result;
        if (!run || typeof run !== 'object') return null;
        const automation = showResp?.ok
          ? (showResp.result?.automation ?? showResp.result ?? null)
          : null;
        const worktrees =
          worktreesResp?.ok && Array.isArray(worktreesResp.result?.worktrees)
            ? worktreesResp.result.worktrees
            : [];
        const bots =
          botsResp?.ok && Array.isArray(botsResp.result?.bots) ? botsResp.result.bots : [];
        const repos =
          reposResp?.ok && Array.isArray(reposResp.result?.repos) ? reposResp.result.repos : [];
        return buildRunTaskDetail({
          id,
          automationId,
          run,
          automation,
          bots,
          worktrees,
          repos,
          hostId: this.hostId,
          hostName: this.hostName,
        });
      });
    }
    return this.withSession(async (call) => {
      const [worktreesResp, botsResp] = await Promise.all([
        call('worktree.ps', {}),
        call('bots.list', {}).catch(() => null),
      ]);
      if (!worktreesResp?.ok) return null;
      const worktrees = Array.isArray(worktreesResp.result?.worktrees)
        ? worktreesResp.result.worktrees
        : [];
      const bots =
        botsResp?.ok && Array.isArray(botsResp.result?.bots) ? botsResp.result.bots : [];
      return findWorktreeAgentDetail({
        id,
        hostId: this.hostId,
        hostName: this.hostName,
        worktrees,
        bots,
      });
    });
  }

  async loadAutomationMutationState(call, id) {
    const shown = await call('automation.show', { id });
    if (!shown?.ok) throw new Error(shown?.error?.message || 'Automation not found');
    return {
      automation: shown.result?.automation ?? {},
      owner: shown.result?.owner ?? null,
    };
  }

  async updateScheduleAutomation({ id, dueAt, enabled, memo }) {
    return this.withSession(async (call) => {
      const { automation, owner } = await this.loadAutomationMutationState(call, id);
      const updates = {};
      if (dueAt !== undefined) updates.once = { by: dueAt };
      if (enabled !== undefined) updates.enabled = enabled;
      if (memo !== undefined) updates.prompt = appendOwnerMemo(automation.prompt, memo);
      const resp = await call('automation.update', {
        id,
        ...(owner ? { expectedOwner: owner } : {}),
        updates,
      });
      if (!resp?.ok) throw new Error(resp?.error?.message || 'Could not update the schedule');
      return resp.result ?? {};
    });
  }

  async runScheduleAutomation({ id }) {
    return this.withSession(async (call) => {
      const { owner } = await this.loadAutomationMutationState(call, id);
      const resp = await call('automation.runNow', {
        id,
        ...(owner ? { expectedOwner: owner } : {}),
      });
      if (!resp?.ok) throw new Error(resp?.error?.message || 'Could not run the schedule now');
      return resp.result ?? {};
    });
  }

  async removeScheduleAutomation({ id }) {
    return this.withSession(async (call) => {
      const { owner } = await this.loadAutomationMutationState(call, id);
      const resp = await call('automation.delete', {
        id,
        ...(owner ? { expectedOwner: owner } : {}),
      });
      if (!resp?.ok) throw new Error(resp?.error?.message || 'Could not remove the schedule');
      return resp.result ?? {};
    });
  }

  async readBotAvatar(orcaBotId) {
    return this.withSession(async (call) => {
      const resp = await call('bots.avatar.read', { botId: orcaBotId });
      if (!resp?.ok || typeof resp.result?.png !== 'string' || !resp.result.png) {
        return null;
      }
      return Buffer.from(resp.result.png, 'base64');
    });
  }

  async readImage({ worktree, path }) {
    return this.withSession(async (call) => {
      const resp = await call('files.readChatImage', { worktree, path });
      if (!resp?.ok) {
        throw new Error(resp?.error?.message || 'Could not load the image');
      }
      return { data: Buffer.from(resp.result.content, 'base64'), type: resp.result.mimeType };
    });
  }

  async readItemFile({ path }) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const chunks = [];
      let offset = 0;
      let size = null;
      for (let guard = 0; guard < 1024; guard += 1) {
        const resp = await call('agentSessionAttachment.readTextChunk', {
          path,
          offset,
          length: REMOTE_ATTACHMENT_READ_CHUNK_BYTES,
        });
        if (!resp?.ok || typeof resp.result?.contentBase64 !== 'string') {
          throw new Error(resp?.error?.message || 'Could not load the attachment');
        }
        const chunk = Buffer.from(resp.result.contentBase64, 'base64');
        if (Number.isFinite(Number(resp.result.size))) size = Number(resp.result.size);
        if (chunk.length > 0) chunks.push(chunk);
        offset += chunk.length;
        if (resp.result.eof === true || chunk.length === 0) break;
        if (size !== null && offset >= size) break;
      }
      const data = Buffer.concat(chunks);
      if (size !== null && data.length !== size) {
        throw new Error('Attachment changed');
      }
      return {data};
    });
  }

  async markItem({ orcaBotId, uid, seen, unread }) {
    return this.withSession(async (call) => {
      const markObj = {};
      if (typeof seen === 'number' && seen > 0) markObj.seen = seen;
      if (typeof unread === 'number' && unread > 0) markObj.unread = unread;
      const resp = await call('bots.items.owner.mark', {
        botId: orcaBotId,
        marks: { [uid]: markObj },
      });
      if (!resp.ok) {
        throw failureError(resp.error?.message || 'Could not update the read state', 'rejected');
      }
      return resp.result;
    });
  }

  async submitAnswer({
    orcaBotId,
    itemNumber,
    text,
    questionId,
    requestId,
    attachments = [],
  }) {
    return this.withSession(async (call) => {
      const list = Array.isArray(attachments) ? attachments : [];
      let finalText = text;
      let imagePaths = null;
      if (list.length > 0) {
        const capabilities = await this.readHostCapabilities(call);
        const acceptsImages = capabilities.includes(BOTS_ITEM_COMMENT_ATTACHMENTS_CAPABILITY);
        const usesItemStaging =
          acceptsImages && capabilities.includes(BOTS_ITEM_ATTACHMENT_STAGING_CAPABILITY);
        const uploadTarget = usesItemStaging
          ? { item: String(itemNumber) }
          : { sessionId: await this.resolveItemChatId(call, orcaBotId, itemNumber) };
        const uploaded = [];
        for (const attachment of list) {
          uploaded.push(await this.uploadAttachment(call, uploadTarget, attachment));
        }
        const paths = uploaded.map((item) => item.path);
        if (acceptsImages) {
          imagePaths = paths;
        } else {
          finalText = appendOrcaPathMentions(text, paths);
        }
      }
      const resp = await call('bots.items.owner.comment', {
        botId: orcaBotId,
        item: String(itemNumber),
        text: finalText,
        requestId,
        ...(questionId ? { questionId } : {}),
        ...(imagePaths && imagePaths.length > 0 ? { images: imagePaths } : {}),
      });
      if (!resp.ok) {
        throw failureError(resp.error?.message || 'Could not send the reply to Orca', 'rejected');
      }
      return resp.result;
    });
  }

  async readHostCapabilities(call) {
    const resp = await call('status.get', {}).catch(() => null);
    if (!resp?.ok || !Array.isArray(resp.result?.capabilities)) return [];
    return resp.result.capabilities.filter((cap) => typeof cap === 'string');
  }

  async resolveItemChatId(call, orcaBotId, itemNumber) {
    const resp = await call('bots.items.owner.show', {
      botId: orcaBotId,
      item: String(itemNumber),
    });
    const chatId = resp?.ok ? resp.result?.item?.chat?.id : null;
    if (typeof chatId !== 'string' || !chatId) {
      throw new Error(resp?.error?.message || 'Could not load the chat for this item');
    }
    return chatId;
  }

  async enableSessionCaps(call) {
    await call('runtime.clientCapabilities.update', {
      clientCapabilities: SESSION_CAPABILITIES,
    }).catch(() => {});
  }

  buildBotProfile(bot, avatarPathsByBot, remoteAvatarBots) {
    const name = String(bot.name ?? bot.id ?? '?');
    const meta = {
      role: 'Bot',
      monogram: botMonogram(name),
      toneClass: botToneClass(name),
    };
    const avatarPath = resolveSafeBotAvatar(this.botsRootDir, bot.folder);
    const rev = String(bot.avatarRevision ?? 1);
    let avatarUrl;
    if (avatarPath) {
      avatarPathsByBot?.set(bot.name, avatarPath);
      avatarUrl = `./api/bots/${encodeURIComponent(bot.name)}/avatar?rev=${encodeURIComponent(rev)}`;
    } else if (typeof bot.avatar === 'string' && bot.avatar.startsWith('upload:')) {
      remoteAvatarBots?.set(bot.name, {
        hostId: this.hostId,
        orcaBotId: bot.id,
        rev,
      });
      avatarUrl = `./api/bots/${encodeURIComponent(bot.name)}/avatar?rev=${encodeURIComponent(rev)}`;
    }
    return {
      id: bot.name,
      orcaBotId: bot.id,
      hostId: this.hostId,
      hostName: this.hostName,
      name: bot.name,
      ...meta,
      ...(avatarUrl ? { avatarUrl } : {}),
    };
  }

  async readActivityMarks(call) {
    const uiResp = await call('ui.get', {}).catch(() => null);
    const ui = uiResp?.ok ? uiResp.result?.ui : null;
    if (
      ui &&
      ui.acknowledgedAgentsByPaneKey &&
      typeof ui.acknowledgedAgentsByPaneKey === 'object'
    ) {
      return {
        acknowledgedAgentsByPaneKey: ui.acknowledgedAgentsByPaneKey,
        manuallyUnreadTurnsByPaneKey:
          ui.manuallyUnreadTurnsByPaneKey &&
          typeof ui.manuallyUnreadTurnsByPaneKey === 'object'
            ? ui.manuallyUnreadTurnsByPaneKey
            : {},
      };
    }
    const marksResp = await call('agentActivity.marks', {}).catch(() => null);
    const marks = marksResp?.ok ? marksResp.result?.marks : null;
    if (marks && typeof marks === 'object') {
      return {
        acknowledgedAgentsByPaneKey:
          marks.acknowledgedAgentsByPaneKey &&
          typeof marks.acknowledgedAgentsByPaneKey === 'object'
            ? marks.acknowledgedAgentsByPaneKey
            : {},
        manuallyUnreadTurnsByPaneKey:
          marks.manuallyUnreadTurnsByPaneKey &&
          typeof marks.manuallyUnreadTurnsByPaneKey === 'object'
            ? marks.manuallyUnreadTurnsByPaneKey
            : {},
      };
    }
    return {acknowledgedAgentsByPaneKey: {}, manuallyUnreadTurnsByPaneKey: {}};
  }

  async fetchBotChats(nowMs = Date.now()) {
    return this.withSession(async (call) => {
      const botsResp = await call('bots.list', {});
      if (!botsResp.ok) {
        throw new Error(botsResp.error?.message || 'Could not load the bot list');
      }
      await this.enableSessionCaps(call);
      const bots = botsResp.result?.bots ?? [];
      const avatarPathsByBot = new Map();
      const remoteAvatarBots = new Map();
      const activityMarks = await this.readActivityMarks(call);

      const groups = await Promise.all(
        bots.map(async (bot) => {
          const profile = this.buildBotProfile(bot, avatarPathsByBot, remoteAvatarBots);
          const [treeResp, listResp] = await Promise.all([
            call('bots.chatTree', { botId: bot.id }).catch(() => null),
            call('bots.chats', { botId: bot.id }).catch(() => null),
          ]);

          const treeChats = Array.isArray(treeResp?.result?.chats) ? treeResp.result.chats : [];
          const listChats = Array.isArray(listResp?.result?.chats) ? listResp.result.chats : [];

          const treeById = new Map(treeChats.map((c) => [c.chatId, c]));
          const listById = new Map(listChats.map((c) => [c.id, c]));
          const allIds = Array.from(new Set([...treeById.keys(), ...listById.keys()]));
          const recentSet = new Set();
          for (const [sid, createdMs] of this.recentlyOpenedTabs.entries()) {
            if (nowMs - createdMs < 2 * 3600_000) recentSet.add(sid);
            else this.recentlyOpenedTabs.delete(sid);
          }

          let homeChat = null;
          const subChats = [];

          for (const cid of allIds) {
            if (!cid) continue;
            const tc = treeById.get(cid);
            const lc = listById.get(cid);
            const isHome = Boolean(lc?.home || tc?.origin === 'home' || lc?.title === 'Home');
            const isClosed = Boolean(tc?.closed ?? lc?.closed);
            if (isClosed && !isHome) continue;
            if (!isHome && treeChats.length > 0 && !shouldIncludeSubChatInTree(tc, recentSet)) {
              continue;
            }

            const updatedAtMs = Number(tc?.lastActiveAt || lc?.lastActivityAt || 0);
            const age = formatRelativeAge(updatedAtMs || nowMs, nowMs);
            const rawPreview = tc?.preview || lc?.lastSaid || lc?.lastAsked || '';
            const preview = summarizeChatPreview(rawPreview);
            const liveRaw = String(tc?.live || 'idle');
            const live =
              liveRaw === 'replying' || liveRaw === 'running' || liveRaw === 'working'
                ? 'replying'
                : 'idle';
            const unread = shouldMarkChatUnread(tc, lc, live);

            const summary = {
              sessionId: cid,
              title: isHome ? 'Home' : String(tc?.title || lc?.title || 'Thread').trim() || 'Thread',
              isHome,
              live,
              unread,
              preview,
              updatedAtMs,
              updatedLabel: updatedAtMs > 0 ? age.label : '',
            };

            if (isHome) {
              if (!homeChat || summary.updatedAtMs >= homeChat.updatedAtMs) {
                homeChat = summary;
              }
            } else {
              subChats.push(summary);
            }
          }

          const candidateUnreads = [
            ...(homeChat?.unread ? [homeChat] : []),
            ...subChats.filter((c) => c.unread),
          ];
          if (candidateUnreads.length > 0) {
            await Promise.all(
              candidateUnreads.map(async (entry) => {
                const histResp = await call('agentSession.history', {
                  sessionId: entry.sessionId,
                  direction: 'tail',
                  limit: 20,
                }).catch(() => null);
                const tailItems = histResp?.result?.page?.items;
                if (histResp?.ok && Array.isArray(tailItems)) {
                  entry.unread = hasUnreadAssistantReplyInTail(tailItems);
                  if (entry.unread) {
                    const paneKey = paneKeyForSession(entry.sessionId);
                    const acknowledgedAt = Number(
                      activityMarks.acknowledgedAgentsByPaneKey[paneKey] ?? 0,
                    );
                    const manuallyUnreadAt = Number(
                      activityMarks.manuallyUnreadTurnsByPaneKey[paneKey] ?? 0,
                    );
                    const observedAt = latestEffectiveAssistantObservedAt(tailItems);
                    if (
                      Number.isFinite(acknowledgedAt) &&
                      acknowledgedAt > 0 &&
                      observedAt !== null &&
                      acknowledgedAt >= observedAt &&
                      acknowledgedAt > manuallyUnreadAt
                    ) {
                      entry.unread = false;
                    }
                  }
                }
              }),
            );
          }

          subChats.sort(
            (a, b) =>
              Number(b.live !== 'idle') - Number(a.live !== 'idle') ||
              Number(b.unread) - Number(a.unread) ||
              b.updatedAtMs - a.updatedAtMs,
          );
          const trimmedSubs = subChats.slice(0, 24);
          const unreadCount =
            (homeChat?.unread ? 1 : 0) + trimmedSubs.filter((c) => c.unread).length;
          const latestAtMs = Math.max(
            homeChat?.updatedAtMs ?? 0,
            trimmedSubs[0]?.updatedAtMs ?? 0,
          );

          return {
            groupKey: `${this.hostId}::${bot.id}`,
            botId: bot.name,
            orcaBotId: bot.id,
            hostId: this.hostId,
            hostName: this.hostName,
            bot: profile,
            homeChat,
            subChats: trimmedSubs,
            unreadCount,
            latestAtMs,
          };
        }),
      );

      groups.sort(
        (a, b) => Number(b.unreadCount > 0) - Number(a.unreadCount > 0) || b.latestAtMs - a.latestAtMs,
      );

      return {
        groups,
        avatarPathsByBot,
        remoteAvatarBots,
      };
    });
  }

  async fetchChatThread({ sessionId, limit = 100, before } = {}) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const safeLimit = Math.min(100, Math.max(20, Number(limit) || 100));
      const countConversational = (arr) =>
        arr.filter(
          (it) =>
            it?.body?.kind === 'message' &&
            (it.body.role === 'user' || it.body.role === 'assistant'),
        ).length;
      const collectSubmissions = (pageFrames) => {
        const submissions = [];
        const seenSubmissionIds = new Set();
        for (const pageFrame of pageFrames) {
          for (const sub of Array.isArray(pageFrame?.submissions) ? pageFrame.submissions : []) {
            const clientMessageId =
              typeof sub?.clientMessageId === 'string' ? sub.clientMessageId : '';
            if (!clientMessageId || seenSubmissionIds.has(clientMessageId)) continue;
            seenSubmissionIds.add(clientMessageId);
            submissions.push({
              clientMessageId,
              dispatchState: typeof sub?.dispatchState === 'string' ? sub.dispatchState : '',
              providerItemId:
                typeof sub?.providerItemId === 'string' && sub.providerItemId
                  ? sub.providerItemId
                  : null,
              ...(typeof sub?.queuedMessageId === 'string' && sub.queuedMessageId
                ? {queuedMessageId: sub.queuedMessageId}
                : {}),
              ...(typeof sub?.reason === 'string' && sub.reason ? {reason: sub.reason} : {}),
            });
          }
        }
        return submissions;
      };
      const mergePages = (lists) => {
        const seenIds = new Set();
        const merged = [];
        for (const list of lists) {
          for (const it of list) {
            const id = it?.itemId;
            if (id && seenIds.has(id)) continue;
            if (id) seenIds.add(id);
            merged.push(it);
          }
        }
        return merged;
      };

      if (before) {
        const pages = [];
        const pageFrames = [];
        let cursor = String(before);
        let totalMsgs = 0;
        let lastPage = null;
        for (let step = 0; step < 4 && cursor; step += 1) {
          const olderResp = await call('agentSession.history', {
            sessionId,
            direction: 'before',
            cursor,
            limit: 100,
          }).catch(() => null);
          if (!olderResp?.ok || !olderResp.result?.page) {
            throw new Error(
              olderResp?.error?.message || 'Could not load the chat history',
            );
          }
          const olderPage = olderResp.result.page;
          const olderItems = Array.isArray(olderPage.items) ? olderPage.items : [];
          if (olderItems.length === 0) {
            cursor = null;
            break;
          }
          pages.unshift(olderItems);
          pageFrames.unshift(olderPage);
          totalMsgs += countConversational(olderItems);
          lastPage = olderPage;
          cursor = olderPage?.hasOlder ? olderPage?.window?.nextCursor ?? null : null;
          if (totalMsgs >= 24) break;
        }
        const nextCursor = cursor ?? null;
        return {
          sessionId: lastPage?.sessionId || sessionId,
          fence: null,
          working: false,
          rawItems: mergePages(pages),
          submissions: collectSubmissions(pageFrames),
          queuedMessages: [],
          queuedMessageSendSupported: false,
          acknowledgedAt: 0,
          hasOlder: Boolean(nextCursor),
          olderCursor: nextCursor,
        };
      }

      const [resp, activityMarks, hostCapabilities] = await Promise.all([
        call('agentSession.history', {
          sessionId,
          direction: 'tail',
          limit: safeLimit,
        }),
        this.readActivityMarks(call),
        this.readHostCapabilities(call),
      ]);
      if (!resp?.ok || !resp.result?.page) {
        throw new Error(resp?.error?.message || 'Could not load the chat history');
      }
      const headPage = resp.result.page;
      const headItems = Array.isArray(headPage.items) ? headPage.items : [];
      const resolvedSessionId = headPage.sessionId || sessionId;
      const paneKey = paneKeyForSession(resolvedSessionId);
      const acknowledgedAt = Number(
        activityMarks.acknowledgedAgentsByPaneKey[paneKey] ?? 0,
      );
      const olderCursor =
        headPage.hasOlder && typeof headPage.window?.nextCursor === 'string'
          ? headPage.window.nextCursor
          : null;
      return {
        sessionId: resolvedSessionId,
        fence: headPage.fence ?? null,
        working: Boolean(headPage.working),
        rawItems: headItems,
        submissions: collectSubmissions([headPage]),
        queuedMessages: Array.isArray(headPage.queuedMessages) ? headPage.queuedMessages : [],
        queuedMessageSendSupported: hostCapabilities.includes(QUEUED_MESSAGES_RUNTIME_CAPABILITY),
        acknowledgedAt: Number.isFinite(acknowledgedAt) && acknowledgedAt > 0 ? acknowledgedAt : 0,
        hasOlder: Boolean(olderCursor),
        olderCursor,
      };
    });
  }

  async readVisualImageAsDataUrl(call, sessionId, src) {
    const maxBytes = 8 * 1024 * 1024;
    const chunks = [];
    let offset = 0;
    let mimeType = 'image/png';
    let totalSize = null;
    for (let guard = 0; guard < 64; guard += 1) {
      const resp = await call('agentSession.readVisualImage', {
        sessionId,
        src,
        offset,
        maxBytes,
      }).catch(() => null);
      if (!resp?.ok || !resp.result?.ok || typeof resp.result.base64 !== 'string') {
        return null;
      }
      if (typeof resp.result.mimeType === 'string' && resp.result.mimeType) {
        mimeType = resp.result.mimeType;
      }
      if (typeof resp.result.sizeBytes === 'number') {
        totalSize = resp.result.sizeBytes;
      }
      const chunkBuf = Buffer.from(resp.result.base64, 'base64');
      if (chunkBuf.byteLength === 0) break;
      chunks.push(chunkBuf);
      offset += chunkBuf.byteLength;
      if (totalSize === null || offset >= totalSize) break;
    }
    if (chunks.length === 0) return null;
    return `data:${mimeType};base64,${Buffer.concat(chunks).toString('base64')}`;
  }

  async readChatVisual({ sessionId, file }) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const resp = await call('agentSession.readVisual', { sessionId, file });
      if (!resp?.ok || !resp.result?.ok) {
        throw new Error(resp?.result?.error || resp?.error?.message || 'Could not load the visual');
      }
      let html =
        typeof resp.result.html === 'string'
          ? resp.result.html
          : typeof resp.result.content === 'string'
            ? resp.result.content
            : typeof resp.result.text === 'string'
              ? resp.result.text
              : '';

      if (html) {
        const localSrcSet = new Set();
        const isLocalVisualAsset = (val) => {
          const trimmed = String(val || '').trim();
          if (!trimmed) return false;
          return !/^(?:https?:|data:|blob:|mailto:|javascript:|\/\/|#)/i.test(trimmed);
        };
        for (const m of html.matchAll(/<img\b[^>]*?\bsrc=(["'])([^"']+)\1/gi)) {
          if (isLocalVisualAsset(m[2]) && localSrcSet.size < 16) localSrcSet.add(m[2]);
        }
        for (const m of html.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)) {
          if (isLocalVisualAsset(m[2]) && localSrcSet.size < 16) localSrcSet.add(m[2]);
        }
        if (localSrcSet.size > 0) {
          const resolvedMap = new Map();
          await Promise.all(
            Array.from(localSrcSet).map(async (src) => {
              const dataUrl = await this.readVisualImageAsDataUrl(call, sessionId, src);
              if (dataUrl) resolvedMap.set(src, dataUrl);
            }),
          );
          if (resolvedMap.size > 0) {
            html = html.replace(
              /(<img\b[^>]*?\bsrc=(["']))([^"']+)(\2)/gi,
              (full, pre, _q, src, post) =>
                resolvedMap.has(src) ? `${pre}${resolvedMap.get(src)}${post}` : full,
            );
            html = html.replace(
              /(url\(\s*(['"]?))([^'")]+)(\2\s*\))/gi,
              (full, pre, _q, src, post) =>
                resolvedMap.has(src) ? `${pre}${resolvedMap.get(src)}${post}` : full,
            );
          }
        }
      }
      return { ok: true, html };
    });
  }

  async readChatAttachment({ path, orcaBotId }) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const resp = await call('agentSessionAttachment.read', { path }).catch(() => null);
      if (resp?.ok && typeof resp.result?.content === 'string') {
        return {
          data: Buffer.from(resp.result.content, 'base64'),
          mimeType:
            typeof resp.result.mimeType === 'string' && resp.result.mimeType
              ? resp.result.mimeType
              : 'image/png',
        };
      }
      const botsResp = await call('bots.list', {}).catch(() => null);
      const bots = Array.isArray(botsResp?.result?.bots) ? botsResp.result.bots : [];
      const targetBot =
        (orcaBotId ? bots.find((b) => b.id === orcaBotId) : null) ||
        bots.find((b) => typeof b?.folderWorkspaceId === 'string' && b.folderWorkspaceId);
      if (targetBot?.folderWorkspaceId) {
        const imgResp = await call('files.readChatImage', {
          worktree: `folder:${targetBot.folderWorkspaceId}`,
          path,
        }).catch(() => null);
        if (imgResp?.ok && typeof imgResp.result?.content === 'string') {
          return {
            data: Buffer.from(imgResp.result.content, 'base64'),
            mimeType:
              typeof imgResp.result.mimeType === 'string' && imgResp.result.mimeType
                ? imgResp.result.mimeType
                : 'image/png',
          };
        }
      }
      throw new Error(resp?.error?.message || 'Could not load the attached image');
    });
  }

  async uploadSessionAttachment(call, sessionId, attachment) {
    return this.uploadAttachment(call, {sessionId}, attachment);
  }

  async uploadAttachment(call, target, attachment) {
    const safeName = normalizeUploadFileName(attachment?.name, attachment?.mimeType);
    const b64 = String(attachment?.contentBase64 || '').replace(/\s+/g, '');
    if (!b64) {
      throw new Error(`${safeName} is empty`);
    }
    const buf = Buffer.from(b64, 'base64');
    if (buf.byteLength === 0) {
      throw new Error(`Could not read ${safeName}`);
    }
    if (buf.byteLength > MAX_SINGLE_ATTACHMENT_BYTES) {
      throw new Error(`${safeName} is larger than 20 MB and cannot be sent`);
    }
    const startResp = await call('agentSessionAttachment.uploadStart', {
      ...target,
      name: safeName,
      byteLength: buf.byteLength,
    });
    const uploadId = startResp?.result?.uploadId;
    if (!startResp?.ok || typeof uploadId !== 'string' || !uploadId) {
      throw new Error(startResp?.error?.message || `Could not start uploading ${safeName}`);
    }
    try {
      for (let offset = 0; offset < buf.byteLength; offset += ATTACHMENT_CHUNK_BYTES) {
        const chunk = buf.subarray(offset, Math.min(buf.byteLength, offset + ATTACHMENT_CHUNK_BYTES));
        const appResp = await call('agentSessionAttachment.uploadAppend', {
          uploadId,
          offset,
          contentBase64: chunk.toString('base64'),
        });
        if (!appResp?.ok) {
          throw new Error(appResp?.error?.message || `Transferring ${safeName} failed`);
        }
      }
      const commitResp = await call('agentSessionAttachment.uploadCommit', { uploadId });
      const committedPath = commitResp?.result?.path;
      if (!commitResp?.ok || typeof committedPath !== 'string' || !committedPath) {
        throw new Error(commitResp?.error?.message || `Saving ${safeName} failed`);
      }
      const finalName =
        typeof commitResp.result?.name === 'string' && commitResp.result.name
          ? commitResp.result.name
          : safeName;
      const ext = extname(committedPath).toLowerCase();
      return {
        path: committedPath,
        name: finalName,
        isImage: IMAGE_ATTACHMENT_EXTS.has(ext),
      };
    } catch (err) {
      await call('agentSessionAttachment.uploadAbort', { uploadId }).catch(() => {});
      throw err;
    }
  }

  async openHomeChat({ orcaBotId }) {
    return this.withSession(async (call) => {
      const resp = await call('bots.chat.open', { botId: orcaBotId });
      if (!resp?.ok || !resp.result?.sessionId) {
        throw new Error(resp?.error?.message || 'Could not open the Home chat');
      }
      return { sessionId: resp.result.sessionId };
    });
  }

  async startBotSubChat({ orcaBotId }) {
    return this.withSession(async (call) => {
      const newChatId = randomUUID();
      const resp = await call('bots.session.start', { botId: orcaBotId, newChatId });
      if (!resp?.ok || !resp.result?.sessionId) {
        throw new Error(resp?.error?.message || 'Could not create a new thread');
      }
      this.recentlyOpenedTabs.set(resp.result.sessionId, Date.now());
      return { sessionId: resp.result.sessionId };
    });
  }

  async closeBotSubChat({ sessionId }) {
    return this.withSession(async (call) => {
      const resp = await call('agentSession.close', { sessionId });
      if (!resp?.ok) {
        throw new Error(resp?.error?.message || 'Could not close the subchat');
      }
      this.recentlyOpenedTabs.delete(sessionId);
      return { ok: true };
    });
  }

  async markChatSeen({ sessionId }) {
    return this.withSession(async (call) => {
      const paneKey = paneKeyForSession(sessionId);
      const [resp] = await Promise.all([
        call('agentActivity.setRead', {
          paneKeys: [paneKey],
          read: true,
          upToTimestamp: Date.now(),
        }),
        call('bots.chats.seen', { sessionIds: [sessionId] }).catch(() => null),
      ]);
      if (!resp?.ok) {
        throw new Error(resp?.error?.message || 'Could not update the read state');
      }
      return { ok: true };
    });
  }

  async transcribeVoice({ pcm16Base64, sampleRate = 16000 }) {
    const cleanB64 = String(pcm16Base64 || '').replace(/\s+/g, '');
    const buf = Buffer.from(cleanB64, 'base64');
    if (buf.byteLength < 2 || buf.byteLength % 2 !== 0) {
      throw new Error('The audio data is empty or invalid');
    }
    const sr = Number(sampleRate);
    if (!Number.isFinite(sr) || sr < 8000 || sr > 48000) {
      throw new Error('Invalid audio sample rate');
    }
    const maxBytes = Math.floor(sr * 2 * 30);
    const trimmed =
      buf.byteLength > maxBytes ? buf.subarray(0, maxBytes - (maxBytes % 2)) : buf;
    return this.withSession(async (call) => {
      const dictationId = `voice-${randomUUID()}`;
      const startResp = await call('speech.dictation.start', { dictationId });
      if (!startResp?.ok) {
        throw new Error(startResp?.error?.message || 'Could not start speech recognition');
      }
      try {
        const chunkBytes = 64_000;
        let seq = 0;
        for (let offset = 0; offset < trimmed.byteLength; offset += chunkBytes) {
          const slice = trimmed.subarray(
            offset,
            Math.min(trimmed.byteLength, offset + chunkBytes),
          );
          const chunkResp = await call('speech.dictation.chunk', {
            dictationId,
            audioBase64: slice.toString('base64'),
            sampleRate: sr,
            seq: seq++,
          });
          if (!chunkResp?.ok) {
            throw new Error(chunkResp?.error?.message || 'Could not send the audio data');
          }
        }
        const finishResp = await call('speech.dictation.finish', { dictationId });
        if (!finishResp?.ok) {
          throw new Error(finishResp?.error?.message || 'Could not transcribe the audio');
        }
        return { text: String(finishResp.result?.text ?? '').trim() };
      } catch (err) {
        await call('speech.dictation.cancel', { dictationId }).catch(() => {});
        throw err;
      }
    });
  }

  async sendChatMessage({
    sessionId,
    text,
    attachments = [],
    clientOperationId,
    expectedRuntimeFence,
  }) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const cleanText = String(text || '').trimEnd();
      const uploaded = [];
      for (const att of Array.isArray(attachments) ? attachments : []) {
        uploaded.push(await this.uploadSessionAttachment(call, sessionId, att));
      }
      const imageUploads = uploaded.filter((u) => u.isImage);
      const fileUploads = uploaded.filter((u) => !u.isImage);
      const fileLines = fileUploads.map((f) => `[Attachment: ${f.name} (${f.path})]`);
      const combinedText = [cleanText, ...fileLines]
        .filter((part) => part.trim().length > 0)
        .join('\n');
      const blocks = [
        ...(combinedText.trim().length > 0 ? [{ type: 'text', text: combinedText }] : []),
        ...imageUploads.map((img) => ({ type: 'image-ref', path: img.path })),
      ];
      if (blocks.length === 0) {
        throw new Error('The message is empty');
      }
      const opId = normalizeDurableOperationId(
        clientOperationId,
        sessionId,
        JSON.stringify(blocks),
      );
      const delivery = 'queue-if-active';
      const messageBody = {
        kind: 'message',
        role: 'user',
        blocks,
      };
      const payloadFingerprint = computeOrcaOperationFingerprint({
        method: 'agentSession.send',
        sessionId,
        fields: {
          body: messageBody,
          delivery,
        },
      });

      const resolveFence = async () => {
        const hist = await call('agentSession.history', {
          sessionId,
          direction: 'tail',
          limit: 1,
        });
        const rawFence = hist?.result?.page?.fence;
        return normalizeRuntimeFence(rawFence) ?? null;
      };

      const parsedFence = normalizeRuntimeFence(expectedRuntimeFence);
      let fence = parsedFence !== undefined ? parsedFence : await resolveFence();
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const resp = await call('agentSession.send', {
          delivery,
          envelope: {
            sessionId,
            clientOperationId: opId,
            expectedRuntimeFence: fence,
            payloadFingerprint,
          },
          body: messageBody,
        });
        if (!resp?.ok) {
          throw new Error(resp?.error?.message || 'Could not send the message');
        }
        if (resp.result?.ok !== false) {
          return { accepted: true, operationId: opId, payloadFingerprint };
        }
        const code = String(resp.result?.refusal?.code || '');
        if (attempt === 0 && (code.includes('fence') || code.includes('stale'))) {
          fence = await resolveFence();
          continue;
        }
        throw new Error(resp.result?.refusal?.message || code || 'The reply was rejected');
      }
      return { accepted: true, operationId: opId, payloadFingerprint };
    });
  }

  async sendQueuedMessage({
    sessionId,
    messageId,
    clientOperationId,
    expectedRuntimeFence,
  }) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const cleanMessageId = typeof messageId === 'string' ? messageId.trim() : '';
      if (!cleanMessageId) {
        throw new Error('No queued message specified');
      }
      const opId = normalizeDurableOperationId(
        clientOperationId,
        sessionId,
        `queued:${cleanMessageId}`,
      );
      const fields = { messageId: cleanMessageId };
      const payloadFingerprint = computeOrcaOperationFingerprint({
        method: 'agentSession.queuedMessageSend',
        sessionId,
        fields,
      });
      const resolveFence = async () => {
        const hist = await call('agentSession.history', {
          sessionId,
          direction: 'tail',
          limit: 1,
        });
        return normalizeRuntimeFence(hist?.result?.page?.fence) ?? null;
      };
      const parsedFence = normalizeRuntimeFence(expectedRuntimeFence);
      let fence = parsedFence !== undefined ? parsedFence : await resolveFence();
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const resp = await call('agentSession.queuedMessageSend', {
          messageId: cleanMessageId,
          envelope: {
            sessionId,
            clientOperationId: opId,
            expectedRuntimeFence: fence,
            payloadFingerprint,
          },
        });
        if (!resp?.ok) {
          throw new Error(resp?.error?.message || 'Could not send the queued message');
        }
        if (resp.result?.ok !== false) {
          return { accepted: true, operationId: opId, payloadFingerprint };
        }
        const code = String(resp.result?.refusal?.code || '');
        if (attempt === 0 && (code.includes('fence') || code.includes('stale'))) {
          fence = await resolveFence();
          continue;
        }
        throw new Error(
          resp.result?.refusal?.message || code || 'Could not send the queued message',
        );
      }
      return { accepted: true, operationId: opId, payloadFingerprint };
    });
  }

  async fetchOrcaUsage(nowMs = Date.now()) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const hostDisplay = this.isLocal && this.hostName === 'local' ? 'Local' : this.hostName;
      const results = [];
      const accResp = await call('accounts.list', {}).catch(() => null);
      const accResult = accResp?.ok ? accResp.result : null;
      const rateLimits = accResult?.rateLimits ?? null;

      const accountIdOf = (ref) => {
        if (typeof ref === 'string' && ref.trim()) return ref.trim();
        for (const candidate of [ref?.accountId, ref?.id]) {
          if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
        }
        return null;
      };
      const emailOf = (value) =>
        typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : null;
      const accountsFor = (provId) => {
        if (provId === 'antigravity') {
          return [
            ...(Array.isArray(rateLimits?.antigravityAccounts) ? rateLimits.antigravityAccounts : []),
            ...(Array.isArray(accResult?.antigravity?.accounts) ? accResult.antigravity.accounts : []),
          ];
        }
        const section = accResult?.[provId];
        return Array.isArray(section?.accounts) ? section.accounts : [];
      };

      const formatRateLimitRecord = (fallbackKey, rl) => {
        if (!rl || typeof rl !== 'object' || rl.status !== 'ok') return null;
        const provId = String(rl.provider || fallbackKey).toLowerCase();
        const windows = [];
        const windowMinutesOf = (w) =>
          typeof w?.windowMinutes === 'number' &&
          Number.isFinite(w.windowMinutes) &&
          w.windowMinutes > 0
            ? w.windowMinutes
            : null;
        if (Array.isArray(rl.buckets) && rl.buckets.length > 0 && provId === 'antigravity') {
          for (const b of rl.buckets) {
            if (!b || typeof b.usedPercent !== 'number') continue;
            const shortLabel =
              b.id === 'gemini-5h'
                ? 'Gemini · 5h window'
                : b.id === 'gemini-weekly'
                  ? 'Gemini · Weekly'
                  : b.id === '3p-5h'
                    ? 'Claude/GPT · 5h window'
                    : b.id === '3p-weekly'
                      ? 'Claude/GPT · Weekly'
                      : String(b.name || b.id);
            windows.push({
              id: String(b.id || shortLabel),
              label: shortLabel,
              usedPercent: Math.round(b.usedPercent * 10) / 10,
              resetsAt: typeof b.resetsAt === 'number' ? b.resetsAt : null,
              windowMinutes: windowMinutesOf(b),
            });
          }
        } else {
          if (rl.session && typeof rl.session.usedPercent === 'number') {
            windows.push({
              id: '5h',
              label: '5h window',
              usedPercent: Math.round(rl.session.usedPercent * 10) / 10,
              resetsAt: typeof rl.session.resetsAt === 'number' ? rl.session.resetsAt : null,
              windowMinutes: windowMinutesOf(rl.session),
            });
          }
          if (rl.weekly && typeof rl.weekly.usedPercent === 'number') {
            windows.push({
              id: 'weekly',
              label: 'Weekly',
              usedPercent: Math.round(rl.weekly.usedPercent * 10) / 10,
              resetsAt: typeof rl.weekly.resetsAt === 'number' ? rl.weekly.resetsAt : null,
              windowMinutes: windowMinutesOf(rl.weekly),
            });
          }
          if (rl.monthly && typeof rl.monthly.usedPercent === 'number') {
            windows.push({
              id: 'monthly',
              label: 'Monthly',
              usedPercent: Math.round(rl.monthly.usedPercent * 10) / 10,
              resetsAt: typeof rl.monthly.resetsAt === 'number' ? rl.monthly.resetsAt : null,
              windowMinutes: windowMinutesOf(rl.monthly),
            });
          }
        }
        if (windows.length === 0) return null;
        const rawPlan =
          typeof rl.planType === 'string' && rl.planType !== 'free'
            ? rl.planType.replace(/_/g, ' ').toUpperCase()
            : null;
        const meta = rl.usageMetadata && typeof rl.usageMetadata === 'object' ? rl.usageMetadata : null;
        const readingAccount = meta?.readingAccount ?? null;
        const attemptedAccount = meta?.attemptedAccount ?? null;
        const metaAccount = meta?.account ?? null;
        const section = accResult?.[provId];
        const systemDefault = provId === 'codex' ? section?.systemDefault ?? null : null;
        const refId =
          accountIdOf(metaAccount) ??
          accountIdOf(readingAccount) ??
          accountIdOf(attemptedAccount) ??
          (provId === 'claude' || provId === 'codex'
            ? accountIdOf(section?.activeAccountId)
            : null);
        const matchedAccount = refId
          ? accountsFor(provId).find((account) => accountIdOf(account) === refId) ?? null
          : null;
        const fallbackEmail =
          provId === 'claude'
            ? emailOf(section?.systemDefaultEmail ?? section?.email)
            : provId === 'codex'
              ? emailOf(systemDefault?.email ?? section?.email)
              : provId === 'antigravity' && !refId
                ? emailOf(accResult?.antigravity?.currentAccount?.email)
                : null;
        const matchedEmail =
          emailOf(metaAccount?.email) ||
          emailOf(readingAccount?.email) ||
          emailOf(attemptedAccount?.email) ||
          emailOf(matchedAccount?.email) ||
          (!refId ? fallbackEmail : null);
        const fallbackId =
          provId === 'codex'
            ? accountIdOf(systemDefault?.providerAccountId)
            : provId === 'antigravity'
              ? accountIdOf(accResult?.antigravity?.selectedAccountId ?? accResult?.antigravity?.activeAccountId)
              : null;
        const accountId = matchedEmail ? null : refId ?? fallbackId;
        const accIdentity = matchedEmail
          ? `email:${matchedEmail}`
          : accountId
            ? `id:${accountId}`
            : `plan:${rawPlan || ''}`;
        const fingerprint = createHash('sha256')
          .update(`${provId}::${accIdentity}`)
          .digest('hex')
          .slice(0, 16);
        return {
          id: `orca-${provId}-${this.hostId}`,
          name: PROVIDER_DISPLAY_NAMES[provId] || provId,
          source: 'orca',
          hostName: hostDisplay,
          ...(this.isLocal ? {} : { memoryOnly: true }),
          accountFingerprint: fingerprint,
          configured: true,
          error: typeof rl.error === 'string' && rl.error ? rl.error : null,
          plan: rawPlan,
          windows,
          creditsRemainingUsd: null,
          creditsLimitUsd: null,
          updatedAt: typeof rl.updatedAt === 'number' ? rl.updatedAt : nowMs,
        };
      };

      if (rateLimits && typeof rateLimits === 'object') {
        const order = [
          'claude',
          'codex',
          'antigravity',
          'opencodeGo',
          'grok',
          'cursor',
          'copilot',
          'deepseek',
          'kimi',
          'minimax',
        ];
        for (const key of order) {
          const formatted = formatRateLimitRecord(key, rateLimits[key]);
          if (formatted) results.push(formatted);
        }
        if (results.length > 0) return results;
      }

      const botsResp = await call('bots.list', {});
      if (!botsResp?.ok) return [];
      const bots = botsResp.result?.bots ?? [];
      const byAgent = new Map();
      for (const bot of bots) {
        const agent = String(bot.agent || 'claude');
        if (!byAgent.has(agent)) byAgent.set(agent, bot);
      }
      for (const [agent, bot] of byAgent.entries()) {
        try {
          const opened = await call('bots.chat.open', { botId: bot.id });
          const sid = opened?.result?.sessionId;
          if (!sid) continue;
          const usageResp = await call('agentSession.accountUsage', { sessionId: sid });
          const formatted = formatRateLimitRecord(agent, usageResp?.result?.rateLimits);
          if (formatted) results.push(formatted);
        } catch {}
      }
      return results;
    });
  }
}

export function discoverPairedHosts({ pairingFilePath, environmentsFilePath }) {
  const hosts = [];
  if (pairingFilePath && existsSync(pairingFilePath)) {
    hosts.push({
      hostId: 'local',
      hostName: 'local',
      isLocal: true,
      pairingFilePath,
    });
  }
  if (environmentsFilePath && existsSync(environmentsFilePath)) {
    try {
      const raw = JSON.parse(readFileSync(environmentsFilePath, 'utf8'));
      for (const env of raw?.environments ?? []) {
        const endpoints = Array.isArray(env?.endpoints) ? env.endpoints : [];
        const preferred =
          endpoints.find((ep) => ep.id && ep.id === env.preferredEndpointId && ep.kind === 'websocket') ||
          endpoints.find((ep) => ep.kind === 'websocket') ||
          endpoints[0];
        if (!preferred?.endpoint || !preferred?.publicKeyB64 || !preferred?.deviceToken) continue;
        const name = String(env.name || env.id || '').trim();
        if (!name || name === 'local') continue;
        hosts.push({
          hostId: name,
          hostName: name,
          isLocal: false,
          offer: {
            endpoint: preferred.endpoint,
            publicKeyB64: preferred.publicKeyB64,
            deviceToken: preferred.deviceToken,
          },
        });
      }
    } catch {}
  }
  return hosts;
}

function canonicalOrcaJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value ?? null);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalOrcaJson).join(',')}]`;
  }
  const entries = Object.entries(value)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${JSON.stringify(k)}:${canonicalOrcaJson(v)}`);
  return `{${entries.join(',')}}`;
}

export function computeOrcaOperationFingerprint(spec) {
  return createHash('sha256').update(canonicalOrcaJson(spec), 'utf8').digest('hex');
}

function normalizeDurableOperationId(rawId, sessionId, text) {
  if (typeof rawId === 'string' && /^\d{13}-[0-9a-f]{32}$/.test(rawId)) {
    return rawId;
  }
  const ts = String(Date.now()).padStart(13, '0').slice(0, 13);
  if (typeof rawId === 'string' && rawId.trim()) {
    const hex = createHash('sha256')
      .update(`${sessionId}\0${rawId}\0${text}`, 'utf8')
      .digest('hex')
      .slice(0, 32);
    return `${ts}-${hex}`;
  }
  return `${ts}-${randomUUID().replace(/-/g, '').toLowerCase()}`;
}

function normalizeRuntimeFence(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}
const REMOTE_KNOWN_MS = 30_000;
const REMOTE_SCHEDULE_MS = 30_000;
const SCHEDULE_REMOTE_WAIT_MS = 500;

export class OrcaMultiHostClient {
  constructor({
    pairingFilePath,
    environmentsFilePath = join(homedir(), '.config', 'orca', 'orca-environments.json'),
    botsRootDir,
    attachmentsRootDir,
    createHostClient,
  } = {}) {
    this.pairingFilePath = pairingFilePath;
    this.environmentsFilePath = environmentsFilePath;
    this.botsRootDir = botsRootDir;
    this.attachmentsRootDir = attachmentsRootDir;
    this.createHostClient = createHostClient;
    this.clientsByHost = new Map();
    this.botHostMap = new Map();
    this.remoteKnown = new Map();
    this.remoteChatsKnown = new Map();
    this.remoteWrites = new Map();
    this.remoteSchedules = new Map();
  }

  refreshClients() {
    const hostConfigs = discoverPairedHosts({
      pairingFilePath: this.pairingFilePath,
      environmentsFilePath: this.environmentsFilePath,
    });
    const nextMap = new Map();
    for (const cfg of hostConfigs) {
      const client =
        typeof this.createHostClient === 'function'
          ? this.createHostClient(cfg)
          : new OrcaPairedRpcClient(cfg.pairingFilePath || '/unused', {
              offer: cfg.offer,
              hostId: cfg.hostId,
              hostName: cfg.hostName,
              isLocal: cfg.isLocal,
              botsRootDir: this.botsRootDir,
              ...(this.attachmentsRootDir ? {attachmentsRootDir: this.attachmentsRootDir} : {}),
            });
      nextMap.set(cfg.hostId, { cfg, client });
    }
    this.clientsByHost = nextMap;
    return Array.from(nextMap.values());
  }

  needsPairing() {
    return this.refreshClients().length === 0;
  }

  resolveHost(hostId, orcaBotId) {
    if (this.clientsByHost.size === 0) {
      this.refreshClients();
    }
    // Items are keyed by number, so guessing the host could hit the same number on another machine.
    const targetId = hostId || this.botHostMap.get(orcaBotId);
    const found = this.clientsByHost.get(targetId);
    if (!found) {
      throw new Error(`Target host not found (${targetId ?? 'unknown'})`);
    }
    return found;
  }

  hostKind(hostId, orcaBotId) {
    try {
      const { cfg } = this.resolveHost(hostId, orcaBotId);
      return cfg.isLocal ? 'local' : 'remote';
    } catch {
      const targetId = hostId || this.botHostMap.get(orcaBotId);
      return targetId && targetId !== 'local' ? 'remote' : 'local';
    }
  }

  // Remote hosts can be slow. Unless fresh is requested, return the last scan result so the list does not wait on it.
  async readHost({ cfg, client }, nowMs, fresh) {
    if (cfg.isLocal) return client.fetchAllInbox(nowMs);
    let outcome = this.remoteKnown.get(cfg.hostId);
    if (fresh || !outcome || Date.now() - outcome.at >= REMOTE_KNOWN_MS) {
      const writes = this.remoteWrites.get(cfg.hostId);
      outcome = await client.fetchAllInbox(nowMs).then(
        (result) => ({ result }),
        (error) => ({ error }),
      );
      // Do not cache a result read before a concurrent write to the same host.
      if (this.remoteWrites.get(cfg.hostId) === writes) {
        this.remoteKnown.set(cfg.hostId, { ...outcome, at: Date.now() });
      }
    }
    if (outcome.error) throw outcome.error;
    return outcome.result;
  }

  async writeToHost(hostId, orcaBotId, write) {
    const { cfg, client } = this.resolveHost(hostId, orcaBotId);
    try {
      return await write(client);
    } finally {
      this.remoteKnown.delete(cfg.hostId);
      this.remoteChatsKnown.delete(cfg.hostId);
      this.remoteWrites.set(cfg.hostId, (this.remoteWrites.get(cfg.hostId) ?? 0) + 1);
    }
  }

  async fetchAllInbox(nowMs = Date.now(), { fresh = false } = {}) {
    const entries = this.refreshClients();
    if (entries.length === 0) throw new PairingRequiredError();
    const bots = {};
    const items = [];
    const failedBots = [];
    const offlineHosts = [];
    const imagePathsByUid = new Map();
    const filePathsByUid = new Map();
    const avatarPathsByBot = new Map();
    const remoteAvatarBots = new Map();
    let succeededHosts = 0;
    let firstError = null;

    await Promise.all(
      entries.map(async (entry) => {
        const { cfg } = entry;
        try {
          const res = await this.readHost(entry, nowMs, fresh);
          succeededHosts += 1;
          for (const [botName, profile] of Object.entries(res.bots || {})) {
            bots[botName] = {
              ...profile,
              hostId: cfg.hostId,
              hostName: cfg.hostName,
            };
            if (profile.orcaBotId) {
              this.botHostMap.set(profile.orcaBotId, cfg.hostId);
            }
          }
          for (const item of res.items || []) {
            items.push({
              ...item,
              hostId: cfg.hostId,
              hostName: cfg.hostName,
            });
            if (item.orcaBotId) {
              this.botHostMap.set(item.orcaBotId, cfg.hostId);
            }
          }
          for (const fb of res.failedBots || []) {
            failedBots.push(cfg.isLocal ? fb : `${fb} (${cfg.hostName})`);
          }
          for (const [k, v] of res.imagePathsByUid || []) {
            imagePathsByUid.set(k, v);
          }
          for (const [k, v] of res.filePathsByUid || []) {
            filePathsByUid.set(k, v);
          }
          for (const [k, v] of res.avatarPathsByBot || []) {
            avatarPathsByBot.set(k, v);
          }
          for (const [k, v] of res.remoteAvatarBots || []) {
            remoteAvatarBots.set(k, { ...v, hostId: cfg.hostId });
          }
        } catch (err) {
          if (!firstError) firstError = err;
          offlineHosts.push(cfg.isLocal ? hostname() : cfg.hostName);
        }
      }),
    );

    if (succeededHosts === 0) {
      throw firstError || new Error('Could not load items from Orca');
    }

    items.sort(
      (a, b) => Number(b.unread) - Number(a.unread) || a.updatedAtMinutesAgo - b.updatedAtMinutesAgo,
    );

    return {
      bots,
      items,
      failedBots,
      offlineHosts,
      imagePathsByUid,
      filePathsByUid,
      avatarPathsByBot,
      remoteAvatarBots,
    };
  }

  async readRemoteBotAvatar({ hostId, orcaBotId }) {
    const { client } = this.resolveHost(hostId, orcaBotId);
    if (typeof client.readBotAvatar !== 'function') return null;
    return client.readBotAvatar(orcaBotId);
  }

  async readRemoteImage({ hostId, worktree, path }) {
    return this.resolveHost(hostId).client.readImage({ worktree, path });
  }

  async readRemoteItemFile({ hostId, path }) {
    const { client } = this.resolveHost(hostId);
    if (typeof client.readItemFile !== 'function') {
      throw new Error('Could not load the attachment');
    }
    return client.readItemFile({path});
  }

  async markItem({ hostId, orcaBotId, uid, seen, unread }) {
    return this.writeToHost(hostId, orcaBotId, (client) =>
      client.markItem({ orcaBotId, uid, seen, unread }),
    );
  }

  async submitAnswer({
    hostId,
    orcaBotId,
    itemNumber,
    text,
    questionId,
    requestId,
    attachments,
  }) {
    return this.writeToHost(hostId, orcaBotId, (client) =>
      client.submitAnswer({ orcaBotId, itemNumber, text, questionId, requestId, attachments }),
    );
  }

  async fetchAllChats(nowMs = Date.now(), { fresh = false } = {}) {
    const entries = this.refreshClients();
    if (entries.length === 0) throw new PairingRequiredError();
    const groups = [];
    const offlineHosts = [];
    const avatarPathsByBot = new Map();
    const remoteAvatarBots = new Map();
    let succeeded = 0;
    let firstError = null;

    await Promise.all(
      entries.map(async ({ cfg, client }) => {
        if (typeof client.fetchBotChats !== 'function') return;
        try {
          let res;
          if (cfg.isLocal) {
            res = await client.fetchBotChats(nowMs);
          } else {
            const cached = this.remoteChatsKnown.get(cfg.hostId);
            if (!fresh && cached && Date.now() - cached.at < REMOTE_KNOWN_MS) {
              if (cached.error) throw cached.error;
              res = cached.result;
            } else {
              res = await client.fetchBotChats(nowMs);
              this.remoteChatsKnown.set(cfg.hostId, { result: res, at: Date.now() });
            }
          }
          succeeded += 1;
          for (const g of res.groups || []) {
            groups.push({ ...g, hostId: cfg.hostId, hostName: cfg.hostName });
            if (g.orcaBotId) this.botHostMap.set(g.orcaBotId, cfg.hostId);
          }
          for (const [k, v] of res.avatarPathsByBot || []) avatarPathsByBot.set(k, v);
          for (const [k, v] of res.remoteAvatarBots || []) {
            remoteAvatarBots.set(k, { ...v, hostId: cfg.hostId });
          }
        } catch (err) {
          if (!firstError) firstError = err;
          if (!cfg.isLocal) {
            this.remoteChatsKnown.set(cfg.hostId, { error: err, at: Date.now() });
          }
          offlineHosts.push(cfg.isLocal ? hostname() : cfg.hostName);
        }
      }),
    );

    if (succeeded === 0 && firstError) {
      throw firstError;
    }

    groups.sort(
      (a, b) => Number(b.unreadCount > 0) - Number(a.unreadCount > 0) || b.latestAtMs - a.latestAtMs,
    );

    return { groups, offlineHosts, avatarPathsByBot, remoteAvatarBots };
  }

  async fetchChatThread({ hostId, sessionId, limit, before }) {
    const { client } = this.resolveHost(hostId || 'local');
    return client.fetchChatThread({ sessionId, limit, ...(before ? {before} : {}) });
  }

  async readChatVisual({ hostId, sessionId, file }) {
    const { client } = this.resolveHost(hostId || 'local');
    return client.readChatVisual({ sessionId, file });
  }

  async readChatAttachment({ hostId, path, orcaBotId }) {
    const { client } = this.resolveHost(hostId || 'local', orcaBotId);
    return client.readChatAttachment({ path, orcaBotId });
  }

  async openHomeChat({ hostId, orcaBotId }) {
    return this.writeToHost(hostId, orcaBotId, (client) => client.openHomeChat({ orcaBotId }));
  }

  async startBotSubChat({ hostId, orcaBotId }) {
    return this.writeToHost(hostId, orcaBotId, (client) => client.startBotSubChat({ orcaBotId }));
  }

  async closeBotSubChat({ hostId, orcaBotId, sessionId }) {
    return this.writeToHost(hostId || 'local', orcaBotId, (client) =>
      client.closeBotSubChat({ sessionId }),
    );
  }

  async markChatSeen({ hostId, orcaBotId, sessionId }) {
    return this.writeToHost(hostId || 'local', orcaBotId, (client) =>
      client.markChatSeen({ sessionId }),
    );
  }

  async transcribeVoice({ pcm16Base64, sampleRate = 16000 }) {
    const entries = this.refreshClients();
    const localEntry = entries.find((e) => e.cfg.isLocal) ?? entries[0];
    if (!localEntry) {
      throw new Error('No local Orca connection for speech recognition was found');
    }
    return localEntry.client.transcribeVoice({ pcm16Base64, sampleRate });
  }

  async sendChatMessage({
    hostId,
    orcaBotId,
    sessionId,
    text,
    attachments,
    clientOperationId,
    expectedRuntimeFence,
  }) {
    return this.writeToHost(hostId || 'local', orcaBotId, (client) =>
      client.sendChatMessage({
        sessionId,
        text,
        attachments,
        clientOperationId,
        expectedRuntimeFence,
      }),
    );
  }

  async sendQueuedMessage({
    hostId,
    orcaBotId,
    sessionId,
    messageId,
    clientOperationId,
    expectedRuntimeFence,
  }) {
    return this.writeToHost(hostId || 'local', orcaBotId, (client) =>
      client.sendQueuedMessage({
        sessionId,
        messageId,
        clientOperationId,
        expectedRuntimeFence,
      }),
    );
  }

  refreshRemoteSchedule(entry) {
    const { cfg, client } = entry;
    const pending = Promise.resolve()
      .then(() => client.fetchScheduleHostData())
      .then(
        (data) => {
          const normalized = {
            ...normalizeHostSchedule({
              hostId: cfg.hostId,
              hostName: cfg.hostName,
              ...data,
            }),
            botProfiles: data?.botProfiles ?? {},
            avatarPathsByBot:
              data?.avatarPathsByBot instanceof Map ? data.avatarPathsByBot : new Map(),
            remoteAvatarBots:
              data?.remoteAvatarBots instanceof Map ? data.remoteAvatarBots : new Map(),
          };
          const next = { data: normalized, error: null, at: Date.now(), pending: null };
          this.remoteSchedules.set(cfg.hostId, next);
          return next;
        },
        (error) => {
          const previous = this.remoteSchedules.get(cfg.hostId) ?? {};
          const next = { ...previous, error, at: Date.now(), pending: null };
          this.remoteSchedules.set(cfg.hostId, next);
          return next;
        },
      );
    const previous = this.remoteSchedules.get(cfg.hostId) ?? {};
    this.remoteSchedules.set(cfg.hostId, { ...previous, pending });
    return pending;
  }

  async waitRemoteSchedule(promise, timeoutMs = SCHEDULE_REMOTE_WAIT_MS) {
    if (!promise) return null;
    let timer;
    try {
      return await Promise.race([
        promise,
        new Promise((resolve) => {
          timer = setTimeout(() => resolve(null), timeoutMs);
          timer.unref?.();
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  async readRemoteSchedule(entry, fresh) {
    const { cfg } = entry;
    const cached = this.remoteSchedules.get(cfg.hostId);
    const stale = !cached?.data || Date.now() - cached.at >= REMOTE_SCHEDULE_MS;
    let pending = cached?.pending;
    if ((fresh || stale) && !pending) pending = this.refreshRemoteSchedule(entry);

    if (cached?.data) {
      // Keep showing the last in-memory scan while the paired host refreshes in the background,
      // but report a failed refresh so the host is listed as offline.
      if (!fresh) {
        return { data: cached.data, offline: Boolean(cached.error) };
      }
      const awaited = await this.waitRemoteSchedule(pending);
      const current = awaited ?? cached;
      return { data: current.data ?? cached.data, offline: Boolean(current.error) };
    }

    const awaited = await this.waitRemoteSchedule(pending);
    if (awaited?.data) return { data: awaited.data, offline: Boolean(awaited.error) };
    if (awaited?.error) throw awaited.error;
    throw failureError('Schedule refresh timed out', 'timeout');
  }

  async fetchSchedule({ fresh = false } = {}) {
    const entries = this.refreshClients();
    if (entries.length === 0) throw new PairingRequiredError();
    const running = [];
    const once = [];
    const recurring = [];
    const finished = [];
    const bots = {};
    const avatarPathsByBot = new Map();
    const remoteAvatarBots = new Map();
    const offlineHosts = [];
    let succeeded = 0;
    let firstError = null;

    await Promise.all(
      entries.map(async (entry) => {
        const { cfg, client } = entry;
        try {
          let normalized;
          let offline = false;
          if (cfg.isLocal) {
            const data = await client.fetchScheduleHostData();
            normalized = {
              ...normalizeHostSchedule({
                hostId: cfg.hostId,
                hostName: cfg.hostName,
                ...data,
              }),
              botProfiles: data?.botProfiles ?? {},
              avatarPathsByBot:
                data?.avatarPathsByBot instanceof Map ? data.avatarPathsByBot : new Map(),
              remoteAvatarBots:
                data?.remoteAvatarBots instanceof Map ? data.remoteAvatarBots : new Map(),
            };
          } else {
            const remote = await this.readRemoteSchedule(entry, fresh);
            normalized = remote.data;
            offline = remote.offline;
          }
          for (const [name, profile] of Object.entries(normalized.botProfiles ?? {})) {
            bots[name] = {...profile, hostId: cfg.hostId, hostName: cfg.hostName};
          }
          for (const [name, path] of normalized.avatarPathsByBot ?? []) {
            avatarPathsByBot.set(name, path);
          }
          for (const [name, meta] of normalized.remoteAvatarBots ?? []) {
            remoteAvatarBots.set(name, {...meta, hostId: cfg.hostId});
          }
          if (offline) offlineHosts.push(cfg.hostName);
          succeeded += 1;
          running.push(...(normalized.running ?? []));
          once.push(...(normalized.once ?? []));
          recurring.push(...(normalized.recurring ?? []));
          finished.push(...(normalized.finished ?? []));
        } catch (err) {
          if (!firstError) firstError = err;
          offlineHosts.push(cfg.isLocal ? hostname() : cfg.hostName);
        }
      }),
    );

    if (succeeded === 0) throw firstError || new Error('Could not load the schedule');
    return {
      ...finalizeSchedule({ running, once, recurring, finished }),
      bots,
      avatarPathsByBot,
      remoteAvatarBots,
      offlineHosts: Array.from(new Set(offlineHosts)),
    };
  }

  async fetchScheduleFinished({ now = Date.now() } = {}) {
    const entries = this.refreshClients();
    if (entries.length === 0) throw new PairingRequiredError();
    const finished = [];
    const offlineHosts = [];
    let succeeded = 0;
    let firstError = null;
    await Promise.all(
      entries.map(async (entry) => {
        const { cfg, client } = entry;
        try {
          if (typeof client.fetchScheduleFinishedHostData !== 'function') {
            throw new Error('Could not load finished tasks');
          }
          const data = await client.fetchScheduleFinishedHostData({ now });
          finished.push(
            ...buildFinishedSchedule({
              hostId: cfg.hostId,
              hostName: cfg.hostName,
              automations: data?.automations ?? [],
              worktrees: data?.worktrees ?? [],
              bots: data?.bots ?? [],
              repos: data?.repos ?? [],
              runs: data?.runs ?? [],
              now: data?.now ?? now,
            }),
          );
          succeeded += 1;
        } catch (err) {
          if (!firstError) firstError = err;
          offlineHosts.push(cfg.isLocal ? hostname() : cfg.hostName);
        }
      }),
    );
    if (succeeded === 0) throw firstError || new Error('Could not load finished tasks');
    return {
      finished: finalizeSchedule({ finished }).finished,
      offlineHosts: Array.from(new Set(offlineHosts)),
    };
  }

  async fetchScheduleItemDetail({ hostId, id } = {}) {
    const { cfg, client } = this.resolveHost(hostId ?? 'local');
    if (typeof client.fetchScheduleItemDetail !== 'function') {
      throw new Error('Could not load the task details');
    }
    const detail = await client.fetchScheduleItemDetail({ id });
    if (!detail) return null;
    return {
      ...detail,
      hostId: cfg.hostId,
      hostName: cfg.hostName,
      conversation: detail.conversation
        ? {...detail.conversation, hostId: cfg.hostId, hostName: cfg.hostName}
        : null,
    };
  }

  async updateScheduleAutomation({ hostId, id, dueAt, enabled, memo }) {
    const { cfg, client } = this.resolveHost(hostId);
    try {
      return await client.updateScheduleAutomation({ id, dueAt, enabled, memo });
    } finally {
      this.remoteSchedules.delete(cfg.hostId);
    }
  }

  async runScheduleAutomation({ hostId, id }) {
    const { cfg, client } = this.resolveHost(hostId);
    try {
      return await client.runScheduleAutomation({ id });
    } finally {
      this.remoteSchedules.delete(cfg.hostId);
    }
  }

  async removeScheduleAutomation({ hostId, id }) {
    const { cfg, client } = this.resolveHost(hostId);
    try {
      return await client.removeScheduleAutomation({ id });
    } finally {
      this.remoteSchedules.delete(cfg.hostId);
    }
  }

  async fetchOrcaUsage(nowMs = Date.now()) {
    const entries = [...this.refreshClients()].sort(
      (a, b) => Number(Boolean(b.client?.isLocal)) - Number(Boolean(a.client?.isLocal)),
    );
    if (entries.length === 0) throw new PairingRequiredError();
    const byFp = new Map();
    const out = [];
    const resultsPerHost = await Promise.all(
      entries.map(async ({ client }) => {
        if (typeof client.fetchOrcaUsage !== 'function') return {ok: true, list: []};
        try {
          return {ok: true, list: (await client.fetchOrcaUsage(nowMs)) || []};
        } catch (err) {
          return {ok: false, list: [], error: err};
        }
      }),
    );
    if (entries.length > 0 && resultsPerHost.every((result) => !result.ok)) {
      throw resultsPerHost[0]?.error || new Error('Could not load Orca usage');
    }
    for (const result of resultsPerHost) {
      for (const item of result.list) {
        const key = item.accountFingerprint || item.id;
        const existing = byFp.get(key);
        if (existing) {
          if (item.memoryOnly === true) existing.memoryOnly = true;
          if (item.hostName && existing.hostName && !existing.hostName.includes(item.hostName)) {
            existing.hostName = `${existing.hostName} · ${item.hostName}`;
          }
        } else {
          const clone = { ...item };
          byFp.set(key, clone);
          out.push(clone);
        }
      }
    }
    return out;
  }
}
