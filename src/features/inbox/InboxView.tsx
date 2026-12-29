import {useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject} from 'react';
import {BottomSheet} from '@astryxdesign/core/BottomSheet';
import {Button} from '@astryxdesign/core/Button';
import {useMediaQuery} from '@astryxdesign/core/hooks';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Skeleton} from '@astryxdesign/core/Skeleton';
import {Tab, TabList} from '@astryxdesign/core/TabList';
import {AnimatePresence, MotionConfig, motion} from 'motion/react';
import {AnimatedIcon} from '../../components/icons/AnimatedIcon';
import {ClockIcon} from '../../components/icons/animated/clock';
import {RefreshCWIcon} from '../../components/icons/animated/refresh-cw';
import {SettingsIcon} from '../../components/icons/animated/settings';
import {
  MOBILE_LIST_VARIANTS,
  MOBILE_ROOM_TRANSITION,
  MOBILE_ROOM_VARIANTS,
} from '../../components/patterns/mobileRoomMotion';
import {useHistoryOverlay} from '../../components/patterns/historyOverlay';
import {SwipeBackSurface} from '../../components/patterns/SwipeBackSurface';
import {SwipeFilterPager} from '../../components/patterns/SwipeFilterPager';
import {localizeAgeLabel, useI18n, withLocaleParam} from '../../i18n';
import type {BoardCommands} from '../keyboard/boardCommands';
import {OPEN_INBOX_ITEM_EVENT, openExternalUrl, readOpenInboxItemUid} from '../links/externalLink';
import {fetchOkWithRetry} from '../shared/fetchOkWithRetry';
import {useScrollSaver} from '../shared/useScrollMemory';
import {
  itemMarker,
  readInboxListScroll,
  readInboxOpenItem,
  writeInboxListScroll,
  writeInboxOpenItem,
} from '../shared/viewState';
import type {PendingAttachment} from '../chats/attachments';
import {ConnectGuide} from '../connect/ConnectGuide';
import {BotAvatar} from './BotAvatar';
import {resolveBotOrder} from './botOrder';
import {createBotProfile, resolveBotProfile} from './bots';
import {ThreadPane} from './ThreadPane';
import type {BotId, BotProfile, InboxItem, OpenStyle} from './types';

type InboxViewProps = {
  openStyle: OpenStyle;
  isActive?: boolean;
  listResetTick?: number;
  resetViewTick?: number;
  boardCommandsRef?: MutableRefObject<BoardCommands | null>;
  botOrder: readonly string[];
  onBotProfilesChange?: (profiles: Record<string, BotProfile>) => void;
  onOpenSettings: () => void;
  onCountsChange?: (pendingCount: number, unreadCount: number) => void;
};

type LoadState = 'loading' | 'ready' | 'error';

type SnackbarNotice = {
  text: string;
  undoLaterUid?: string;
};

type InboxPayload = {
  bots?: Record<string, BotProfile>;
  items?: InboxItem[];
  failedBots?: string[];
  offlineHosts?: string[];
  needsPairing?: boolean;
};

type NotificationPayloadData = {
  hostId?: string;
  botId?: string;
};

const ALL_BOTS = 'all' as const;
const LATER_VIEW = 'later' as const;
const ANSWERED_VIEW = 'answered' as const;
type ListFilter = typeof ALL_BOTS | typeof LATER_VIEW | typeof ANSWERED_VIEW | BotId;

function buildAnswerRequestId(
  uid: string,
  questionId: string,
  wireAnswerText: string,
  attachmentIds: readonly string[] = [],
): string {
  const base = `${uid}\u0000${questionId}\u0000${wireAnswerText}`;
  const input = attachmentIds.length > 0 ? `${base}\u0000${attachmentIds.join(',')}` : base;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  const safeQ = (questionId || 'noq').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
  return `ans-${safeUid}-${safeQ}-${hex1}${hex2}`;
}

/** Changes when the same item's question changes. */
function questionKeyOf(item: InboxItem): string {
  return (
    item.questionKey ||
    `${item.hostId || 'local'}::${item.uid}::${item.questionId || item.othersEventNum || ''}`
  );
}

function consumeInitialUidParam(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const uid = params.get('uid');
  if (!uid) return null;
  params.delete('uid');
  const nextQuery = params.toString();
  const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
  window.history.replaceState({}, '', nextUrl);
  return uid;
}

async function readyServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return null;
  try {
    // Without an existing registration, serviceWorker.ready may never resolve.
    if (typeof navigator.serviceWorker.getRegistration === 'function') {
      const existing = await navigator.serviceWorker.getRegistration();
      if (!existing) return null;
    }
    return (await navigator.serviceWorker.ready) ?? null;
  } catch {
    return null;
  }
}

async function closeInboxNotificationForUid(uid: string): Promise<void> {
  const registration = await readyServiceWorkerRegistration();
  if (!registration || typeof registration.getNotifications !== 'function') return;
  try {
    const notifications = await registration.getNotifications({tag: `orca-bot-chat-${uid}`});
    for (const notification of notifications) {
      try {
        notification.close();
      } catch {}
    }
  } catch {}
}

function notificationMatchesSuccessfulFetch(
  data: NotificationPayloadData,
  payload: InboxPayload,
): boolean {
  const failedBots = payload.failedBots ?? [];
  const offlineHosts = payload.offlineHosts ?? [];
  const hostId = typeof data?.hostId === 'string' ? data.hostId : '';
  const botId = typeof data?.botId === 'string' ? data.botId : '';
  if (!hostId || !botId) {
    return failedBots.length === 0 && offlineHosts.length === 0;
  }
  const bots = payload.bots ?? {};
  const profile =
    bots[botId] ?? Object.values(bots).find((bot) => bot.name === botId || bot.id === botId);
  if (!profile) return false;
  if ((profile.hostId || 'local') !== hostId) return false;
  if ([profile.hostId, profile.hostName].some((name) => name && offlineHosts.includes(name))) {
    return false;
  }
  const botNames = [botId, profile.name].filter((name): name is string => Boolean(name));
  for (const label of failedBots) {
    if (typeof label !== 'string') continue;
    for (const name of botNames) {
      if (label === name) return false;
      if (label.startsWith(`${name} (`) && label.endsWith(')')) return false;
    }
  }
  return true;
}

async function closeStaleInboxNotifications(payload: InboxPayload): Promise<void> {
  const registration = await readyServiceWorkerRegistration();
  if (!registration || typeof registration.getNotifications !== 'function') return;
  try {
    const notifications = await registration.getNotifications();
    const activeUids = new Set(
      (payload.items ?? [])
        .filter((item) => item.status === 'needs_you' && !item.deferred)
        .map((item) => item.uid),
    );
    for (const notification of notifications) {
      const tag = typeof notification.tag === 'string' ? notification.tag : '';
      if (!tag.startsWith('orca-bot-chat-') || tag === 'orca-bot-chat-test') continue;
      const uid = tag.slice('orca-bot-chat-'.length);
      if (activeUids.has(uid)) continue;
      const data = (notification.data ?? {}) as NotificationPayloadData;
      if (!notificationMatchesSuccessfulFetch(data, payload)) continue;
      try {
        notification.close();
      } catch {}
    }
  } catch {}
}

export function InboxView({
  openStyle,
  isActive = true,
  listResetTick = 0,
  resetViewTick = 0,
  boardCommandsRef,
  botOrder,
  onBotProfilesChange,
  onOpenSettings,
  onCountsChange,
}: InboxViewProps) {
  const {locale, t} = useI18n();
  const isSplitView = useMediaQuery('(min-width: 768px) and (min-height: 480px)');
  const shellRef = useRef<HTMLDivElement | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [needsPairing, setNeedsPairing] = useState(false);
  const [botProfiles, setBotProfiles] = useState<Record<string, BotProfile>>({});

  useEffect(() => {
    onBotProfilesChange?.(botProfiles);
  }, [botProfiles, onBotProfilesChange]);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [failedBots, setFailedBots] = useState<string[]>([]);
  const [offlineHosts, setOfflineHosts] = useState<string[]>([]);
  const [listFilter, setListFilter] = useState<ListFilter>(ALL_BOTS);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [initialOpenItem] = useState(() => readInboxOpenItem());
  const restoringMarkerRef = useRef<string | null>(initialOpenItem);
  const [restoringItem, setRestoringItem] = useState(initialOpenItem !== null);
  const [restoreResolved, setRestoreResolved] = useState(initialOpenItem === null);
  const [adoptRestoredItem, setAdoptRestoredItem] = useState(initialOpenItem !== null);
  const [initialInboxListScroll] = useState(() => readInboxListScroll() ?? 0);
  const inboxListScrollsRef = useRef<Map<ListFilter, number>>(
    new Map([[ALL_BOTS, initialInboxListScroll]]),
  );
  const inboxListScrollSaver = useScrollSaver(writeInboxListScroll);
  const [roomSlideDir, setRoomSlideDir] = useState<1 | -1>(1);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<SnackbarNotice | null>(null);
  const [snackbarPlacement, setSnackbarPlacement] = useState<
    {bottom: number} | {top: number} | null
  >(null);
  const snackbarRef = useRef<HTMLDivElement | null>(null);
  const [submittingUid, setSubmittingUid] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const pendingTargetUidRef = useRef<string | null>(consumeInitialUidParam());
  const filterBarRef = useRef<HTMLDivElement | null>(null);
  const lastSwipeAtRef = useRef<number>(0);
  const answersSentRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const initialRetryRef = useRef(false);
  const loadLiveInboxRef = useRef<(isBackground?: boolean, fresh?: boolean) => Promise<void>>(
    async () => {},
  );
  const writeControllersRef = useRef<Map<string, AbortController>>(new Map());
  const pendingSeenRef = useRef<Map<string, {othersEventNum: number; retried: boolean}>>(new Map());
  const prevOpenStyleRef = useRef(openStyle);

  useEffect(() => {
    if (prevOpenStyleRef.current !== openStyle) {
      prevOpenStyleRef.current = openStyle;
      setSheetOpen(false);
      if (!isSplitView) setSelectedUid(null);
    }
  }, [isSplitView, openStyle]);

  const beginWrite = useCallback((key: string) => {
    const controllers = writeControllersRef.current;
    controllers.get(key)?.abort();
    const controller = new AbortController();
    controllers.set(key, controller);
    return controller;
  }, []);

  const sendMark = useCallback(
    (item: InboxItem, mode: 'seen' | 'unread', onFailure: () => void) => {
      if (!item.orcaBotId || !item.othersEventNum) return;
      const controller = beginWrite(`mark:${item.uid}`);
      void fetchOkWithRetry(
        withLocaleParam(`./api/items/${encodeURIComponent(item.uid)}/mark`, locale),
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            hostId: item.hostId,
            orcaBotId: item.orcaBotId,
            questionKey: questionKeyOf(item),
            ...(mode === 'seen' ? {seen: item.othersEventNum} : {unread: item.othersEventNum}),
          }),
        },
        {signal: controller.signal},
      ).then(
        () => {
          if (
            mode === 'seen' &&
            pendingSeenRef.current.get(item.uid)?.othersEventNum === item.othersEventNum
          ) {
            pendingSeenRef.current.delete(item.uid);
          }
        },
        () => {
          if (controller.signal.aborted) return;
          onFailure();
        },
      );
    },
    [beginWrite, locale],
  );

  const syncMarkToServer = useCallback(
    (item: InboxItem, mode: 'seen' | 'unread') => {
      sendMark(item, mode, () => {
        if (mode === 'seen') {
          if (item.othersEventNum !== undefined) {
            pendingSeenRef.current.set(item.uid, {
              othersEventNum: item.othersEventNum,
              retried: false,
            });
          }
          void loadLiveInboxRef.current(true, true);
          return;
        }
        setSnackbar({text: t('snackUnreadFailed')});
        void loadLiveInboxRef.current(true, true);
      });
    },
    [sendMark, t],
  );

  const closeMobileRoom = useCallback((dir: 1 | -1 = 1) => {
    setRoomSlideDir(dir);
    setSubmitError(null);
    setSelectedUid(null);
  }, []);

  const closeMobileDetail = useCallback(() => {
    setSheetOpen(false);
    closeMobileRoom(1);
  }, [closeMobileRoom]);

  const selectedForHistory = selectedUid
    ? items.find((entry) => entry.uid === selectedUid)
    : null;
  const selectedHistoryKey = selectedForHistory
    ? itemMarker(selectedForHistory.hostId, selectedForHistory.uid)
    : undefined;

  useHistoryOverlay(
    isActive && !isSplitView && (selectedUid !== null || sheetOpen),
    closeMobileDetail,
    selectedHistoryKey,
    adoptRestoredItem && selectedUid !== null,
  );

  const prevResetTickRef = useRef(listResetTick);
  useEffect(() => {
    if (prevResetTickRef.current === listResetTick) return;
    prevResetTickRef.current = listResetTick;
    if (!isSplitView && (selectedUid !== null || sheetOpen)) {
      setSheetOpen(false);
      closeMobileRoom(1);
    }
  }, [closeMobileRoom, isSplitView, listResetTick, selectedUid, sheetOpen]);

  const prevViewResetTickRef = useRef(resetViewTick);
  useEffect(() => {
    if (prevViewResetTickRef.current === resetViewTick) return;
    prevViewResetTickRef.current = resetViewTick;
    inboxListScrollSaver.cancel();
    inboxListScrollsRef.current.clear();
    inboxListScrollsRef.current.set(ALL_BOTS, 0);
    setRoomSlideDir(1);
    setSheetOpen(false);
    setSubmitError(null);
    setSnackbar(null);
    setListFilter(ALL_BOTS);
    setSelectedUid(null);
    setAdoptRestoredItem(false);
  }, [inboxListScrollSaver, resetViewTick]);

  const openItem = useCallback(
    (item: InboxItem, options?: {restored?: boolean}) => {
      if (Date.now() - lastSwipeAtRef.current < 260) return;
      setRoomSlideDir(1);
      setSubmitError(null);
      if (!options?.restored) setAdoptRestoredItem(false);
      setSelectedUid(item.uid);
      void closeInboxNotificationForUid(item.uid);
      if (item.unread) {
        setItems((current) =>
          current.map((entry) => (entry.uid === item.uid ? {...entry, unread: false} : entry)),
        );
        syncMarkToServer(item, 'seen');
      }
      if (!isSplitView && openStyle === 'sheet') {
        setSheetOpen(true);
      }
    },
    [isSplitView, openStyle, syncMarkToServer],
  );

  const loadLiveInbox = useCallback(
    async (isBackground = false, fresh = false) => {
      if (!isBackground) {
        setIsRefreshing(true);
      }
      try {
        let response: Response;
        let answersBefore: number;
        do {
          // If an answer was sent while waiting, the list still shows it; fetch again.
          answersBefore = answersSentRef.current;
          response = await window.fetch(
            withLocaleParam(fresh ? './api/inbox?fresh=1' : './api/inbox', locale),
            {
              headers: {Accept: 'application/json'},
            },
          );
        } while (answersSentRef.current !== answersBefore);
        const contentType = response.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) {
          throw new Error(t('inboxBadResponse'));
        }
        const payload = (await response.json()) as InboxPayload & {
          ok?: boolean;
          mode?: string;
          error?: string;
        };
        if (
          !response.ok ||
          !payload.ok ||
          (payload.mode !== 'live' && payload.mode !== 'demo')
        ) {
          throw new Error(payload.error || t('listHttpError', {status: response.status}));
        }
        if (payload.needsPairing) {
          setNeedsPairing(true);
          setItems([]);
          setFailedBots([]);
          setOfflineHosts([]);
          pendingSeenRef.current.clear();
          setLiveError(null);
          setLoadState('ready');
          return;
        }
        setNeedsPairing(false);
        if (payload.bots) {
          setBotProfiles((prev) => {
            const merged: Record<string, BotProfile> = {...prev};
            for (const [key, val] of Object.entries(payload.bots ?? {})) {
              merged[key] = createBotProfile(key, {...prev[key], ...val});
            }
            return merged;
          });
        }
        setFailedBots(Array.isArray(payload.failedBots) ? payload.failedBots : []);
        const offlineHostsNow = Array.isArray(payload.offlineHosts) ? payload.offlineHosts : [];
        setOfflineHosts(offlineHostsNow);
        const freshNeedsYou = payload.items ?? [];
        const pendingSeen = pendingSeenRef.current;
        const retrySeenItems: InboxItem[] = [];
        const displayedNeedsYou = freshNeedsYou.map((item) => {
          const pending = pendingSeen.get(item.uid);
          if (!pending) return item;
          if (item.othersEventNum !== pending.othersEventNum) {
            pendingSeen.delete(item.uid);
            return item;
          }
          const hostOffline = [item.hostId, item.hostName].some(
            (name) => name && offlineHostsNow.includes(name),
          );
          if (!hostOffline && !pending.retried) {
            pending.retried = true;
            retrySeenItems.push(item);
          }
          return {...item, unread: false};
        });
        if (offlineHostsNow.length === 0) {
          const presentUids = new Set(freshNeedsYou.map((item) => item.uid));
          for (const uid of Array.from(pendingSeen.keys())) {
            if (!presentUids.has(uid)) pendingSeen.delete(uid);
          }
        }
        setItems((prev) => {
          const sessionAnswered = prev.filter((p) => p.status === 'answered');
          const freshUids = new Set(displayedNeedsYou.map((f) => f.uid));
          const keptAnswered = sessionAnswered.filter((a) => !freshUids.has(a.uid));
          return [...displayedNeedsYou, ...keptAnswered];
        });
        for (const retryItem of retrySeenItems) {
          sendMark(retryItem, 'seen', () => {});
        }
        hasLoadedRef.current = true;
        setLoadState('ready');
        setLiveError(null);
        void closeStaleInboxNotifications(payload);

        const targetUid = pendingTargetUidRef.current;
        if (targetUid) {
          pendingTargetUidRef.current = null;
          restoringMarkerRef.current = null;
          const targetItem = displayedNeedsYou.find((entry) => entry.uid === targetUid);
          if (targetItem) {
            if (targetItem.deferred) {
              setListFilter(LATER_VIEW);
            }
            if (targetItem.status === 'answered') {
              setListFilter(ANSWERED_VIEW);
            }
            openItem(targetItem);
          } else {
            setAdoptRestoredItem(false);
          }
          setRestoringItem(false);
          setRestoreResolved(true);
        } else if (restoringMarkerRef.current) {
          const marker = restoringMarkerRef.current;
          restoringMarkerRef.current = null;
          const restoredItem = displayedNeedsYou.find(
            (entry) => itemMarker(entry.hostId, entry.uid) === marker,
          );
          if (restoredItem) {
            if (restoredItem.deferred) {
              setListFilter(LATER_VIEW);
            }
            if (restoredItem.status === 'answered') {
              setListFilter(ANSWERED_VIEW);
            }
            openItem(restoredItem, {restored: true});
          } else {
            setAdoptRestoredItem(false);
            writeInboxOpenItem(null);
          }
          setRestoringItem(false);
          setRestoreResolved(true);
        }
      } catch (err) {
        if (!isBackground) {
          if (hasLoadedRef.current) {
            setSnackbar({text: t('refreshFailed')});
          } else if (
            (pendingTargetUidRef.current || restoringMarkerRef.current) &&
            !initialRetryRef.current
          ) {
            initialRetryRef.current = true;
            void loadLiveInboxRef.current(false);
          } else {
            setLoadState('error');
            setLiveError(err instanceof Error ? err.message : t('checkConnection'));
          }
        }
      } finally {
        if (!isBackground) {
          setIsRefreshing(false);
        }
      }
    },
    [locale, openItem, sendMark, t],
  );
  loadLiveInboxRef.current = loadLiveInbox;

  useEffect(() => {
    void loadLiveInbox(false);
  }, [loadLiveInbox]);

  const openItemByUid = useCallback(
    (uid: string) => {
      const match = items.find((entry) => entry.uid === uid);
      if (match) {
        setListFilter(match.deferred ? LATER_VIEW : ALL_BOTS);
        openItem(match);
      } else {
        pendingTargetUidRef.current = uid;
        void loadLiveInbox(true);
      }
    },
    [items, loadLiveInbox, openItem],
  );

  useEffect(() => {
    if (loadState !== 'ready') return;
    const onVis = () => {
      if (!document.hidden) void loadLiveInbox(true);
    };
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadLiveInbox(true);
    }, 20_000);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [loadState, loadLiveInbox]);

  useEffect(() => {
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    if (!sw || typeof sw.addEventListener !== 'function') return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as {type?: string; url?: string} | null;
      if (data?.type === 'orca-bot-chat:refresh') {
        void loadLiveInbox(true);
        return;
      }
      if (data?.type !== 'orca-bot-chat:navigate' || typeof data.url !== 'string') return;
      const qIndex = data.url.indexOf('?');
      if (qIndex === -1) return;
      const uid = new URLSearchParams(data.url.slice(qIndex)).get('uid');
      if (!uid) return;
      window.dispatchEvent(new CustomEvent<{uid: string}>(OPEN_INBOX_ITEM_EVENT, {detail: {uid}}));
    };
    sw.addEventListener('message', onMessage);
    return () => sw.removeEventListener('message', onMessage);
  }, [loadLiveInbox, openItemByUid]);

  useEffect(() => {
    const onOpenInboxItem = (event: Event) => {
      const uid = readOpenInboxItemUid(event);
      if (uid) openItemByUid(uid);
    };
    window.addEventListener(OPEN_INBOX_ITEM_EVENT, onOpenInboxItem);
    return () => window.removeEventListener(OPEN_INBOX_ITEM_EVENT, onOpenInboxItem);
  }, [openItemByUid]);

  useEffect(() => {
    if (!snackbar) return;
    const id = window.setTimeout(() => setSnackbar(null), 3600);
    return () => window.clearTimeout(id);
  }, [snackbar]);

  const activePendingItems = useMemo(
    () =>
      items
        .filter((item) => item.status === 'needs_you' && !item.deferred)
        .sort(
          (a, b) =>
            Number(b.unread) - Number(a.unread) || a.updatedAtMinutesAgo - b.updatedAtMinutesAgo,
        ),
    [items],
  );

  const laterItems = useMemo(
    () =>
      items
        .filter((item) => item.status === 'needs_you' && item.deferred)
        .sort((a, b) => a.updatedAtMinutesAgo - b.updatedAtMinutesAgo),
    [items],
  );

  const answeredItems = useMemo(
    () => items.filter((item) => item.status === 'answered'),
    [items],
  );

  const unreadTotal = useMemo(
    () => activePendingItems.filter((item) => item.unread).length,
    [activePendingItems],
  );

  useEffect(() => {
    if (loadState === 'ready') {
      onCountsChange?.(activePendingItems.length, unreadTotal);
    }
  }, [activePendingItems.length, loadState, onCountsChange, unreadTotal]);

  useEffect(() => {
    if (loadState !== 'ready') return;
    const appName = 'Orca Bot Chat';
    document.title = unreadTotal > 0 ? `(${unreadTotal}) ${appName}` : appName;
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (activePendingItems.length > 0 && typeof nav.setAppBadge === 'function') {
      void nav.setAppBadge(activePendingItems.length).catch(() => {});
    } else if (activePendingItems.length === 0 && typeof nav.clearAppBadge === 'function') {
      void nav.clearAppBadge().catch(() => {});
    }
  }, [activePendingItems.length, loadState, unreadTotal]);

  const itemsForFilter = useCallback(
    (targetFilter: ListFilter): InboxItem[] => {
      if (targetFilter === ANSWERED_VIEW) return answeredItems;
      if (targetFilter === LATER_VIEW) return laterItems;
      if (targetFilter === ALL_BOTS) return activePendingItems;
      return activePendingItems.filter((item) => item.botId === targetFilter);
    },
    [activePendingItems, answeredItems, laterItems],
  );

  const visibleList = useMemo(
    () => itemsForFilter(listFilter),
    [itemsForFilter, listFilter],
  );

  const botCounts = useMemo(() => {
    const counts = new Map<BotId, number>();
    for (const item of activePendingItems) {
      counts.set(item.botId, (counts.get(item.botId) ?? 0) + 1);
    }
    return counts;
  }, [activePendingItems]);

  const filterableBots = useMemo(() => {
    const allIds = Array.from(
      new Set([...resolveBotOrder(botOrder, Object.keys(botProfiles)), ...Object.keys(botProfiles)]),
    );
    return allIds.filter((id) => (botCounts.get(id) ?? 0) > 0 || listFilter === id);
  }, [botCounts, botOrder, botProfiles, listFilter]);

  const showLaterTab = laterItems.length > 0 || listFilter === LATER_VIEW;
  const showAnsweredTab = answeredItems.length > 0 || listFilter === ANSWERED_VIEW;

  const tabOrder = useMemo<ListFilter[]>(() => {
    const order: ListFilter[] = [ALL_BOTS, ...filterableBots];
    if (showLaterTab) order.push(LATER_VIEW);
    if (showAnsweredTab) order.push(ANSWERED_VIEW);
    return order;
  }, [filterableBots, showAnsweredTab, showLaterTab]);

  useEffect(() => {
    const activeTab = filterBarRef.current?.querySelector<HTMLElement>(
      '[role="tab"][aria-selected="true"]',
    );
    activeTab?.scrollIntoView?.({behavior: 'smooth', block: 'nearest', inline: 'nearest'});
  }, [listFilter]);

  const selectTab = useCallback((next: ListFilter) => {
    setListFilter(next);
    setSubmitError(null);
    setSelectedUid(null);
  }, []);

  const selectedItem = useMemo(() => {
    if (selectedUid) {
      const found = items.find((item) => item.uid === selectedUid);
      if (found) return found;
    }
    if (isSplitView) {
      return visibleList[0] ?? null;
    }
    return null;
  }, [isSplitView, items, selectedUid, visibleList]);

  useEffect(() => {
    if (!restoreResolved || loadState !== 'ready') return;
    if (!selectedUid) {
      writeInboxOpenItem(null);
      return;
    }
    const item = items.find((entry) => entry.uid === selectedUid);
    if (item) writeInboxOpenItem(itemMarker(item.hostId, item.uid));
  }, [items, loadState, restoreResolved, selectedUid]);

  useEffect(() => {
    if (isSplitView && selectedItem && selectedItem.uid !== selectedUid) {
      setSelectedUid(selectedItem.uid);
    }
  }, [isSplitView, selectedItem, selectedUid]);

  const sheetSnackbarVisible =
    loadState === 'ready' &&
    !isSplitView &&
    openStyle === 'sheet' &&
    sheetOpen &&
    selectedItem !== null;

  useEffect(() => {
    if (!snackbar) {
      setSnackbarPlacement(null);
      return;
    }
    const inSheet = sheetSnackbarVisible;
    const root = inSheet
      ? document.querySelector<HTMLElement>('.astryx-bottom-sheet')
      : shellRef.current;
    if (!root) {
      setSnackbarPlacement(null);
      return;
    }
    const findHeaderBottom = () => {
      if (inSheet) {
        const sheetRect = root.getBoundingClientRect();
        const handle = root.querySelector<HTMLElement>('.astryx-bottom-sheet-handle');
        const handleRect = handle?.getBoundingClientRect();
        const baseTop =
          handleRect && handleRect.height > 0 && handleRect.bottom > sheetRect.top
            ? handleRect.bottom
            : sheetRect.top;
        const heading = root.querySelector<HTMLElement>('.sheet-item-heading');
        const headingRect = heading?.getBoundingClientRect();
        return headingRect && headingRect.height > 0 && headingRect.bottom > baseTop
          ? headingRect.bottom
          : baseTop;
      }
      const header = root.querySelector<HTMLElement>('.thread-header');
      const rect = header?.getBoundingClientRect();
      return rect && rect.height > 0 ? rect.bottom : 0;
    };
    const update = () => {
      const docks = Array.from(root.querySelectorAll<HTMLElement>('.reply-dock'));
      const dock = docks.find((el) => {
        const rect = el.getBoundingClientRect();
        return rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
      });
      if (!dock) {
        setSnackbarPlacement((prev) => (prev === null ? prev : null));
        return;
      }
      const dockRect = dock.getBoundingClientRect();
      const containerRect = inSheet ? root.getBoundingClientRect() : null;
      const containerTop = containerRect ? containerRect.top : 0;
      const containerBottom = containerRect ? containerRect.bottom : window.innerHeight;
      const snackbarHeight = snackbarRef.current?.getBoundingClientRect().height || 42;
      const margin = 8;
      const headerBottom = findHeaderBottom();
      const fitsAboveDock = dockRect.top - margin - snackbarHeight >= headerBottom + margin;
      const next: {bottom: number} | {top: number} = fitsAboveDock
        ? {bottom: Math.round(containerBottom - dockRect.top + margin)}
        : {top: Math.round(headerBottom + margin - containerTop)};
      setSnackbarPlacement((prev) => {
        if (prev && 'bottom' in next && 'bottom' in prev && prev.bottom === next.bottom) {
          return prev;
        }
        if (prev && 'top' in next && 'top' in prev && prev.top === next.top) return prev;
        return next;
      });
    };
    update();
    window.addEventListener('resize', update);
    if (typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    const targets: Element[] = [root];
    const dock = root.querySelector<HTMLElement>('.reply-dock');
    if (dock) targets.push(dock);
    if (snackbarRef.current) targets.push(snackbarRef.current);
    const header = root.querySelector<HTMLElement>(
      inSheet ? '.sheet-item-heading' : '.thread-header',
    );
    if (header) targets.push(header);
    for (const target of targets) observer.observe(target);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [snackbar, sheetSnackbarVisible, isSplitView, openStyle, selectedItem, sheetOpen]);

  const handleMarkUnread = (item: InboxItem) => {
    pendingSeenRef.current.delete(item.uid);
    setItems((current) =>
      current.map((entry) => (entry.uid === item.uid ? {...entry, unread: true} : entry)),
    );
    syncMarkToServer(item, 'unread');
    setSelectedUid(null);
    setSheetOpen(false);
  };

  const persistLaterToServer = useCallback(
    async (
      item: InboxItem,
      nextDeferred: boolean,
    ): Promise<'ok' | 'failed' | 'superseded'> => {
      const questionKey = questionKeyOf(item);
      const controller = beginWrite(`later:${item.uid}`);
      try {
        await fetchOkWithRetry(
          withLocaleParam(`./api/items/${encodeURIComponent(item.uid)}/later`, locale),
          {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({deferred: nextDeferred, questionKey}),
          },
          {signal: controller.signal},
        );
        return 'ok';
      } catch {
        return controller.signal.aborted ? 'superseded' : 'failed';
      }
    },
    [beginWrite, locale],
  );

  const handleToggleLater = useCallback(
    (item: InboxItem, nextDeferred: boolean) => {
      const nextInList = visibleList.filter((entry) => entry.uid !== item.uid)[0]?.uid ?? null;
      if (item.unread && nextDeferred) {
        syncMarkToServer(item, 'seen');
      }
      setItems((current) =>
        current.map((entry) =>
          entry.uid === item.uid
            ? {...entry, deferred: nextDeferred, ...(nextDeferred ? {unread: false} : {})}
            : entry,
        ),
      );
      void persistLaterToServer(item, nextDeferred).then((result) => {
        if (result !== 'failed') return;
        setSnackbar({text: t(nextDeferred ? 'snackLaterFailed' : 'snackBackFailed')});
        void loadLiveInboxRef.current(true, true);
      });
      if (nextDeferred) {
        void closeInboxNotificationForUid(item.uid);
      }

      setSheetOpen(false);
      setSubmitError(null);
      if (isSplitView) {
        setSelectedUid(nextInList);
      } else {
        setSelectedUid(null);
      }

      setSnackbar(
        nextDeferred
          ? {text: t('snackLater'), undoLaterUid: item.uid}
          : {text: t('snackBackToPending')},
      );
    },
    [isSplitView, persistLaterToServer, syncMarkToServer, t, visibleList],
  );

  const selectItemByKeyboard = useCallback(
    (item: InboxItem) => {
      setRoomSlideDir(1);
      setSubmitError(null);
      setSelectedUid(item.uid);
      void closeInboxNotificationForUid(item.uid);
      if (item.unread) {
        setItems((current) =>
          current.map((entry) => (entry.uid === item.uid ? {...entry, unread: false} : entry)),
        );
        syncMarkToServer(item, 'seen');
      }
      if (!isSplitView && openStyle === 'sheet') {
        setSheetOpen(true);
      }
    },
    [isSplitView, openStyle, syncMarkToServer],
  );

  useEffect(() => {
    if (!isActive || !boardCommandsRef) return;
    const scrollRowIntoView = (uid: string) => {
      const row = shellRef.current?.querySelector<HTMLElement>(`[data-item-uid="${uid}"]`);
      row?.scrollIntoView?.({block: 'nearest'});
    };
    boardCommandsRef.current = {
      moveSelection: (delta) => {
        if (visibleList.length === 0) return;
        const curIdx = selectedItem
          ? visibleList.findIndex((it) => it.uid === selectedItem.uid)
          : -1;
        const nextIdx =
          curIdx < 0
            ? 0
            : Math.max(0, Math.min(visibleList.length - 1, curIdx + delta));
        const target = visibleList[nextIdx]!;
        if (isSplitView || selectedUid !== null) {
          selectItemByKeyboard(target);
          scrollRowIntoView(target.uid);
        } else {
          const row = shellRef.current?.querySelector<HTMLElement>(
            `[data-item-uid="${target.uid}"]`,
          );
          row?.focus();
          row?.scrollIntoView?.({block: 'nearest'});
        }
      },
      moveEdge: (edge) => {
        if (visibleList.length === 0) return;
        const target =
          edge === 'first' ? visibleList[0]! : visibleList[visibleList.length - 1]!;
        if (isSplitView || selectedUid !== null) {
          selectItemByKeyboard(target);
          scrollRowIntoView(target.uid);
        } else {
          const row = shellRef.current?.querySelector<HTMLElement>(
            `[data-item-uid="${target.uid}"]`,
          );
          row?.focus();
          row?.scrollIntoView?.({block: 'nearest'});
        }
      },
      cycleFilter: (delta) => {
        if (tabOrder.length <= 1) return;
        const idx = tabOrder.indexOf(listFilter);
        const nextIdx = ((idx < 0 ? 0 : idx) + delta + tabOrder.length) % tabOrder.length;
        selectTab(tabOrder[nextIdx]!);
      },
      focusInput: () => {
        const input = shellRef.current?.querySelector<HTMLElement>(
          '[data-inbox-composer-input="true"]',
        );
        input?.focus();
      },
      activatePrimary: () => {
        if (!isSplitView && selectedUid === null && visibleList.length > 0) {
          selectItemByKeyboard(visibleList[0]!);
          return;
        }
        const recBtn =
          shellRef.current?.querySelector<HTMLButtonElement>('.reply-choice-recommended') ??
          shellRef.current?.querySelector<HTMLButtonElement>(
            '.reply-choice-btn, .multi-opt-btn, .multi-submit-primary-btn',
          );
        if (recBtn) {
          recBtn.focus();
          return;
        }
        shellRef.current
          ?.querySelector<HTMLElement>('[data-inbox-composer-input="true"]')
          ?.focus();
      },
      toggleDefer: () => {
        if (selectedItem && selectedItem.status === 'needs_you') {
          handleToggleLater(selectedItem, !selectedItem.deferred);
        }
      },
      openExternal: () => {
        const url = selectedItem?.links[0]?.url;
        if (url) {
          openExternalUrl(url);
        }
      },
      scrollDetail: (ratio) => {
        const el = shellRef.current?.querySelector<HTMLElement>('.thread-messages');
        if (el) el.scrollBy({top: el.clientHeight * ratio, behavior: 'smooth'});
      },
      backToList: () => {
        if (!isSplitView && (selectedUid !== null || sheetOpen)) {
          setSheetOpen(false);
          closeMobileRoom(1);
          return true;
        }
        return false;
      },
      refresh: () => {
        void loadLiveInbox(false, true);
      },
    };
    return () => {
      if (boardCommandsRef.current) boardCommandsRef.current = null;
    };
  }, [
    boardCommandsRef,
    closeMobileRoom,
    handleToggleLater,
    isActive,
    isSplitView,
    listFilter,
    loadLiveInbox,
    selectItemByKeyboard,
    selectTab,
    selectedItem,
    selectedUid,
    sheetOpen,
    tabOrder,
    visibleList,
  ]);

  const handleUndoLater = (uid: string) => {
    const target = items.find((entry) => entry.uid === uid);
    setSnackbar(null);
    if (!target) return;
    setItems((current) =>
      current.map((entry) => (entry.uid === uid ? {...entry, deferred: false} : entry)),
    );
    void persistLaterToServer(target, false).then((result) => {
      if (result !== 'failed') return;
      setSnackbar({text: t('snackBackFailed')});
      void loadLiveInboxRef.current(true, true);
    });
  };

  const handleAnswer = async (
    item: InboxItem,
    wireAnswerText: string,
    displayAnswer?: string,
    attachments?: readonly PendingAttachment[],
  ) => {
    const bot = resolveBotProfile(botProfiles, item.botId, {
      orcaBotId: item.orcaBotId ?? '',
      ...(item.hostId ? {hostId: item.hostId} : {}),
      ...(item.hostName ? {hostName: item.hostName} : {}),
    });
    const botName = bot.name;
    const nextInList = visibleList.filter((entry) => entry.uid !== item.uid)[0]?.uid ?? null;
    const attachmentPayload = (attachments ?? []).map((att) => ({
      name: att.name,
      mimeType: att.mimeType,
      contentBase64: att.contentBase64,
    }));
    setSubmitError(null);
    setSubmittingUid(item.uid);

    try {
      const response = await window.fetch(
        withLocaleParam(`./api/items/${encodeURIComponent(item.uid)}/answer`, locale),
        {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          hostId: item.hostId ?? bot?.hostId,
          orcaBotId: item.orcaBotId ?? bot?.orcaBotId ?? '',
          itemNumber: item.number,
          text: wireAnswerText,
          questionId: item.questionId || undefined,
          questionKey: questionKeyOf(item),
          requestId: buildAnswerRequestId(
            item.uid,
            item.questionId,
            wireAnswerText,
            attachments?.map((att) => att.id),
          ),
          ...(attachmentPayload.length > 0 ? {attachments: attachmentPayload} : {}),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {ok?: boolean; error?: string};
      if (!response.ok || !data.ok) {
        setSubmitError(data.error || t('answerSendFailed'));
        return false;
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : `${t('sendFailedPrefix')}${t('sendFailedNetwork')}`);
      return false;
    } finally {
      setSubmittingUid(null);
    }

    answersSentRef.current += 1;
    pendingSeenRef.current.delete(item.uid);
    void closeInboxNotificationForUid(item.uid);
    setSnackbar({text: t('snackSentTo', {bot: botName})});

    setItems((current) =>
      current.map((entry) =>
        entry.uid === item.uid
          ? {
              ...entry,
              status: 'answered',
              deferred: false,
              unread: false,
              answerText: displayAnswer ?? wireAnswerText,
              answeredAtLabel: t('justSent'),
            }
          : entry,
      ),
    );

    setSheetOpen(false);
    if (!isSplitView) {
      setSelectedUid(null);
    } else {
      setSelectedUid(nextInList);
    }
    return true;
  };

  const renderFilterList = (targetFilter: ListFilter, isPreview = false) => {
    const list = itemsForFilter(targetFilter);
    if (list.length === 0) {
      return (
        <div className="empty-state">
          <span className="empty-icon">
            <Icon icon="success" size="lg" />
          </span>
          <p className="empty-title">
            {targetFilter === ANSWERED_VIEW
              ? t('emptyAnsweredTitle')
              : targetFilter === LATER_VIEW
                ? t('emptyLaterTitle')
                : laterItems.length > 0
                  ? t('emptyPendingWithLater', {count: laterItems.length})
                  : t('emptyPending')}
          </p>
          <p className="empty-sub">
            {targetFilter === ALL_BOTS && laterItems.length > 0
              ? t('emptySubLaterHint')
              : t('emptySubClean')}
          </p>
          {!isPreview &&
            (targetFilter === ALL_BOTS && laterItems.length > 0 ? (
              <Button
                label={t('viewLaterCount', {count: laterItems.length})}
                variant="secondary"
                size="sm"
                onClick={() => selectTab(LATER_VIEW)}
              />
            ) : (
              <Button
                label={t('checkLatest')}
                variant="secondary"
                size="sm"
                isLoading={isRefreshing}
                onClick={() => void loadLiveInbox(false, true)}
              />
            ))}
        </div>
      );
    }

    return (
      <ul className="talk-list" role={isPreview ? undefined : 'list'}>
        <AnimatePresence initial={false}>
          {list.map((item) => {
            const bot = resolveBotProfile(botProfiles, item.botId, {
              orcaBotId: item.orcaBotId ?? '',
              ...(item.hostId ? {hostId: item.hostId} : {}),
              ...(item.hostName ? {hostName: item.hostName} : {}),
            });
            const isSelected = isSplitView && selectedItem?.uid === item.uid;
            return (
              <motion.li
                key={item.uid}
                initial={isPreview ? false : {opacity: 0}}
                animate={{opacity: 1}}
                exit={isPreview ? undefined : {opacity: 0, x: -24}}
                transition={{duration: 0.18, ease: [0.22, 1, 0.36, 1]}}
                className="talk-list-entry">
                <button
                  type="button"
                  data-item-uid={item.uid}
                  className={[
                    'talk-row',
                    item.unread ? 'talk-row-unread' : '',
                    isSelected ? 'talk-row-selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={isPreview ? undefined : () => openItem(item)}>
                  <BotAvatar bot={bot} size="row" />
                  <div className="talk-body">
                    <div className="talk-line-top">
                      <div className="talk-sender-wrap">
                        <span className="talk-bot-name">{bot.name}</span>
                        <span className="talk-project">{item.project}</span>
                      </div>
                      <time className="talk-time tabular">
                        {localizeAgeLabel(item.updatedLabel, locale)}
                      </time>
                    </div>

                    <p className="talk-question">{item.question}</p>

                    <div className="talk-line-bottom">
                      <span className="talk-subject">
                        <span className="tabular">#{item.number}</span> {item.title}
                      </span>
                      {item.unread ? (
                        <span
                          className="unread-dot"
                          aria-label={isPreview ? undefined : t('unreadLabel')}
                        />
                      ) : item.status === 'answered' ? (
                        <span className="answered-pill">{t('answeredBadge')}</span>
                      ) : item.deferred ? (
                        <span className="answered-pill">{t('filterLater')}</span>
                      ) : (
                        <span className="row-chevron">
                          <Icon icon="chevronRight" size="sm" />
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    );
  };

  const showFilterStrip =
    loadState === 'ready' &&
    !needsPairing &&
    (filterableBots.length > 0 || showLaterTab || showAnsweredTab || listFilter !== ALL_BOTS);

  const isMobileRoomOpen =
    loadState === 'ready' &&
    !isSplitView &&
    openStyle === 'room' &&
    selectedUid !== null &&
    selectedItem !== null;
  const showRestoringDetail =
    restoringItem && loadState === 'loading' && !isSplitView && !needsPairing;

  const snackbarStyle =
    snackbarPlacement && 'top' in snackbarPlacement
      ? {top: `${snackbarPlacement.top}px`, bottom: 'auto'}
      : snackbarPlacement
        ? {bottom: `${snackbarPlacement.bottom}px`}
        : undefined;
  const snackbarNode = snackbar ? (
    <motion.div
      ref={snackbarRef}
      key="undo-snackbar"
      role="status"
      initial={{opacity: 0, y: 16}}
      animate={{opacity: 1, y: 0}}
      exit={{opacity: 0, y: 16}}
      transition={{duration: 0.2, ease: [0.22, 1, 0.36, 1]}}
      className="undo-snackbar"
      style={snackbarStyle}>
      <span>{snackbar.text}</span>
      <div className="snackbar-actions">
        {snackbar.undoLaterUid && (
          <button
            type="button"
            className="undo-action-btn"
            onClick={() => handleUndoLater(snackbar.undoLaterUid!)}>
            {t('undo')}
          </button>
        )}
        <button
          type="button"
          className="undo-dismiss-btn"
          aria-label={t('closeNoticeAria')}
          onClick={() => setSnackbar(null)}>
          {t('close')}
        </button>
      </div>
    </motion.div>
  ) : null;

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={shellRef}
        className={isSplitView ? 'inbox-shell inbox-shell-split' : 'inbox-shell'}>
        <div
          className={
            isSplitView ? 'inbox-workspace inbox-workspace-split' : 'inbox-workspace'
          }>
          <AnimatePresence mode="popLayout" initial={false} custom={roomSlideDir}>
            {!isMobileRoomOpen && !showRestoringDetail && (
              <motion.section
                key="list-column"
                custom={roomSlideDir}
                variants={isSplitView ? undefined : MOBILE_LIST_VARIANTS}
                initial={isSplitView ? false : 'enter'}
                animate={isSplitView ? {opacity: 1, x: 0} : 'center'}
                exit={isSplitView ? undefined : 'exit'}
                transition={MOBILE_ROOM_TRANSITION}
                className="list-column"
                aria-label={t('inboxListAria')}>
                <header className="top-bar">
                  <div className="top-bar-title-group">
                    <h1 className="app-title">{t('inboxTitle')}</h1>
                    {loadState === 'ready' && !needsPairing && (
                      <span className="count-caption tabular">
                        {t('inboxCount', {
                          count: activePendingItems.length,
                          unread: unreadTotal,
                        })}
                      </span>
                    )}
                  </div>
                  <div className="top-bar-actions">
                    {loadState === 'ready' && isRefreshing && (
                      <span className="top-bar-updating" role="status" aria-live="polite">
                        {t('updatingStatus')}
                      </span>
                    )}
                    <IconButton
                      label={t('refresh')}
                      variant="ghost"
                      size="sm"
                      tooltip={t('refreshTooltip')}
                      isDisabled={isRefreshing}
                      icon={
                        <span className={isRefreshing ? 'icon-spin' : 'icon-wrap'}>
                          <AnimatedIcon icon={RefreshCWIcon} size={16} />
                        </span>
                      }
                      onClick={() => void loadLiveInbox(false, true)}
                    />
                    <IconButton
                      label={t('settings')}
                      variant="ghost"
                      size="sm"
                      tooltip={t('settingsTooltip')}
                      icon={<AnimatedIcon icon={SettingsIcon} size={16} />}
                      onClick={onOpenSettings}
                    />
                  </div>
                </header>

                {showFilterStrip && (
                  <div ref={filterBarRef} className="bot-filter-bar">
                    <TabList
                      role="tablist"
                      aria-label={t('filterByBotAria')}
                      size="sm"
                      value={listFilter}
                      onChange={(val) => selectTab(val as ListFilter)}>
                      <Tab
                        value={ALL_BOTS}
                        label={t('filterAll')}
                        panelId="inbox-tab-panel"
                        endContent={
                          <span className="tab-count tabular">{activePendingItems.length}</span>
                        }
                      />
                      {filterableBots.map((botId) => {
                        const bot = resolveBotProfile(botProfiles, botId);
                        const count = botCounts.get(botId) ?? 0;
                        return (
                          <Tab
                            key={botId}
                            value={botId}
                            label={bot.name}
                            panelId="inbox-tab-panel"
                            icon={<BotAvatar bot={bot} size="chip" />}
                            endContent={<span className="tab-count tabular">{count}</span>}
                          />
                        );
                      })}
                      {showLaterTab && (
                        <Tab
                          value={LATER_VIEW}
                          label={t('filterLater')}
                          panelId="inbox-tab-panel"
                          icon={<AnimatedIcon icon={ClockIcon} size={14} />}
                          endContent={
                            <span className="tab-count tabular">{laterItems.length}</span>
                          }
                        />
                      )}
                      {showAnsweredTab && (
                        <Tab
                          value={ANSWERED_VIEW}
                          label={t('filterAnswered')}
                          panelId="inbox-tab-panel"
                          endContent={
                            <span className="tab-count tabular">{answeredItems.length}</span>
                          }
                        />
                      )}
                    </TabList>
                  </div>
                )}

                {loadState === 'ready' && offlineHosts.length > 0 && (
                  <div className="offline-host-strip" role="status">
                    <span className="offline-host-text">
                      {t('offlineHosts', {hosts: offlineHosts.join(t('listSeparator'))})}
                    </span>
                    <button
                      type="button"
                      className="partial-retry-btn"
                      disabled={isRefreshing}
                      onClick={() => void loadLiveInbox(false, true)}>
                      {t('retryShort')}
                    </button>
                  </div>
                )}

                {loadState === 'ready' && failedBots.length > 0 && (
                  <div className="partial-error-strip" role="alert">
                    <span className="partial-error-text">
                      {t('failedBots', {bots: failedBots.join(t('listSeparator'))})}
                    </span>
                    <button
                      type="button"
                      className="partial-retry-btn"
                      disabled={isRefreshing}
                      onClick={() => void loadLiveInbox(false, true)}>
                      {t('reload')}
                    </button>
                  </div>
                )}

                {needsPairing ? (
                  <div
                    id="inbox-tab-panel"
                    role="tabpanel"
                    data-testid="inbox-swipe-surface"
                    className="list-swipe-surface">
                    <ConnectGuide
                      onRetry={() => void loadLiveInbox(false, true)}
                      busy={isRefreshing}
                    />
                  </div>
                ) : loadState === 'loading' ? (
                  <div
                    id="inbox-tab-panel"
                    role="tabpanel"
                    data-testid="inbox-swipe-surface"
                    className="list-swipe-surface">
                    <div className="skeleton-list" aria-label={t('loading')} role="status">
                      {[0, 1, 2].map((idx) => (
                        <div key={idx} className="skeleton-row">
                          <Skeleton width={40} height={40} radius="rounded" index={idx} />
                          <div className="skeleton-lines">
                            <Skeleton width="42%" height={14} radius={2} index={idx} />
                            <Skeleton width="90%" height={16} radius={2} index={idx} />
                            <Skeleton width="64%" height={12} radius={2} index={idx} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : loadState === 'error' ? (
                  <div
                    id="inbox-tab-panel"
                    role="tabpanel"
                    data-testid="inbox-swipe-surface"
                    className="list-swipe-surface">
                    <div className="live-fatal-state" role="alert">
                      <Icon icon="warning" size="lg" color="warning" />
                      <p className="empty-title">{t('loadFailedTitle')}</p>
                      <p className="empty-sub">{liveError}</p>
                      <Button
                        label={t('reload')}
                        variant="primary"
                        size="sm"
                        isLoading={isRefreshing}
                        onClick={() => void loadLiveInbox(false, true)}
                      />
                    </div>
                  </div>
                ) : (
                  <SwipeFilterPager
                    key={`inbox-list-${resetViewTick}`}
                    activeTab={listFilter}
                    tabOrder={tabOrder}
                    onSelectTab={selectTab}
                    panelId="inbox-tab-panel"
                    testId="inbox-swipe-surface"
                    lastSwipeAtRef={lastSwipeAtRef}
                    initialScrollTop={inboxListScrollsRef.current.get(listFilter) ?? 0}
                    onScrollTopChange={(top) => {
                      inboxListScrollsRef.current.set(listFilter, top);
                      if (listFilter === ALL_BOTS) inboxListScrollSaver.schedule(top);
                    }}
                    renderContent={(tab, isPreview) => renderFilterList(tab, isPreview)}
                  />
                )}
              </motion.section>
            )}

            {isMobileRoomOpen && (
              <motion.section
                key="mobile-detail-column"
                custom={roomSlideDir}
                variants={MOBILE_ROOM_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={MOBILE_ROOM_TRANSITION}
                className="detail-column"
                aria-label={t('threadColumnAria')}>
                {selectedItem && (
                  <SwipeBackSurface testId="inbox-room-swipe-surface" onBack={closeMobileRoom}>
                    <div className="detail-pane-host">
                      <ThreadPane
                        key={questionKeyOf(selectedItem)}
                        item={selectedItem}
                        botProfiles={botProfiles}
                        isSubmitting={submittingUid === selectedItem.uid}
                        submitError={submitError}
                        remainingUnreadCount={unreadTotal}
                        showBackButton
                        onBack={() => closeMobileRoom(1)}
                        onMarkUnread={handleMarkUnread}
                        onToggleLater={handleToggleLater}
                        onAnswer={(it, wire, disp, atts) => handleAnswer(it, wire, disp, atts)}
                      />
                    </div>
                  </SwipeBackSurface>
                )}
              </motion.section>
            )}
          </AnimatePresence>

          {showRestoringDetail && (
            <section className="detail-column" aria-label={t('threadColumnAria')}>
              <div className="detail-pane-host">
                <div className="thread-pane" aria-hidden="true">
                  <header className="thread-header">
                    <Skeleton width="58%" height={16} radius={4} />
                  </header>
                  <div className="thread-messages">
                    <Skeleton width="92%" height={72} radius="rounded" />
                    <Skeleton width="86%" height={108} radius="rounded" />
                    <Skeleton width="78%" height={44} radius={3} />
                  </div>
                </div>
              </div>
            </section>
          )}

          {isSplitView && (
            <section className="detail-column" aria-label={t('threadColumnAria')}>
              {loadState === 'loading' ? (
                <div className="detail-placeholder">
                  <Skeleton width="68%" height={20} radius={4} />
                </div>
              ) : selectedItem ? (
                <motion.div
                  key={questionKeyOf(selectedItem)}
                  className="detail-pane-host"
                  initial={{opacity: 0, y: 6}}
                  animate={{opacity: 1, y: 0}}
                  transition={{duration: 0.22, ease: [0.22, 1, 0.36, 1]}}>
                  <ThreadPane
                    item={selectedItem}
                    botProfiles={botProfiles}
                    isSubmitting={submittingUid === selectedItem.uid}
                    submitError={submitError}
                    remainingUnreadCount={unreadTotal}
                    showBackButton={false}
                    onBack={() => {
                      setSubmitError(null);
                      setSelectedUid(null);
                    }}
                    onMarkUnread={handleMarkUnread}
                    onToggleLater={handleToggleLater}
                    onAnswer={(it, wire, disp, atts) => handleAnswer(it, wire, disp, atts)}
                  />
                </motion.div>
              ) : (
                <div className="detail-placeholder">
                  <p>{t('splitPlaceholder')}</p>
                </div>
              )}
            </section>
          )}
        </div>

        <BottomSheet
          height="hug"
          isOpen={
            loadState === 'ready' &&
            !isSplitView &&
            openStyle === 'sheet' &&
            sheetOpen &&
            selectedItem !== null
          }
          onOpenChange={(open) => {
            setSheetOpen(open);
            if (!open) {
              setSubmitError(null);
              setSelectedUid(null);
            }
          }}
          label={selectedItem ? selectedItem.botId : t('replyDockAria')}>
          {!isSplitView && openStyle === 'sheet' && selectedItem && (
            <>
              <ThreadPane
                key={`sheet-${questionKeyOf(selectedItem)}`}
                item={selectedItem}
                botProfiles={botProfiles}
                isSubmitting={submittingUid === selectedItem.uid}
                submitError={submitError}
                remainingUnreadCount={unreadTotal}
                showBackButton={false}
                onBack={() => {
                  setSubmitError(null);
                  setSheetOpen(false);
                  setSelectedUid(null);
                }}
                onMarkUnread={handleMarkUnread}
                onToggleLater={handleToggleLater}
                onAnswer={(it, wire, disp, atts) => handleAnswer(it, wire, disp, atts)}
                compact
              />
              <AnimatePresence>{sheetSnackbarVisible && snackbarNode}</AnimatePresence>
            </>
          )}
        </BottomSheet>

        {!sheetSnackbarVisible && <AnimatePresence>{snackbarNode}</AnimatePresence>}
      </div>
    </MotionConfig>
  );
}
