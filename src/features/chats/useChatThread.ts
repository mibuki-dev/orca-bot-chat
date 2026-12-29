import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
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
};

type ThreadEntry = {id: string};
export type ChatThreadSubmission = {
  clientMessageId: string;
  dispatchState: string;
  providerItemId: string | null;
};
type ThreadState = 'idle' | 'loading' | 'ready' | 'error';
type UnreadBoundary = {sessionId: string; entryId: string};
type StoredPosition = {entryMarker: string; px: number};
type PendingOpen =
  | {sessionId: string; kind: 'initial'; dividerEntryId: string | null}
  | {sessionId: string; kind: 'restore'; position: StoredPosition};

const SAVE_DELAY_MS = 120;
const BOTTOM_TOLERANCE_PX = 4;

const threadKey = (hostId: string, sessionId: string) => `${hostId}\n${sessionId}`;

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
    });
  }
  return submissions;
}

function mergeThreadEntries<T extends ThreadEntry>(prev: T[], next: T[]): T[] {
  if (prev.length === next.length && prev.every((entry, index) => sameEntry(entry, next[index]!))) {
    return prev;
  }
  if (prev.length === 0) return next;
  const byId = new Map(prev.map((entry) => [entry.id, entry]));
  let changed = prev.length !== next.length;
  const merged = next.map((entry, index) => {
    const old = byId.get(entry.id);
    const chosen = old && sameEntry(old, entry) ? old : entry;
    if (prev[index] !== chosen) changed = true;
    return chosen;
  });
  return changed ? merged : prev;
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

type UseChatThreadOptions = {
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
  pollIntervalMs?: number;
};

export function useChatThread<T extends ThreadEntry>({
  isActive,
  selected,
  streamRef,
  loadFailedTitle,
  onMarkSeen,
  pollIntervalMs = 6000,
}: UseChatThreadOptions) {
  const {locale} = useI18n();
  const [threadState, setThreadState] = useState<ThreadState>('idle');
  const [threadEntries, setThreadEntries] = useState<T[]>([]);
  const [threadFence, setThreadFence] = useState<string | null>(null);
  const [threadWorking, setThreadWorking] = useState(false);
  const [threadQueuedSendSupported, setThreadQueuedSendSupported] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [unreadBoundary, setUnreadBoundary] = useState<UnreadBoundary | null>(null);

  const selectedRef = useRef<ChatThreadTarget | null>(selected);
  selectedRef.current = selected;
  const onMarkSeenRef = useRef(onMarkSeen);
  onMarkSeenRef.current = onMarkSeen;
  const failureTitleRef = useRef(loadFailedTitle);
  failureTitleRef.current = loadFailedTitle;
  const entriesRef = useRef<T[]>(threadEntries);
  entriesRef.current = threadEntries;
  const stateRef = useRef<ThreadState>(threadState);
  stateRef.current = threadState;

  const sessionKey = selected ? threadKey(selected.hostId, selected.sessionId) : null;
  const metaRef = useRef<{hostId: string; sessionId: string; key: string} | null>(null);
  metaRef.current =
    selected && sessionKey
      ? {hostId: selected.hostId, sessionId: selected.sessionId, key: sessionKey}
      : null;

  const requestSeqRef = useRef(0);
  const pendingOpenRef = useRef<PendingOpen | null>(null);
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

  const openThread = useCallback(
    async (target: ChatThreadTarget) => {
      const requestSeq = ++requestSeqRef.current;
      const key = threadKey(target.hostId, target.sessionId);
      flushSave();
      pendingOpenRef.current = null;
      prevWorkingRef.current = false;
      markedOpenRef.current = false;
      setThreadState('loading');
      setThreadError(null);
      setThreadQueuedSendSupported(false);
      const saved = readStoredPosition(target.hostId, target.sessionId);
      const isRestore = saved !== null;
      try {
        const unreadQuery = !isRestore && target.needsSeen ? '&unread=1' : '';
        const resp = await window.fetch(
          withLocaleParam(
            `./api/chats/${encodeURIComponent(target.sessionId)}?host=${encodeURIComponent(target.hostId)}${unreadQuery}`,
            locale,
          ),
        );
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          fence?: string | null;
          working?: boolean;
          queuedMessageSendSupported?: boolean;
          entries?: T[];
          submissions?: unknown;
          firstUnreadEntryId?: string | null;
        };
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || failureTitleRef.current);
        }
        const meta = metaRef.current;
        if (!meta || meta.key !== key || requestSeq !== requestSeqRef.current) return;
        const nowWorking = Boolean(data.working);
        setThreadEntries(Array.isArray(data.entries) ? data.entries : []);
        setThreadFence(data.fence ?? null);
        setThreadWorking(nowWorking);
        setThreadQueuedSendSupported(data.queuedMessageSendSupported === true);
        setThreadState('ready');
        if (isRestore && saved) {
          setUnreadBoundary(null);
          pendingOpenRef.current = {sessionId: target.sessionId, kind: 'restore', position: saved};
        } else {
          const boundaryId =
            typeof data.firstUnreadEntryId === 'string' && data.firstUnreadEntryId
              ? data.firstUnreadEntryId
              : null;
          setUnreadBoundary(
            boundaryId ? {sessionId: target.sessionId, entryId: boundaryId} : null,
          );
          pendingOpenRef.current = {
            sessionId: target.sessionId,
            kind: 'initial',
            dividerEntryId: boundaryId,
          };
        }
        if (target.needsSeen && !markedOpenRef.current) {
          markedOpenRef.current = true;
          onMarkSeenRef.current(target.hostId, target.orcaBotId, target.sessionId, true);
        }
        prevWorkingRef.current = nowWorking;
      } catch (err) {
        const meta = metaRef.current;
        if (!meta || meta.key !== key || requestSeq !== requestSeqRef.current) return;
        setThreadError(err instanceof Error ? err.message : failureTitleRef.current);
        setThreadState('error');
      }
    },
    [flushSave, locale],
  );

  const refreshThread = useCallback(
    async (
      options: {silent?: boolean} = {},
    ): Promise<{submissions: ChatThreadSubmission[]} | null> => {
      const target = selectedRef.current;
      if (!target) return null;
      const key = threadKey(target.hostId, target.sessionId);
      if (stateRef.current === 'error' && entriesRef.current.length === 0) {
        await openThread(target);
        return null;
      }
      if (stateRef.current === 'loading') return null;
      const requestSeq = ++requestSeqRef.current;
      const silent = Boolean(options.silent);
      if (!silent && entriesRef.current.length === 0) {
        setThreadState('loading');
        setThreadError(null);
      }
      try {
        const resp = await window.fetch(
          withLocaleParam(
            `./api/chats/${encodeURIComponent(target.sessionId)}?host=${encodeURIComponent(target.hostId)}`,
            locale,
          ),
        );
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          fence?: string | null;
          working?: boolean;
          queuedMessageSendSupported?: boolean;
          entries?: T[];
          submissions?: unknown;
        };
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || failureTitleRef.current);
        }
        const meta = metaRef.current;
        if (!meta || meta.key !== key) return null;
        const submissions = parseThreadSubmissions(data.submissions);
        if (requestSeq !== requestSeqRef.current) return {submissions};
        const nowWorking = Boolean(data.working);
        const nextEntries = Array.isArray(data.entries) ? data.entries : [];
        setThreadEntries((prev) => mergeThreadEntries(prev, nextEntries));
        setThreadFence(data.fence ?? null);
        setThreadWorking(nowWorking);
        setThreadQueuedSendSupported(data.queuedMessageSendSupported === true);
        setThreadState('ready');
        setThreadError(null);
        if (prevWorkingRef.current && !nowWorking && !markedOpenRef.current) {
          markedOpenRef.current = true;
          onMarkSeenRef.current(target.hostId, target.orcaBotId, target.sessionId, true);
        }
        prevWorkingRef.current = nowWorking;
        return {submissions};
      } catch (err) {
        const meta = metaRef.current;
        if (!meta || meta.key !== key || requestSeq !== requestSeqRef.current) return null;
        const message = err instanceof Error ? err.message : failureTitleRef.current;
        if (entriesRef.current.length === 0) {
          setThreadError(message);
          setThreadState('error');
        } else if (!silent) {
          setThreadError(message);
        }
        return null;
      }
    },
    [openThread],
  );

  const resetThreadView = useCallback(() => {
    flushSave();
    activeKeyRef.current = null;
    requestSeqRef.current += 1;
    pendingOpenRef.current = null;
    pendingFollowRef.current = false;
    prevWorkingRef.current = false;
    markedOpenRef.current = false;
    scrollStateRef.current = {key: null, anchorId: null, anchorPx: 0, atBottom: false};
    setThreadEntries([]);
    setThreadFence(null);
    setThreadWorking(false);
    setThreadQueuedSendSupported(false);
    setThreadError(null);
    setThreadState('loading');
    setUnreadBoundary(null);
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
      if (stateRef.current === 'ready') void refreshThread({silent: true});
    }, pollIntervalMs);
    return () => window.clearInterval(interval);
  }, [isActive, openThread, pollIntervalMs, refreshThread, selected, sessionKey]);

  useLayoutEffect(() => {
    const stream = streamRef.current;
    const meta = metaRef.current;
    if (!stream || !meta || threadState !== 'ready') return;
    const pending = pendingOpenRef.current;
    if (pending && pending.sessionId === meta.sessionId) {
      pendingOpenRef.current = null;
      const state = scrollStateRef.current;
      state.key = meta.key;
      if (pending.kind === 'restore') {
        const el = findEntryElementByMarker(
          stream,
          meta.hostId,
          meta.sessionId,
          pending.position.entryMarker,
        );
        if (el && el.dataset.entryId) {
          const rect = el.getBoundingClientRect();
          const streamRect = stream.getBoundingClientRect();
          const delta = rect.top - streamRect.top - pending.position.px;
          if (Math.abs(delta) > 0.5) stream.scrollTop += delta;
          state.anchorId = el.dataset.entryId;
          state.anchorPx = pending.position.px;
        } else {
          scrollToBottom(stream, true);
          const captured = captureAnchor(stream);
          state.anchorId = captured.entryId;
          state.anchorPx = captured.px;
        }
      } else if (pending.dividerEntryId && scrollToDivider(stream)) {
        const captured = captureAnchor(stream);
        state.anchorId = captured.entryId;
        state.anchorPx = captured.px;
      } else {
        scrollToBottom(stream, true);
        const captured = captureAnchor(stream);
        state.anchorId = captured.entryId;
        state.anchorPx = captured.px;
      }
      state.atBottom = isNearBottom(stream);
      scheduleSave();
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
  }, [preservePosition, scheduleSave, sessionKey, streamRef, threadEntries, threadState]);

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
    setThreadEntries: setThreadEntries as Dispatch<SetStateAction<T[]>>,
    threadFence,
    threadWorking,
    setThreadWorking,
    threadQueuedSendSupported,
    threadError,
    unreadBoundary,
    setUnreadBoundary,
    refreshThread,
    resetThreadView,
    closeThread,
    followBottom,
    preserveAfterLayout: preservePosition,
  };
}
