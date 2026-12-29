import {storageKey} from './storage';

export type RestorableTab = 'inbox' | 'chats' | 'usage' | 'schedule';

type StoredChatPosition = {
  entry: string;
  px: number;
};

type StoredViewState = {
  version: 1;
  activeTab?: RestorableTab;
  lastVisibleAt?: number;
  inbox?: {
    openItem?: string;
    listScroll?: number;
    thread?: {item: string; top: number};
  };
  chats?: {
    open?: string;
    listScroll?: number;
    positions?: Record<string, StoredChatPosition>;
  };
  usage?: {scroll?: number};
  schedule?: {
    open?: string;
    scroll?: number;
  };
};

const VIEW_STATE_KEY = storageKey('view-state:v1');
const LEGACY_LAST_OPEN_KEY = storageKey('chat-last-open:v1');
const LEGACY_POSITIONS_KEY = storageKey('chat-positions:v1');
const MARKER_PATTERN = /^[0-9a-f]{16,64}$/;
const MARKER_LENGTH = 16;
export const VIEW_STATE_MAX_AGE_MS = 2 * 60 * 60 * 1000;

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
  0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
  0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
  0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
  0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
  0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
]);

function utf8Bytes(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    let codePoint = text.codePointAt(i)!;
    if (codePoint > 0xffff) i += 1;
    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint < 0x10000) {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }
  return Uint8Array.from(bytes);
}

function sha256Hex(text: string): string {
  const bytes = utf8Bytes(text);
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const data = new Uint8Array(paddedLength);
  data.set(bytes);
  data[bytes.length] = 0x80;
  const view = new DataView(data.buffer);
  const bitLength = bytes.length * 8;
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000), false);
  view.setUint32(paddedLength - 4, bitLength >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (value: number, shift: number) => (value >>> shift) | (value << (32 - shift));

  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((part) => part.toString(16).padStart(8, '0'))
    .join('');
}

function makeMarker(parts: readonly string[]): string {
  return sha256Hex(parts.join('\n')).slice(0, MARKER_LENGTH);
}

function hostOf(hostId: string | undefined): string {
  return hostId || 'local';
}

export function itemMarker(hostId: string | undefined, uid: string): string {
  return makeMarker([hostOf(hostId), uid]);
}

export function conversationMarker(
  hostId: string | undefined,
  sessionId: string,
): string {
  return makeMarker([hostOf(hostId), sessionId]);
}

export function entryMarker(
  hostId: string | undefined,
  sessionId: string,
  entryId: string,
): string {
  return makeMarker([hostOf(hostId), sessionId, entryId]);
}

export function scheduleMarker(hostId: string | undefined, automationId: string): string {
  return makeMarker([hostOf(hostId), 'schedule', automationId]);
}

function cleanMarker(value: unknown): string | undefined {
  return typeof value === 'string' && MARKER_PATTERN.test(value) ? value : undefined;
}

function cleanScroll(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : undefined;
}

function cleanTab(value: unknown): RestorableTab | undefined {
  return value === 'inbox' || value === 'chats' || value === 'usage' || value === 'schedule'
    ? value
    : undefined;
}

function cleanTimestamp(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : undefined;
}

function cleanChatPosition(value: unknown): StoredChatPosition | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const row = value as Record<string, unknown>;
  const entry = cleanMarker(row.entry);
  const px = cleanScroll(row.px);
  if (!entry || px === undefined) return undefined;
  return {entry, px};
}

function sanitizeViewState(raw: unknown): StoredViewState {
  const state: StoredViewState = {version: 1};
  if (!raw || typeof raw !== 'object') return state;
  const source = raw as Record<string, unknown>;
  const activeTab = cleanTab(source.activeTab);
  if (activeTab) state.activeTab = activeTab;
  const lastVisibleAt = cleanTimestamp(source.lastVisibleAt);
  if (lastVisibleAt !== undefined) state.lastVisibleAt = lastVisibleAt;

  if (source.inbox && typeof source.inbox === 'object') {
    const inbox = source.inbox as Record<string, unknown>;
    const cleanInbox: NonNullable<StoredViewState['inbox']> = {};
    const openItem = cleanMarker(inbox.openItem);
    if (openItem) cleanInbox.openItem = openItem;
    const listScroll = cleanScroll(inbox.listScroll);
    if (listScroll !== undefined) cleanInbox.listScroll = listScroll;
    if (inbox.thread && typeof inbox.thread === 'object') {
      const thread = inbox.thread as Record<string, unknown>;
      const item = cleanMarker(thread.item);
      const top = cleanScroll(thread.top);
      if (item && top !== undefined) cleanInbox.thread = {item, top};
    }
    if (Object.keys(cleanInbox).length > 0) state.inbox = cleanInbox;
  }

  if (source.chats && typeof source.chats === 'object') {
    const chats = source.chats as Record<string, unknown>;
    const cleanChats: NonNullable<StoredViewState['chats']> = {};
    const open = cleanMarker(chats.open);
    if (open) cleanChats.open = open;
    const listScroll = cleanScroll(chats.listScroll);
    if (listScroll !== undefined) cleanChats.listScroll = listScroll;
    if (chats.positions && typeof chats.positions === 'object') {
      const positions: Record<string, StoredChatPosition> = {};
      for (const [key, value] of Object.entries(chats.positions)) {
        if (!MARKER_PATTERN.test(key)) continue;
        const position = cleanChatPosition(value);
        if (position) positions[key] = position;
      }
      if (Object.keys(positions).length > 0) cleanChats.positions = positions;
    }
    if (Object.keys(cleanChats).length > 0) state.chats = cleanChats;
  }

  if (source.usage && typeof source.usage === 'object') {
    const scroll = cleanScroll((source.usage as Record<string, unknown>).scroll);
    if (scroll !== undefined) state.usage = {scroll};
  }

  if (source.schedule && typeof source.schedule === 'object') {
    const schedule = source.schedule as Record<string, unknown>;
    const cleanSchedule: NonNullable<StoredViewState['schedule']> = {};
    const open = cleanMarker(schedule.open);
    if (open) cleanSchedule.open = open;
    const scroll = cleanScroll(schedule.scroll);
    if (scroll !== undefined) cleanSchedule.scroll = scroll;
    if (Object.keys(cleanSchedule).length > 0) state.schedule = cleanSchedule;
  }
  return state;
}

function writeStoredViewState(state: StoredViewState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VIEW_STATE_KEY, JSON.stringify(state));
  } catch {}
}

function migrateLegacyViewState(): StoredViewState {
  if (typeof window === 'undefined') return {version: 1};
  const state: StoredViewState = {version: 1};
  try {
    const lastOpen = window.localStorage.getItem(LEGACY_LAST_OPEN_KEY);
    if (lastOpen) {
      state.chats = {open: conversationMarker('local', lastOpen)};
      window.localStorage.removeItem(LEGACY_LAST_OPEN_KEY);
    }
  } catch {}
  try {
    const rawPositions = window.localStorage.getItem(LEGACY_POSITIONS_KEY);
    if (rawPositions) {
      const parsed = JSON.parse(rawPositions) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        const positions: Record<string, StoredChatPosition> = {};
        for (const [sessionId, value] of Object.entries(parsed)) {
          if (!value || typeof value !== 'object') continue;
          const row = value as Record<string, unknown>;
          const px = cleanScroll(row.px);
          const entryId = typeof row.entryId === 'string' ? row.entryId : '';
          if (px === undefined || !entryId) continue;
          const conversation = conversationMarker('local', sessionId);
          positions[conversation] = {
            entry: entryMarker('local', sessionId, entryId),
            px,
          };
        }
        if (Object.keys(positions).length > 0) {
          state.chats = {...(state.chats ?? {}), positions};
        }
      }
      window.localStorage.removeItem(LEGACY_POSITIONS_KEY);
    }
  } catch {}
  if (state.chats) writeStoredViewState(state);
  return state;
}

export function readViewState(): StoredViewState {
  if (typeof window === 'undefined') return {version: 1};
  try {
    const raw = window.localStorage.getItem(VIEW_STATE_KEY);
    if (!raw) return migrateLegacyViewState();
    return sanitizeViewState(JSON.parse(raw));
  } catch {
    return {version: 1};
  }
}

function updateViewState(mutator: (state: StoredViewState) => void): void {
  if (typeof window === 'undefined') return;
  const current = readViewState();
  const next = JSON.parse(JSON.stringify(current)) as StoredViewState;
  mutator(next);
  if (JSON.stringify(next) !== JSON.stringify(current)) writeStoredViewState(next);
}

export function isViewStateExpired(state: StoredViewState, now = Date.now()): boolean {
  return (
    typeof state.lastVisibleAt === 'number' &&
    now - state.lastVisibleAt > VIEW_STATE_MAX_AGE_MS
  );
}

export function pruneExpiredViewState(now = Date.now()): boolean {
  if (typeof window === 'undefined') return false;
  const state = readViewState();
  if (!isViewStateExpired(state, now)) return false;
  try {
    window.localStorage.removeItem(VIEW_STATE_KEY);
  } catch {}
  return true;
}

export function markViewStateHidden(now = Date.now()): void {
  updateViewState((state) => {
    state.lastVisibleAt = now;
  });
}

export function clearViewState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(VIEW_STATE_KEY);
  } catch {}
}

export function readActiveTab(): RestorableTab | null {
  return readViewState().activeTab ?? null;
}

export function writeActiveTab(tab: RestorableTab): void {
  updateViewState((state) => {
    state.activeTab = tab;
  });
}

export function readInboxOpenItem(): string | null {
  return readViewState().inbox?.openItem ?? null;
}

export function writeInboxOpenItem(marker: string | null): void {
  updateViewState((state) => {
    state.inbox = {...state.inbox};
    if (marker) state.inbox.openItem = marker;
    else delete state.inbox.openItem;
  });
}

export function readInboxListScroll(): number | null {
  return readViewState().inbox?.listScroll ?? null;
}

export function writeInboxListScroll(px: number): void {
  updateViewState((state) => {
    state.inbox = {...state.inbox, listScroll: Math.max(0, Math.round(px))};
  });
}

export function readInboxThreadScroll(item: string): number | null {
  const thread = readViewState().inbox?.thread;
  return thread?.item === item ? thread.top : null;
}

export function writeInboxThreadScroll(item: string, px: number): void {
  updateViewState((state) => {
    state.inbox = {
      ...state.inbox,
      thread: {item, top: Math.max(0, Math.round(px))},
    };
  });
}

export function readChatsOpen(): string | null {
  return readViewState().chats?.open ?? null;
}

export function writeChatsOpen(marker: string | null): void {
  updateViewState((state) => {
    state.chats = {...state.chats};
    if (marker) state.chats.open = marker;
    else delete state.chats.open;
  });
}

export function readChatsListScroll(): number | null {
  return readViewState().chats?.listScroll ?? null;
}

export function writeChatsListScroll(px: number): void {
  updateViewState((state) => {
    state.chats = {...state.chats, listScroll: Math.max(0, Math.round(px))};
  });
}

export function readChatPosition(
  hostId: string,
  sessionId: string,
): {entry: string; px: number} | null {
  const key = conversationMarker(hostId, sessionId);
  const position = readViewState().chats?.positions?.[key];
  return position ? {entry: position.entry, px: position.px} : null;
}

export function writeChatPosition(
  hostId: string,
  sessionId: string,
  entryId: string,
  px: number,
): void {
  const conversation = conversationMarker(hostId, sessionId);
  const entry = entryMarker(hostId, sessionId, entryId);
  updateViewState((state) => {
    const positions = {...(state.chats?.positions ?? {})};
    positions[conversation] = {entry, px: Math.max(0, Math.round(px))};
    state.chats = {...state.chats, positions};
  });
}

export function readUsageScroll(): number | null {
  return readViewState().usage?.scroll ?? null;
}

export function writeUsageScroll(px: number): void {
  updateViewState((state) => {
    state.usage = {scroll: Math.max(0, Math.round(px))};
  });
}

export function readScheduleOpen(): string | null {
  return readViewState().schedule?.open ?? null;
}

export function writeScheduleOpen(marker: string | null): void {
  updateViewState((state) => {
    const schedule = {...state.schedule};
    if (marker) schedule.open = marker;
    else delete schedule.open;
    if (schedule.open || schedule.scroll !== undefined) state.schedule = schedule;
    else delete state.schedule;
  });
}

export function readScheduleScroll(): number | null {
  return readViewState().schedule?.scroll ?? null;
}

export function writeScheduleScroll(px: number): void {
  updateViewState((state) => {
    state.schedule = {...state.schedule, scroll: Math.max(0, Math.round(px))};
  });
}
