import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import {useI18n, withLocaleParam} from '../../i18n';
import {
  conversationMarker,
  entryMarker,
  readChatPosition,
  readChatsOpen,
  writeChatPosition,
  writeChatsOpen,
} from '../shared/viewState';

export type ChatThreadTarget = {
  sessionId: string;
  hostId: string;
  orcaBotId: string;
  needsSeen?: boolean;
  preview?: string;
};

type ThreadEntry = {id: string};
export type ChatThreadSubmission = {
  clientMessageId: string;
  dispatchState: string;
  providerItemId: string | null;
  queuedMessageId?: string | null;
  reason?: string;
};
export type PendingMessagePayload = {
  name: string;
  mimeType: string;
  contentBase64: string;
};
export type PendingThreadEntry<T extends ThreadEntry = ThreadEntry> = {
  localId: string;
  clientOperationId: string;
  entry: T;
  status: 'sending' | 'queued' | 'failed' | 'returned';
  error?: string | null;
  queuedMessageId?: string | null;
  hostId: string;
  orcaBotId: string;
  sessionId: string;
  text: string;
  attachments: PendingMessagePayload[];
};
type ThreadState = 'idle' | 'loading' | 'ready' | 'error';
type UnreadBoundary = {sessionId: string; entryId: string};
type StoredPosition = {entryMarker: string; px: number};
type PendingOpen =
  | {sessionId: string; kind: 'initial'; dividerEntryId: string | null}
  | {sessionId: string; kind: 'restore'; position: StoredPosition};

type StoredThread<T extends ThreadEntry> = {
  key: string;
  tailEntries: T[];
  olderEntries: T[];
  pending: PendingThreadEntry<T>[];
  submissions: ChatThreadSubmission[];
  state: ThreadState;
  error: string | null;
  fence: string | null;
  working: boolean;
  queuedSendSupported: boolean;
  loadedTail: boolean;
  olderState: 'idle' | 'loading' | 'done' | 'error';
  olderCursor: string | null;
  preview: string;
  boundaryEntryId: string | null;
  entryKeys: Record<string, string>;
  entryOverrides: Record<string, Record<string, unknown>>;
  dismissedQueuedIds: string[];
};

type ThreadFetchData<T extends ThreadEntry> = {
  ok?: boolean;
  error?: string;
  sessionId?: string;
  fence?: string | null;
  working?: boolean;
  queuedMessageSendSupported?: boolean;
  entries?: T[];
  submissions?: unknown;
  firstUnreadEntryId?: string | null;
  hasOlder?: boolean;
  olderCursor?: string | null;
};

type TailOutcome<T extends ThreadEntry> =
  | {ok: true; data: ThreadFetchData<T>}
  | {ok: false; error: string};

const SAVE_DELAY_MS = 120;
const BOTTOM_TOLERANCE_PX = 4;
const SKELETON_DELAY_MS = 300;
const PREFETCH_CONCURRENCY = 2;

const threadKey = (hostId: string, sessionId: string) => `${hostId}\n${sessionId}`;

// Conversation contents live only in this tab's memory; nothing here is persisted.
const threadStore = new Map<string, StoredThread<ThreadEntry>>();
const storeListeners = new Set<() => void>();
let storeVersion = 0;
let rememberedSelection: unknown = null;
const tailInFlight = new Map<string, Promise<TailOutcome<ThreadEntry>>>();
const olderInFlight = new Map<string, Promise<void>>();

function notifyStore(): void {
  storeVersion += 1;
  for (const listener of storeListeners) listener();
}

function subscribeStore(listener: () => void): () => void {
  storeListeners.add(listener);
  return () => storeListeners.delete(listener);
}

function getStoreVersion(): number {
  return storeVersion;
}

export function rememberSelectedThread<T>(target: T | null): void {
  rememberedSelection = target;
}

export function readRememberedSelectedThread<T>(): T | null {
  return rememberedSelection as T | null;
}

export function resetChatThreadCacheForTests(): void {
  threadStore.clear();
  tailInFlight.clear();
  olderInFlight.clear();
  rememberedSelection = null;
  storeVersion += 1;
  for (const listener of storeListeners) listener();
}

function getRecord<T extends ThreadEntry>(key: string): StoredThread<T> | undefined {
  return threadStore.get(key) as StoredThread<T> | undefined;
}

function ensureRecord<T extends ThreadEntry>(key: string): StoredThread<T> {
  const existing = threadStore.get(key);
  if (existing) return existing as StoredThread<T>;
  const created: StoredThread<T> = {
    key,
    tailEntries: [],
    olderEntries: [],
    pending: [],
    submissions: [],
    state: 'idle',
    error: null,
    fence: null,
    working: false,
    queuedSendSupported: false,
    loadedTail: false,
    olderState: 'idle',
    olderCursor: null,
    preview: '',
    boundaryEntryId: null,
    entryKeys: {},
    entryOverrides: {},
    dismissedQueuedIds: [],
  };
  threadStore.set(key, created as StoredThread<ThreadEntry>);
  return created;
}

function updateRecord<T extends ThreadEntry>(
  key: string,
  updater: (record: StoredThread<T>) => StoredThread<T>,
): void {
  const current = ensureRecord<T>(key);
  const next = updater(current);
  if (next !== current) threadStore.set(key, next as StoredThread<ThreadEntry>);
  notifyStore();
}

function readStoredPosition(hostId: string, sessionId: string): StoredPosition | null {
  const stored = readChatPosition(hostId, sessionId);
  return stored ? {entryMarker: stored.entry, px: stored.px} : null;
}

function writeStoredPosition(hostId: string, sessionId: string, anchorId: string, px: number): void {
  writeChatPosition(hostId, sessionId, anchorId, px);
}

export function readLastOpenThread(): string | null {
  return readChatsOpen();
}

function rememberOpenThread(hostId: string, sessionId: string): void {
  writeChatsOpen(conversationMarker(hostId, sessionId));
}

function clearOpenThread(): void {
  writeChatsOpen(null);
}

function sameEntry(a: ThreadEntry, b: ThreadEntry): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

function parseThreadSubmissions(raw: unknown): ChatThreadSubmission[] {
  if (!Array.isArray(raw)) return [];
  const submissions: ChatThreadSubmission[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    if (typeof row.clientMessageId !== 'string' || !row.clientMessageId) continue;
    submissions.push({
      clientMessageId: row.clientMessageId,
      dispatchState: typeof row.dispatchState === 'string' ? row.dispatchState : '',
      providerItemId:
        typeof row.providerItemId === 'string' && row.providerItemId
          ? row.providerItemId
          : null,
      ...(typeof row.queuedMessageId === 'string' && row.queuedMessageId
        ? {queuedMessageId: row.queuedMessageId}
        : {}),
      ...(typeof row.reason === 'string' && row.reason ? {reason: row.reason} : {}),
    });
  }
  return submissions;
}

function mergeTailEntries<T extends ThreadEntry>(prev: T[], next: T[]): T[] {
  if (prev.length === 0) return next;
  if (next.length === 0) return prev;
  const nextIds = new Set(next.map((entry) => entry.id));
  const firstNextIndex = prev.findIndex((entry) => entry.id === next[0]!.id);
  if (firstNextIndex === -1) return next;
  let prefix: T[] = [];
  if (firstNextIndex > 0) {
    prefix = prev
      .slice(0, firstNextIndex)
      .filter((entry) => !nextIds.has(entry.id))
      .filter((entry) => (entry as unknown as {kind?: string}).kind !== 'activity');
  }
  const prevById = new Map(prev.map((entry) => [entry.id, entry]));
  let changed = prefix.length + next.length !== prev.length;
  const mergedNext = next.map((entry, index) => {
    const old = prevById.get(entry.id);
    const chosen = old && sameEntry(old, entry) ? old : entry;
    if (prev[prefix.length + index] !== chosen) changed = true;
    return chosen;
  });
  for (let i = 0; i < prefix.length; i += 1) {
    if (prev[i] !== prefix[i]) changed = true;
  }
  if (!changed) return prev;
  return [...prefix, ...mergedNext];
}

function mergeOlderEntries<T extends ThreadEntry>(prev: T[], older: T[]): T[] {
  if (older.length === 0) return prev;
  const known = new Set(prev.map((entry) => entry.id));
  const additions: T[] = [];
  for (const entry of older) {
    if (known.has(entry.id)) continue;
    known.add(entry.id);
    additions.push(entry);
  }
  if (additions.length === 0) return prev;
  return [...additions, ...prev];
}

function submissionEntryId<T extends ThreadEntry>(
  byId: Map<string, T>,
  submission: ChatThreadSubmission,
): string | null {
  if (submission.providerItemId && byId.has(submission.providerItemId)) {
    return submission.providerItemId;
  }
  const conversationId = `orca:${submission.clientMessageId}`;
  return byId.has(conversationId) ? conversationId : null;
}

function deliveredEntry<T extends ThreadEntry>(
  byId: Map<string, T>,
  pending: PendingThreadEntry<T>,
  submission: ChatThreadSubmission | undefined,
): T | null {
  const candidates = [`orca:${pending.clientOperationId}`];
  if (submission?.clientMessageId && submission.clientMessageId !== pending.clientOperationId) {
    candidates.push(`orca:${submission.clientMessageId}`);
  }
  if (submission?.providerItemId) candidates.push(submission.providerItemId);
  for (const id of candidates) {
    const entry = byId.get(id);
    if (entry) return entry;
  }
  return null;
}

function reconcilePending<T extends ThreadEntry>(
  record: StoredThread<T>,
  entries: T[],
  submissions: ChatThreadSubmission[],
): {
  pending: PendingThreadEntry<T>[];
  entryKeys: Record<string, string>;
  entryOverrides: Record<string, Record<string, unknown>>;
} {
  const byId = new Map<string, T>();
  for (const entry of record.olderEntries) byId.set(entry.id, entry);
  for (const entry of entries) byId.set(entry.id, entry);
  const entryKeys = {...record.entryKeys};
  if (record.pending.length === 0) {
    for (const submission of submissions) {
      if (!submission.queuedMessageId) continue;
      const entryId = submissionEntryId(byId, submission);
      if (entryId && !entryKeys[entryId]) {
        entryKeys[entryId] = `queued-${submission.queuedMessageId}`;
      }
    }
    return {pending: record.pending, entryKeys, entryOverrides: record.entryOverrides};
  }
  const queuedEntries = entries.filter(
    (entry) => (entry as unknown as {queued?: boolean}).queued === true,
  );
  const entryOverrides = {...record.entryOverrides};
  const nextPending: PendingThreadEntry<T>[] = [];
  for (const pending of record.pending) {
    const submission =
      submissions.find((item) => item.clientMessageId === pending.clientOperationId) ??
      submissions.find(
        (item) =>
          item.queuedMessageId &&
          (item.queuedMessageId === pending.clientOperationId ||
            item.queuedMessageId === pending.queuedMessageId),
      );
    const queuedIds = new Set<string>([pending.clientOperationId]);
    if (pending.queuedMessageId) queuedIds.add(pending.queuedMessageId);
    if (submission?.queuedMessageId) queuedIds.add(submission.queuedMessageId);
    const providerItemId = submission?.providerItemId ?? null;
    const delivered = deliveredEntry(byId, pending, submission);
    const queuedEntry = queuedEntries.find((entry) => {
      const qid = (entry as unknown as {queuedMessageId?: string}).queuedMessageId;
      return qid ? queuedIds.has(qid) : queuedIds.has(entry.id.replace(/^queued-/, ''));
    });
    if (delivered && delivered !== queuedEntry) {
      entryKeys[delivered.id] = pending.localId;
      const pendingEntry = pending.entry as unknown as Record<string, unknown>;
      const override: Record<string, unknown> = {};
      if (typeof pendingEntry.text === 'string' && pendingEntry.text.length > 0) {
        override.text = pendingEntry.text;
      }
      if (Array.isArray(pendingEntry.images) && pendingEntry.images.length > 0) {
        override.images = pendingEntry.images;
      }
      if (Array.isArray(pendingEntry.files) && pendingEntry.files.length > 0) {
        override.files = pendingEntry.files;
      }
      if (Object.keys(override).length > 0) {
        entryOverrides[delivered.id] = {...entryOverrides[delivered.id], ...override};
      }
      continue;
    }
    const dispatch = submission?.dispatchState ?? '';
    const submissionReason = typeof submission?.reason === 'string' ? submission.reason : '';
    if (queuedEntry) {
      const queuedEntryFields = queuedEntry as unknown as {
        queuedMessageId?: string;
        queuedState?: string;
        returnedReason?: string;
      };
      const qid =
        typeof queuedEntryFields.queuedMessageId === 'string'
          ? queuedEntryFields.queuedMessageId
          : null;
      const returned =
        queuedEntryFields.queuedState === 'returned' || dispatch === 'rejected';
      nextPending.push({
        ...pending,
        status: returned ? 'returned' : 'queued',
        error: returned
          ? queuedEntryFields.returnedReason || submissionReason || null
          : null,
        queuedMessageId: qid ?? pending.queuedMessageId ?? null,
      });
      continue;
    }
    if (submission) {
      if (dispatch === 'rejected') {
        nextPending.push({
          ...pending,
          status: 'returned',
          error: submissionReason || null,
        });
        continue;
      }
      if (dispatch === 'accepted') {
        // Accepted, but already older than the tail window returned by the server.
        continue;
      }
      if (dispatch === 'pending' || dispatch === 'unknown' || providerItemId) {
        nextPending.push({
          ...pending,
          status:
            pending.status === 'sending' ||
            pending.status === 'failed' ||
            pending.status === 'queued'
              ? 'queued'
              : pending.status,
          error: null,
          queuedMessageId: submission.queuedMessageId ?? pending.queuedMessageId ?? null,
        });
        continue;
      }
    }
    nextPending.push(pending);
  }
  for (const submission of submissions) {
    if (!submission.queuedMessageId) continue;
    const entryId = submissionEntryId(byId, submission);
    if (entryId && !entryKeys[entryId]) {
      entryKeys[entryId] = `queued-${submission.queuedMessageId}`;
    }
  }
  return {pending: nextPending, entryKeys, entryOverrides};
}

function applyTailOutcome<T extends ThreadEntry>(
  key: string,
  data: ThreadFetchData<T>,
  options: {wasUnreadQuery?: boolean} = {},
): void {
  const entries = Array.isArray(data.entries) ? data.entries : [];
  const submissions = parseThreadSubmissions(data.submissions);
  const boundaryEntryId =
    typeof data.firstUnreadEntryId === 'string' && data.firstUnreadEntryId
      ? data.firstUnreadEntryId
      : null;
  const olderCursor =
    typeof data.olderCursor === 'string' && data.olderCursor ? data.olderCursor : null;
  updateRecord<T>(key, (record) => {
    const visibleEntries = entries.filter((entry) => {
      const fields = entry as unknown as {queued?: boolean; queuedMessageId?: string};
      if (!fields.queued || !fields.queuedMessageId) return true;
      return !record.dismissedQueuedIds.includes(fields.queuedMessageId);
    });
    const nextTailEntries = mergeTailEntries(record.tailEntries, visibleEntries);
    const reconciled = reconcilePending(record, visibleEntries, submissions);
    const nextOlderState =
      olderCursor && record.olderState !== 'done' && record.olderState !== 'loading'
        ? 'idle'
        : record.olderState;
    const boundarySet = options.wasUnreadQuery
      ? boundaryEntryId
      : boundaryEntryId ?? record.boundaryEntryId;
    return {
      ...record,
      tailEntries: nextTailEntries,
      submissions,
      pending: reconciled.pending,
      entryKeys: reconciled.entryKeys,
      entryOverrides: reconciled.entryOverrides,
      state: 'ready',
      error: null,
      fence: data.fence ?? null,
      working: Boolean(data.working),
      queuedSendSupported: data.queuedMessageSendSupported === true,
      loadedTail: true,
      olderState: nextOlderState,
      olderCursor: olderCursor ?? record.olderCursor,
      preview: '',
      boundaryEntryId: boundarySet,
    };
  });
}

function fetchTailPage<T extends ThreadEntry>(
  target: ChatThreadTarget,
  locale: 'ja' | 'en',
  options: {prefetch?: boolean; unread?: boolean; fallbackError: string},
): Promise<TailOutcome<T>> {
  const key = threadKey(target.hostId, target.sessionId);
  const existing = tailInFlight.get(key);
  if (existing) return existing as Promise<TailOutcome<T>>;
  const params = [
    `host=${encodeURIComponent(target.hostId)}`,
    ...(options.unread ? ['unread=1'] : []),
    ...(options.prefetch ? ['prefetch=1'] : []),
  ].join('&');
  const request = (async (): Promise<TailOutcome<T>> => {
    try {
      const resp = await window.fetch(
        withLocaleParam(
          `./api/chats/${encodeURIComponent(target.sessionId)}?${params}`,
          locale,
        ),
      );
      const data = (await resp.json().catch(() => ({}))) as ThreadFetchData<T>;
      if (!resp.ok || !data.ok) {
        return {ok: false, error: data.error || options.fallbackError};
      }
      return {ok: true, data};
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : options.fallbackError,
      };
    }
  })();
  tailInFlight.set(key, request as Promise<TailOutcome<ThreadEntry>>);
  void request.finally(() => {
    if (tailInFlight.get(key) === (request as Promise<TailOutcome<ThreadEntry>>)) {
      tailInFlight.delete(key);
    }
  });
  return request;
}

function requestOlderLoad<T extends ThreadEntry>(
  key: string,
  target: ChatThreadTarget,
  locale: 'ja' | 'en',
): void {
  if (olderInFlight.has(key)) return;
  const record = getRecord<T>(key);
  if (!record || !record.loadedTail || record.olderState !== 'idle') return;
  const cursor = record.olderCursor;
  if (!cursor) return;
  updateRecord<T>(key, (current) => ({...current, olderState: 'loading'}));
  const request = (async () => {
    try {
      const resp = await window.fetch(
        withLocaleParam(
          `./api/chats/${encodeURIComponent(target.sessionId)}?host=${encodeURIComponent(target.hostId)}&older=${encodeURIComponent(cursor)}`,
          locale,
        ),
      );
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        entries?: T[];
        olderCursor?: string | null;
      };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'older failed');
      const olderEntries = Array.isArray(data.entries) ? data.entries : [];
      updateRecord<T>(key, (current) =>
        current.loadedTail
          ? {
              ...current,
              olderEntries: mergeOlderEntries(current.olderEntries, olderEntries),
              olderState: 'done',
              olderCursor:
                typeof data.olderCursor === 'string' && data.olderCursor
                  ? data.olderCursor
                  : null,
            }
          : current,
      );
    } catch {
      updateRecord<T>(key, (current) =>
        current.olderState === 'loading' ? {...current, olderState: 'error'} : current,
      );
    } finally {
      olderInFlight.delete(key);
    }
  })();
  olderInFlight.set(key, request);
  void request;
}

function findEntryElement(stream: HTMLElement, entryId: string): HTMLElement | null {
  for (const el of stream.querySelectorAll<HTMLElement>('[data-entry-id]')) {
    if (el.dataset.entryId === entryId) return el;
  }
  return null;
}

function findEntryElementByMarker(
  stream: HTMLElement,
  hostId: string,
  sessionId: string,
  marker: string,
): HTMLElement | null {
  for (const el of stream.querySelectorAll<HTMLElement>('[data-entry-id]')) {
    const id = el.dataset.entryId;
    if (id && entryMarker(hostId, sessionId, id) === marker) return el;
  }
  return null;
}

function isNearBottom(stream: HTMLElement): boolean {
  return stream.scrollHeight - stream.scrollTop - stream.clientHeight <= BOTTOM_TOLERANCE_PX;
}

function scrollToBottom(stream: HTMLElement, allowEndFallback: boolean): void {
  if (stream.scrollHeight > 0) {
    stream.scrollTop = stream.scrollHeight;
    return;
  }
  if (!allowEndFallback) return;
  const end = stream.lastElementChild as HTMLElement | null;
  end?.scrollIntoView?.({block: 'end'});
}

function scrollToDivider(stream: HTMLElement): boolean {
  const divider = stream.querySelector<HTMLElement>('[data-unread-divider="true"]');
  if (!divider) return false;
  if (typeof divider.scrollIntoView === 'function') {
    divider.scrollIntoView({block: 'start'});
  } else {
    stream.scrollTop = Math.max(0, divider.offsetTop - 56);
  }
  return true;
}

function captureAnchor(stream: HTMLElement): {entryId: string | null; px: number} {
  const streamRect = stream.getBoundingClientRect();
  const entries = stream.querySelectorAll<HTMLElement>('[data-entry-id]');
  if (entries.length === 0) return {entryId: null, px: 0};
  let fallback: HTMLElement | null = null;
  for (const el of entries) {
    const rect = el.getBoundingClientRect();
    if (rect.bottom <= streamRect.top + 1) continue;
    if (rect.top >= streamRect.bottom - 1) continue;
    if (!fallback) fallback = el;
    if (rect.top >= streamRect.top - 1) {
      return {entryId: el.dataset.entryId ?? null, px: rect.top - streamRect.top};
    }
  }
  if (fallback) {
    const rect = fallback.getBoundingClientRect();
    return {
      entryId: fallback.dataset.entryId ?? null,
      px: rect.top - streamRect.top,
    };
  }
  const first = entries[0]!;
  const firstRect = first.getBoundingClientRect();
  if (firstRect.top >= streamRect.bottom - 1) {
    return {
      entryId: first.dataset.entryId ?? null,
      px: firstRect.top - streamRect.top,
    };
  }
  const last = entries[entries.length - 1]!;
  const lastRect = last.getBoundingClientRect();
  return {
    entryId: last.dataset.entryId ?? null,
    px: lastRect.top - streamRect.top,
  };
}

type UseChatThreadOptions<T extends ThreadEntry> = {
  isActive: boolean;
  selected: ChatThreadTarget | null;
  streamRef: RefObject<HTMLDivElement | null>;
  loadFailedTitle: string;
  onMarkSeen: (
    hostId: string,
    orcaBotId: string,
    sessionId: string,
    shouldNotifyServer: boolean,
  ) => void;
  makePreviewEntry?: (preview: string) => T | null;
  pollIntervalMs?: number;
};

type PrefetchTask = {target: ChatThreadTarget; unread: boolean; priority: boolean};

export function useChatThread<T extends ThreadEntry>({
  isActive,
  selected,
  streamRef,
  loadFailedTitle,
  onMarkSeen,
  makePreviewEntry,
  pollIntervalMs = 6000,
}: UseChatThreadOptions<T>) {
  const {locale} = useI18n();
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const [, setViewTick] = useState(0);

  useSyncExternalStore(subscribeStore, getStoreVersion, getStoreVersion);

  const selectedRef = useRef<ChatThreadTarget | null>(selected);
  selectedRef.current = selected;
  const onMarkSeenRef = useRef(onMarkSeen);
  onMarkSeenRef.current = onMarkSeen;
  const failureTitleRef = useRef(loadFailedTitle);
  failureTitleRef.current = loadFailedTitle;

  const sessionKey = selected ? threadKey(selected.hostId, selected.sessionId) : null;
  const selectedKeyRef = useRef<string | null>(sessionKey);
  selectedKeyRef.current = sessionKey;
  const record = sessionKey ? getRecord<T>(sessionKey) : undefined;

  const metaRef = useRef<{hostId: string; sessionId: string; key: string} | null>(null);
  metaRef.current =
    selected && sessionKey
      ? {hostId: selected.hostId, sessionId: selected.sessionId, key: sessionKey}
      : null;

  const requestSeqRef = useRef(0);
  const pendingOpenRef = useRef<PendingOpen | null>(null);
  const preparedKeyRef = useRef<string | null>(null);
  const pendingFollowRef = useRef(false);
  const activeKeyRef = useRef<string | null>(null);
  const prevWorkingRef = useRef(false);
  const markedOpenRef = useRef(false);
  const scrollStateRef = useRef<{
    key: string | null;
    anchorId: string | null;
    anchorPx: number;
    atBottom: boolean;
  }>({key: null, anchorId: null, anchorPx: 0, atBottom: false});
  const saveTimerRef = useRef<number | null>(null);

  const [boundaryOverride, setBoundaryOverride] = useState<{value: UnreadBoundary | null} | null>(
    null,
  );
  const setUnreadBoundary = useCallback<Dispatch<SetStateAction<UnreadBoundary | null>>>(
    (action) => {
      setBoundaryOverride((prev) => {
        const base = prev?.value ?? null;
        const next = typeof action === 'function' ? action(base) : action;
        return {value: next};
      });
    },
    [],
  );
  const savedPosition = useMemo(
    () => (selected ? readStoredPosition(selected.hostId, selected.sessionId) : null),
    [selected],
  );
  const derivedBoundary: UnreadBoundary | null =
    selected && !savedPosition && record?.loadedTail && record.boundaryEntryId
      ? {sessionId: selected.sessionId, entryId: record.boundaryEntryId}
      : null;
  const overrideBoundary =
    boundaryOverride !== null &&
    boundaryOverride.value?.sessionId === selected?.sessionId
      ? boundaryOverride.value
      : null;
  const unreadBoundary = boundaryOverride !== null ? overrideBoundary : derivedBoundary;

  const previewText =
    selected && !record?.loadedTail ? record?.preview || selected.preview || '' : '';
  const placeholderEntry = useMemo(() => {
    if (!previewText || !makePreviewEntry) return null;
    return makePreviewEntry(previewText);
  }, [makePreviewEntry, previewText]);

  const applyEntryOverrides = useCallback(
    (entry: T, overrides: Record<string, Record<string, unknown>>): T => {
      const override = overrides[entry.id];
      return override ? ({...entry, ...override} as T) : entry;
    },
    [],
  );
  const threadEntries = useMemo<T[]>(() => {
    if (!record) return [];
    if (placeholderEntry) return [placeholderEntry];
    const combined =
      record.olderEntries.length > 0
        ? [...record.olderEntries, ...record.tailEntries]
        : record.tailEntries;
    return combined
      .filter((entry) => (entry as unknown as {queued?: boolean}).queued !== true)
      .map((entry) => applyEntryOverrides(entry, record.entryOverrides));
  }, [applyEntryOverrides, placeholderEntry, record]);
  const threadPending = useMemo<PendingThreadEntry<T>[]>(
    () => record?.pending ?? [],
    [record],
  );
  const threadServerQueued = useMemo<T[]>(() => {
    if (!record) return [];
    const matched = new Set<string>();
    for (const pending of record.pending) {
      matched.add(pending.clientOperationId);
      if (pending.queuedMessageId) matched.add(pending.queuedMessageId);
    }
    return record.tailEntries
      .filter((entry) => (entry as unknown as {queued?: boolean}).queued === true)
      .filter((entry) => {
        const qid = (entry as unknown as {queuedMessageId?: string}).queuedMessageId;
        if (!qid) return true;
        return !matched.has(qid);
      })
      .map((entry) => applyEntryOverrides(entry, record.entryOverrides));
  }, [applyEntryOverrides, record]);

  let threadState: ThreadState;
  if (!sessionKey) threadState = 'idle';
  else if (!record) threadState = 'loading';
  else if (record.loadedTail) threadState = 'ready';
  else if (record.state === 'error') threadState = 'error';
  else threadState = 'loading';

  const stateRef = useRef<ThreadState>(threadState);
  stateRef.current = threadState;
  const entriesRef = useRef<T[]>(threadEntries);
  entriesRef.current = threadEntries;

  const [skeletonVisible, setSkeletonVisible] = useState(false);
  useEffect(() => {
    if (!(threadState === 'loading' && threadEntries.length === 0)) {
      setSkeletonVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setSkeletonVisible(true), SKELETON_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [threadEntries.length, threadState]);

  const writePositionNow = useCallback(() => {
    const meta = metaRef.current;
    const state = scrollStateRef.current;
    if (!meta || state.key !== meta.key || !state.anchorId) return;
    writeStoredPosition(meta.hostId, meta.sessionId, state.anchorId, state.anchorPx);
  }, []);

  const scheduleSave = useCallback(() => {
    if (saveTimerRef.current !== null) return;
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      writePositionNow();
    }, SAVE_DELAY_MS);
  }, [writePositionNow]);

  const flushSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    writePositionNow();
  }, [writePositionNow]);

  const preservePosition = useCallback(() => {
    const stream = streamRef.current;
    const meta = metaRef.current;
    if (!stream || !meta || stateRef.current !== 'ready') return;
    if (pendingOpenRef.current) return;
    const state = scrollStateRef.current;
    if (state.key !== meta.key) return;
    if (state.atBottom) {
      scrollToBottom(stream, false);
      const captured = captureAnchor(stream);
      state.anchorId = captured.entryId;
      state.anchorPx = captured.px;
      scheduleSave();
      return;
    }
    if (state.anchorId) {
      const el = findEntryElement(stream, state.anchorId);
      if (el) {
        const rect = el.getBoundingClientRect();
        const streamRect = stream.getBoundingClientRect();
        const delta = rect.top - streamRect.top - state.anchorPx;
        if (Math.abs(delta) > 0.5) stream.scrollTop += delta;
        return;
      }
    }
    const captured = captureAnchor(stream);
    state.anchorId = captured.entryId;
    state.anchorPx = captured.px;
    scheduleSave();
  }, [scheduleSave, streamRef]);

  const handleScroll = useCallback(() => {
    const stream = streamRef.current;
    const meta = metaRef.current;
    if (!stream || !meta || pendingOpenRef.current) return;
    const state = scrollStateRef.current;
    if (state.key !== meta.key) return;
    state.atBottom = isNearBottom(stream);
    const captured = captureAnchor(stream);
    state.anchorId = captured.entryId;
    state.anchorPx = captured.px;
    scheduleSave();
  }, [scheduleSave, streamRef]);

  const refreshForTarget = useCallback(
    async (
      key: string,
      target: ChatThreadTarget,
      options: {silent?: boolean; unreadQuery?: boolean} = {},
    ): Promise<{submissions: ChatThreadSubmission[]} | null> => {
      const silent = Boolean(options.silent);
      const outcome = await fetchTailPage<T>(target, localeRef.current, {
        prefetch: false,
        unread: Boolean(options.unreadQuery),
        fallbackError: failureTitleRef.current,
      });
      if (outcome.ok) {
        applyTailOutcome<T>(key, outcome.data, {wasUnreadQuery: Boolean(options.unreadQuery)});
        const nowWorking = Boolean(outcome.data.working);
        const active = activeKeyRef.current === key && metaRef.current?.key === key;
        if (active && prevWorkingRef.current && !nowWorking && !markedOpenRef.current) {
          markedOpenRef.current = true;
          onMarkSeenRef.current(target.hostId, target.orcaBotId, target.sessionId, true);
        }
        if (active) prevWorkingRef.current = nowWorking;
        if (active) requestOlderLoad<T>(key, target, localeRef.current);
        return {submissions: parseThreadSubmissions(outcome.data.submissions)};
      }
      const meta = metaRef.current;
      if (!meta || meta.key !== key) return null;
      const current = getRecord<T>(key);
      if (!current || (current.tailEntries.length === 0 && current.olderEntries.length === 0)) {
        updateRecord<T>(key, (rec) =>
          rec.loadedTail ? rec : {...rec, error: outcome.error, state: 'error'},
        );
      } else if (!silent) {
        updateRecord<T>(key, (rec) => ({...rec, error: outcome.error}));
      }
      return null;
    },
    [],
  );

  const openThread = useCallback(
    async (target: ChatThreadTarget) => {
      const key = threadKey(target.hostId, target.sessionId);
      pendingOpenRef.current = null;
      pendingFollowRef.current = false;
      markedOpenRef.current = false;
      const saved = readStoredPosition(target.hostId, target.sessionId);
      const isRestore = saved !== null;
      const token = ++requestSeqRef.current;
      const existing = getRecord<T>(key);
      ensureRecord<T>(key);
      if (existing?.loadedTail) {
        prevWorkingRef.current = existing.working;
        updateRecord<T>(key, (current) => ({
          ...current,
          preview: target.preview ?? current.preview,
          olderState:
            current.olderState === 'error' && current.olderCursor ? 'idle' : current.olderState,
        }));
        const current = getRecord<T>(key)!;
        const boundaryId = !isRestore ? current.boundaryEntryId : null;
        setBoundaryOverride(
          !isRestore && boundaryId
            ? {value: {sessionId: target.sessionId, entryId: boundaryId}}
            : null,
        );
        if (target.needsSeen && !markedOpenRef.current) {
          markedOpenRef.current = true;
          onMarkSeenRef.current(target.hostId, target.orcaBotId, target.sessionId, true);
        }
        requestOlderLoad<T>(key, target, localeRef.current);
        void refreshForTarget(key, target, {silent: true});
        setViewTick((tick) => tick + 1);
        return;
      }
      updateRecord<T>(key, (current) => ({
        ...current,
        state: 'loading',
        error: null,
        preview: target.preview ?? current.preview,
        olderState: current.olderState === 'error' ? 'idle' : current.olderState,
      }));
      const unreadQuery = !isRestore && Boolean(target.needsSeen);
      const outcome = await fetchTailPage<T>(target, localeRef.current, {
        prefetch: false,
        unread: unreadQuery,
        fallbackError: failureTitleRef.current,
      });
      if (!outcome.ok) {
        updateRecord<T>(key, (current) =>
          current.loadedTail
            ? current
            : {...current, state: 'error', error: outcome.error},
        );
        return;
      }
      const active = activeKeyRef.current === key && requestSeqRef.current === token;
      const boundaryId =
        typeof outcome.data.firstUnreadEntryId === 'string' && outcome.data.firstUnreadEntryId
          ? outcome.data.firstUnreadEntryId
          : null;
      if (active) {
        if (isRestore && saved) {
          setBoundaryOverride(null);
          pendingOpenRef.current = {sessionId: target.sessionId, kind: 'restore', position: saved};
        } else {
          setBoundaryOverride(
            boundaryId ? {value: {sessionId: target.sessionId, entryId: boundaryId}} : null,
          );
          pendingOpenRef.current = {
            sessionId: target.sessionId,
            kind: 'initial',
            dividerEntryId: boundaryId,
          };
        }
      }
      applyTailOutcome<T>(key, outcome.data, {wasUnreadQuery: unreadQuery});
      if (!active) return;
      if (target.needsSeen && !markedOpenRef.current) {
        markedOpenRef.current = true;
        onMarkSeenRef.current(target.hostId, target.orcaBotId, target.sessionId, true);
      }
      prevWorkingRef.current = Boolean(outcome.data.working);
      requestOlderLoad<T>(key, target, localeRef.current);
      setViewTick((tick) => tick + 1);
    },
    [],
  );

  const refreshThread = useCallback(
    async (
      options: {silent?: boolean} = {},
    ): Promise<{submissions: ChatThreadSubmission[]} | null> => {
      const target = selectedRef.current;
      if (!target) return null;
      const key = threadKey(target.hostId, target.sessionId);
      const existing = getRecord<T>(key);
      if (
        existing?.state === 'error' &&
        !existing.loadedTail &&
        existing.tailEntries.length === 0 &&
        existing.olderEntries.length === 0
      ) {
        await openThread(target);
        return null;
      }
      const silent = Boolean(options.silent);
      if (!silent && (!existing || !existing.loadedTail) && entriesRef.current.length === 0) {
        updateRecord<T>(key, (rec) => ({...rec, state: 'loading', error: null}));
      }
      return refreshForTarget(key, target, {silent});
    },
    [openThread, refreshForTarget],
  );

  const resetThreadView = useCallback(() => {
    flushSave();
    activeKeyRef.current = null;
    preparedKeyRef.current = null;
    requestSeqRef.current += 1;
    pendingOpenRef.current = null;
    pendingFollowRef.current = false;
    prevWorkingRef.current = false;
    markedOpenRef.current = false;
    scrollStateRef.current = {key: null, anchorId: null, anchorPx: 0, atBottom: false};
    setBoundaryOverride(null);
  }, [flushSave]);

  const closeThread = useCallback(() => {
    flushSave();
    clearOpenThread();
    resetThreadView();
  }, [flushSave, resetThreadView]);

  const followBottom = useCallback(() => {
    pendingFollowRef.current = true;
    scrollStateRef.current.atBottom = true;
  }, []);

  const updateEntries = useCallback<Dispatch<SetStateAction<T[]>>>((action) => {
    const key = activeKeyRef.current ?? selectedKeyRef.current;
    if (!key) return;
    updateRecord<T>(key, (rec) => {
      const apply = (prev: T[]) => {
        const next = typeof action === 'function' ? (action as (prev: T[]) => T[])(prev) : action;
        return next;
      };
      const nextTail = apply(rec.tailEntries);
      const nextOlder = rec.olderEntries.length > 0 ? apply(rec.olderEntries) : rec.olderEntries;
      if (nextTail === rec.tailEntries && nextOlder === rec.olderEntries) return rec;
      return {...rec, tailEntries: nextTail, olderEntries: nextOlder};
    });
  }, []);

  const appendPendingMessage = useCallback(
    (target: ChatThreadTarget, item: PendingThreadEntry<T>) => {
      const key = threadKey(target.hostId, target.sessionId);
      ensureRecord<T>(key);
      updateRecord<T>(key, (rec) =>
        rec.pending.some((pending) => pending.localId === item.localId)
          ? rec
          : {...rec, pending: [...rec.pending, item]},
      );
    },
    [],
  );

  const updatePendingMessage = useCallback(
    (
      target: ChatThreadTarget,
      localId: string,
      updater: (item: PendingThreadEntry<T>) => PendingThreadEntry<T>,
    ) => {
      const key = threadKey(target.hostId, target.sessionId);
      updateRecord<T>(key, (rec) => {
        let changed = false;
        const pending = rec.pending.map((item) => {
          if (item.localId !== localId) return item;
          const next = updater(item);
          if (next !== item) changed = true;
          return next;
        });
        return changed ? {...rec, pending} : rec;
      });
    },
    [],
  );

  const removePendingMessage = useCallback((target: ChatThreadTarget, localId: string) => {
    const key = threadKey(target.hostId, target.sessionId);
    updateRecord<T>(key, (rec) => {
      if (!rec.pending.some((item) => item.localId === localId)) return rec;
      return {...rec, pending: rec.pending.filter((item) => item.localId !== localId)};
    });
  }, []);

  const dismissPendingMessage = useCallback((target: ChatThreadTarget, localId: string) => {
    const key = threadKey(target.hostId, target.sessionId);
    updateRecord<T>(key, (rec) => {
      const item = rec.pending.find((pending) => pending.localId === localId);
      if (!item) return rec;
      const queuedMessageId = item.queuedMessageId;
      return {
        ...rec,
        pending: rec.pending.filter((pending) => pending.localId !== localId),
        dismissedQueuedIds:
          queuedMessageId && !rec.dismissedQueuedIds.includes(queuedMessageId)
            ? [...rec.dismissedQueuedIds, queuedMessageId]
            : rec.dismissedQueuedIds,
        tailEntries: queuedMessageId
          ? rec.tailEntries.filter(
              (entry) =>
                !(
                  (entry as unknown as {queued?: boolean}).queued === true &&
                  (entry as unknown as {queuedMessageId?: string}).queuedMessageId ===
                    queuedMessageId
                ),
            )
          : rec.tailEntries,
      };
    });
  }, []);

  const dismissQueuedMessage = useCallback(
    (target: ChatThreadTarget, queuedMessageId: string | null | undefined) => {
      if (!queuedMessageId) return;
      const key = threadKey(target.hostId, target.sessionId);
      updateRecord<T>(key, (rec) => ({
        ...rec,
        dismissedQueuedIds: rec.dismissedQueuedIds.includes(queuedMessageId)
          ? rec.dismissedQueuedIds
          : [...rec.dismissedQueuedIds, queuedMessageId],
        tailEntries: rec.tailEntries.filter(
          (entry) =>
            !(
              (entry as unknown as {queued?: boolean}).queued === true &&
              (entry as unknown as {queuedMessageId?: string}).queuedMessageId ===
                queuedMessageId
            ),
        ),
      }));
    },
    [],
  );

  const readPendingMessage = useCallback((target: ChatThreadTarget, localId: string) => {
    const record = getRecord<T>(threadKey(target.hostId, target.sessionId));
    return record?.pending.find((item) => item.localId === localId) ?? null;
  }, []);

  const refreshThreadForTarget = useCallback(
    async (target: ChatThreadTarget, options: {silent?: boolean} = {}) => {
      const key = threadKey(target.hostId, target.sessionId);
      return refreshForTarget(key, target, {silent: options.silent ?? true});
    },
    [refreshForTarget],
  );

  const setThreadWorking = useCallback<Dispatch<SetStateAction<boolean>>>((action) => {
    const key = activeKeyRef.current ?? selectedKeyRef.current;
    if (!key) return;
    updateRecord<T>(key, (rec) => {
      const next = typeof action === 'function' ? action(rec.working) : action;
      return next === rec.working ? rec : {...rec, working: next};
    });
  }, []);

  const prefetchQueueRef = useRef<PrefetchTask[]>([]);
  const prefetchQueuedRef = useRef<Set<string>>(new Set());
  const prefetchActiveRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const pumpPrefetch = useCallback(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    while (prefetchActiveRef.current < PREFETCH_CONCURRENCY) {
      const task = prefetchQueueRef.current.shift();
      if (!task) return;
      const key = threadKey(task.target.hostId, task.target.sessionId);
      prefetchQueuedRef.current.delete(key);
      const rec = getRecord<T>(key);
      if (rec?.loadedTail || rec?.state === 'loading' || tailInFlight.has(key)) continue;
      prefetchActiveRef.current += 1;
      void (async () => {
        try {
          const outcome = await fetchTailPage<T>(task.target, localeRef.current, {
            prefetch: true,
            unread: task.unread,
            fallbackError: failureTitleRef.current,
          });
          if (outcome.ok) {
            applyTailOutcome<T>(key, outcome.data, {wasUnreadQuery: task.unread});
          }
        } finally {
          prefetchActiveRef.current -= 1;
          if (mountedRef.current) pumpPrefetch();
        }
      })();
    }
  }, []);

  const enqueuePrefetch = useCallback(
    (target: ChatThreadTarget, priority: boolean) => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const key = threadKey(target.hostId, target.sessionId);
      if (prefetchQueuedRef.current.has(key) || tailInFlight.has(key)) return;
      const rec = getRecord<T>(key);
      if (rec?.loadedTail || rec?.state === 'loading') return;
      const task: PrefetchTask = {
        target,
        unread: Boolean(target.needsSeen),
        priority,
      };
      prefetchQueuedRef.current.add(key);
      if (priority) prefetchQueueRef.current.unshift(task);
      else prefetchQueueRef.current.push(task);
      pumpPrefetch();
    },
    [pumpPrefetch],
  );

  const setPrefetchThreads = useCallback(
    (enabled: boolean, targets: ChatThreadTarget[] = []) => {
      if (!enabled) {
        prefetchQueueRef.current = [];
        prefetchQueuedRef.current.clear();
        return;
      }
      for (const target of targets) enqueuePrefetch(target, false);
    },
    [enqueuePrefetch],
  );

  const prefetchThreadNow = useCallback(
    (target: ChatThreadTarget) => {
      enqueuePrefetch(target, true);
    },
    [enqueuePrefetch],
  );

  useEffect(() => {
    if (!isActive || !selected || !sessionKey) {
      if (!selected) activeKeyRef.current = null;
      return;
    }
    if (activeKeyRef.current !== sessionKey) {
      activeKeyRef.current = sessionKey;
      rememberOpenThread(selected.hostId, selected.sessionId);
      void openThread(selected);
    } else {
      void refreshThread({silent: true});
    }
    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (stateRef.current === 'ready') void refreshThread({silent: true});
    }, pollIntervalMs);
    return () => window.clearInterval(interval);
  }, [isActive, openThread, pollIntervalMs, refreshThread, selected, sessionKey]);

  useLayoutEffect(() => {
    if (!selected || !sessionKey) {
      preparedKeyRef.current = null;
      return;
    }
    if (preparedKeyRef.current === sessionKey) return;
    preparedKeyRef.current = sessionKey;
    const saved = readStoredPosition(selected.hostId, selected.sessionId);
    const rec = getRecord<T>(sessionKey);
    if (saved) {
      pendingOpenRef.current = {sessionId: selected.sessionId, kind: 'restore', position: saved};
      return;
    }
    const boundaryId = rec?.loadedTail && rec.boundaryEntryId ? rec.boundaryEntryId : null;
    pendingOpenRef.current = {
      sessionId: selected.sessionId,
      kind: 'initial',
      dividerEntryId: boundaryId,
    };
  }, [selected, sessionKey]);

  useEffect(() => {
    if (!selected || !sessionKey || !record?.loadedTail || !record.boundaryEntryId) return;
    if (
      boundaryOverride?.value?.sessionId === selected.sessionId &&
      boundaryOverride.value.entryId === record.boundaryEntryId
    ) {
      updateRecord<T>(sessionKey, (rec) => ({...rec, boundaryEntryId: null}));
    }
  }, [boundaryOverride, record?.boundaryEntryId, record?.loadedTail, selected, sessionKey]);

  useLayoutEffect(() => {
    const stream = streamRef.current;
    const meta = metaRef.current;
    if (!stream || !meta) return;
    const rec = getRecord<T>(meta.key);
    if (!rec?.loadedTail || rec.state === 'error') {
      if (placeholderEntry) scrollToBottom(stream, false);
      return;
    }
    if (threadState !== 'ready') return;
    const pending = pendingOpenRef.current;
    if (pending && pending.sessionId === meta.sessionId) {
      const state = scrollStateRef.current;
      if (pending.kind === 'restore') {
        const el = findEntryElementByMarker(
          stream,
          meta.hostId,
          meta.sessionId,
          pending.position.entryMarker,
        );
        if (el && el.dataset.entryId) {
          pendingOpenRef.current = null;
          state.key = meta.key;
          const rect = el.getBoundingClientRect();
          const streamRect = stream.getBoundingClientRect();
          const delta = rect.top - streamRect.top - pending.position.px;
          if (Math.abs(delta) > 0.5) stream.scrollTop += delta;
          state.anchorId = el.dataset.entryId;
          state.anchorPx = pending.position.px;
        } else {
          if (rec.olderCursor && rec.olderState !== 'done' && rec.olderState !== 'error') {
            return;
          }
          pendingOpenRef.current = null;
          state.key = meta.key;
          scrollToBottom(stream, true);
          const captured = captureAnchor(stream);
          state.anchorId = captured.entryId;
          state.anchorPx = captured.px;
        }
      } else {
        pendingOpenRef.current = null;
        state.key = meta.key;
        if (pending.dividerEntryId && scrollToDivider(stream)) {
          const captured = captureAnchor(stream);
          state.anchorId = captured.entryId;
          state.anchorPx = captured.px;
        } else {
          scrollToBottom(stream, true);
          const captured = captureAnchor(stream);
          state.anchorId = captured.entryId;
          state.anchorPx = captured.px;
        }
      }
      state.atBottom = isNearBottom(stream);
      return;
    }
    const follow = pendingFollowRef.current;
    pendingFollowRef.current = false;
    const state = scrollStateRef.current;
    if (state.key !== meta.key) {
      state.key = meta.key;
      state.atBottom = isNearBottom(stream);
      const captured = captureAnchor(stream);
      state.anchorId = captured.entryId;
      state.anchorPx = captured.px;
      scheduleSave();
      return;
    }
    if (follow || state.atBottom) {
      state.atBottom = true;
      scrollToBottom(stream, follow);
      const captured = captureAnchor(stream);
      state.anchorId = captured.entryId;
      state.anchorPx = captured.px;
      scheduleSave();
      return;
    }
    preservePosition();
  }, [
    placeholderEntry,
    preservePosition,
    record?.olderCursor,
    record?.olderState,
    scheduleSave,
    sessionKey,
    streamRef,
    threadEntries,
    threadPending,
    threadServerQueued,
    threadState,
  ]);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream || !sessionKey) return;
    const onResize = () => preservePosition();
    let resizeObserver: ResizeObserver | null = null;
    let mutationObserver: MutationObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(onResize);
      const observeChildren = () => {
        if (!resizeObserver) return;
        resizeObserver.disconnect();
        resizeObserver.observe(stream);
        for (const child of Array.from(stream.children)) resizeObserver.observe(child);
      };
      observeChildren();
      if (typeof MutationObserver !== 'undefined') {
        mutationObserver = new MutationObserver(observeChildren);
        mutationObserver.observe(stream, {childList: true});
      }
    }
    window.addEventListener('resize', onResize);
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', onResize);
    return () => {
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      viewport?.removeEventListener('resize', onResize);
    };
  }, [preservePosition, sessionKey, streamRef]);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream || !sessionKey) return;
    stream.addEventListener('scroll', handleScroll, {passive: true});
    return () => stream.removeEventListener('scroll', handleScroll);
  }, [handleScroll, sessionKey, streamRef]);

  useEffect(() => {
    const flushOnHide = () => flushSave();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushSave();
    };
    window.addEventListener('pagehide', flushOnHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushOnHide);
      document.removeEventListener('visibilitychange', onVisibility);
      flushSave();
    };
  }, [flushSave]);

  return {
    threadState,
    threadEntries,
    threadPending,
    threadServerQueued,
    threadEntryKeys: record?.entryKeys ?? {},
    setThreadEntries: updateEntries,
    appendPendingMessage,
    updatePendingMessage,
    removePendingMessage,
    dismissPendingMessage,
    dismissQueuedMessage,
    readPendingMessage,
    refreshThreadForTarget,
    setPendingEntries: ((action: SetStateAction<PendingThreadEntry<T>[]>) => {
      const key = activeKeyRef.current ?? selectedKeyRef.current;
      if (!key) return;
      updateRecord<T>(key, (rec) => {
        const next =
          typeof action === 'function'
            ? (action as (prev: PendingThreadEntry<T>[]) => PendingThreadEntry<T>[])(rec.pending)
            : action;
        return next === rec.pending ? rec : {...rec, pending: next};
      });
    }) as Dispatch<SetStateAction<PendingThreadEntry<T>[]>>,
    threadFence: record?.fence ?? null,
    threadWorking: record?.working ?? false,
    setThreadWorking,
    threadQueuedSendSupported: record?.queuedSendSupported ?? false,
    threadError: record?.error ?? null,
    unreadBoundary,
    setUnreadBoundary,
    refreshThread,
    resetThreadView,
    closeThread,
    followBottom,
    preserveAfterLayout: preservePosition,
    skeletonVisible,
    setPrefetchThreads,
    prefetchThreadNow,
  };
}
