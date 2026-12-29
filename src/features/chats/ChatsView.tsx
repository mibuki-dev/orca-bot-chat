import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {Button} from '@astryxdesign/core/Button';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {useMediaQuery} from '@astryxdesign/core/hooks';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Layout, LayoutContent} from '@astryxdesign/core/Layout';
import {Skeleton} from '@astryxdesign/core/Skeleton';
import {Tab, TabList} from '@astryxdesign/core/TabList';
import {ChevronRight, Clock, FileText, LoaderCircle, Mic, Square} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {AnimatedIcon} from '../../components/icons/AnimatedIcon';
import {ArrowLeftIcon} from '../../components/icons/animated/arrow-left';
import {PlusIcon} from '../../components/icons/animated/plus';
import {RefreshCWIcon} from '../../components/icons/animated/refresh-cw';
import {SendIcon} from '../../components/icons/animated/send';
import {SettingsIcon} from '../../components/icons/animated/settings';
import {useHistoryOverlay} from '../../components/patterns/historyOverlay';
import {LiveActivityIndicator} from '../../components/patterns/LiveActivityIndicator';
import {
  MOBILE_LIST_VARIANTS,
  MOBILE_ROOM_TRANSITION,
  MOBILE_ROOM_VARIANTS,
} from '../../components/patterns/mobileRoomMotion';
import {SwipeFilterPager} from '../../components/patterns/SwipeFilterPager';
import {ChatRoomSwipeSurface} from './ChatRoomSwipeSurface';
import {localizeAgeLabel, useI18n, withLocaleParam} from '../../i18n';
import {fetchOkWithRetry} from '../shared/fetchOkWithRetry';
import {useDraftPresence} from '../shared/draftPresence';
import {useScrollSaver} from '../shared/useScrollMemory';
import {storageKey} from '../shared/storage';
import {
  conversationMarker,
  readChatsListScroll,
  readChatsOpen,
  writeChatsListScroll,
} from '../shared/viewState';
import {
  AttachmentPickerButton,
  PendingAttachmentsStrip,
  attachmentPayloadsFromEntry,
  useAttachmentStaging,
} from './attachments';
import {ConnectGuide} from '../connect/ConnectGuide';
import {BotAvatar} from '../inbox/BotAvatar';
import {botOrderRank, type ChatSortOrder} from '../inbox/botOrder';
import {createBotProfile, resolveBotProfile} from '../inbox/bots';
import {RetryableImage} from '../shared/RetryableImage';
import type {BotProfile, SubchatLimit} from '../inbox/types';
import type {ScheduleTaskConversation} from '../schedule/ScheduleView';
import type {BoardCommands} from '../keyboard/boardCommands';
import {useVoiceInput} from '../voice/useVoiceInput';
import {renderInlineMarkdown, renderOrcaMarkdown} from './OrcaMarkdown';
import {RichComposerInput} from './RichComposerInput';
import {
  readLastOpenThread,
  readRememberedSelectedThread,
  rememberSelectedThread,
  useChatThread,
  type ChatThreadTarget,
  type PendingMessagePayload,
  type PendingThreadEntry,
} from './useChatThread';

function createClientOperationId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${String(Date.now()).padStart(13, '0')}-${hex}`;
}

export type BotThreadSummary = {
  sessionId: string;
  title: string;
  isHome: boolean;
  live: 'idle' | 'replying' | 'running';
  unread: boolean;
  preview: string;
  updatedAtMs: number;
  updatedLabel: string;
};

export type BotChatGroup = {
  groupKey: string;
  botId: string;
  orcaBotId: string;
  hostId: string;
  hostName: string;
  bot: BotProfile;
  homeChat: BotThreadSummary | null;
  subChats: BotThreadSummary[];
  unreadCount: number;
  latestAtMs: number;
};

type ChatVisualRef = {
  file: string;
  title: string;
};

type ChatImageRef = {
  url: string;
  alt: string;
};

type ChatFileRef = {
  name: string;
  url?: string;
};

type ChatActivityStep = {
  kind: 'thought' | 'tool' | 'diff';
  label: string;
  detail: string;
};

type ChatEntry =
  | {
      id: string;
      kind: 'message';
      role: 'user' | 'assistant';
      queued?: boolean;
      queuedMessageId?: string;
      queuedState?: string;
      returnedReason?: string;
      text: string;
      visuals: ChatVisualRef[];
      images?: ChatImageRef[];
      files?: ChatFileRef[];
    }
  | {
      id: string;
      kind: 'activity';
      count: number;
      tools: string[];
      steps?: ChatActivityStep[];
    }
  | {
      id: string;
      kind: 'mail';
      summary: string;
    };

type SelectedThread = {
  sessionId: string;
  title: string;
  isHome: boolean;
  hostId: string;
  orcaBotId: string;
  bot: BotProfile;
  needsSeen?: boolean;
  preview?: string;
};

const previewChatEntry = (preview: string): ChatEntry => ({
  id: '__preview__',
  kind: 'message',
  role: 'assistant',
  text: preview,
  visuals: [],
});

type ChatsViewProps = {
  colorMode: 'light' | 'dark';
  isActive: boolean;
  subchatLimit?: SubchatLimit;
  listResetTick?: number;
  boardCommandsRef?: MutableRefObject<BoardCommands | null>;
  chatSort: ChatSortOrder;
  botOrder: readonly string[];
  onBotProfilesChange?: (profiles: Record<string, BotProfile>) => void;
  onOpenSettings: () => void;
  onReturnToSchedule?: () => void;
  openConversationTarget?: ScheduleTaskConversation | null;
};

type ClosingSubchatTarget = {
  group: BotChatGroup;
  sub: BotThreadSummary;
};

const ALL_BOTS = 'all' as const;
const INITIAL_SUB_LIMIT = 3;
const CHATS_CACHE_KEY = storageKey('chats-cache:v1');
const BOT_USE_COUNTS_KEY = storageKey('bot-use-counts:v1');
const LONG_PRESS_MS = 480;

function readBotUseCounts(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(BOT_USE_COUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

type ChatsCacheSnapshot = {
  groups: BotChatGroup[];
  offlineHosts: string[];
};

let memoryChatsSnapshot: {
  token: string;
  groups: BotChatGroup[];
  offlineHosts: string[];
} | null = null;

function readChatsCache(): ChatsCacheSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CHATS_CACHE_KEY);
    if (!raw) {
      memoryChatsSnapshot = null;
      return null;
    }
    const parsed = JSON.parse(raw) as {token?: string; localGroups?: BotChatGroup[]};
    if (!parsed || typeof parsed.token !== 'string' || !Array.isArray(parsed.localGroups)) {
      memoryChatsSnapshot = null;
      return null;
    }
    if (memoryChatsSnapshot && memoryChatsSnapshot.token === parsed.token) {
      return {
        groups: memoryChatsSnapshot.groups,
        offlineHosts: memoryChatsSnapshot.offlineHosts,
      };
    }
    return {
      groups: parsed.localGroups,
      offlineHosts: [],
    };
  } catch {
    memoryChatsSnapshot = null;
    return null;
  }
}

function writeChatsCache(groups: BotChatGroup[], offlineHosts: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const token =
      memoryChatsSnapshot?.token ||
      `tok-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    memoryChatsSnapshot = {token, groups, offlineHosts};
    const localGroups = groups.filter((g) => g.hostId === 'local');
    window.localStorage.setItem(
      CHATS_CACHE_KEY,
      JSON.stringify({token, localGroups}),
    );
  } catch {}
}

const VISUAL_HEIGHT_CACHE_KEY = storageKey('visual-heights:v1');
const VISUAL_DEFAULT_HEIGHT = 156;
const VISUAL_MIN_HEIGHT = 64;
const VISUAL_LOAD_TIMEOUT_MS = 800;
const ephemeralVisualHeights = new Map<string, number>();

function visualHeightCacheKey(hostId: string, sessionId: string, file: string): string {
  return `${hostId}\n${sessionId}\n${file}`;
}

function readRememberedVisualHeight(hostId: string, sessionId: string, file: string): number | null {
  const key = visualHeightCacheKey(hostId, sessionId, file);
  let stored: unknown;
  if (hostId === 'local') {
    try {
      const raw = window.localStorage.getItem(VISUAL_HEIGHT_CACHE_KEY);
      if (raw) stored = (JSON.parse(raw) as Record<string, unknown> | null)?.[key];
    } catch {}
  } else {
    stored = ephemeralVisualHeights.get(key);
  }
  if (typeof stored !== 'number' || !Number.isFinite(stored) || stored <= 0) return null;
  return Math.max(VISUAL_MIN_HEIGHT, Math.ceil(stored));
}

function rememberVisualHeight(hostId: string, sessionId: string, file: string, height: number): void {
  const key = visualHeightCacheKey(hostId, sessionId, file);
  const value = Math.max(VISUAL_MIN_HEIGHT, Math.ceil(height));
  if (hostId !== 'local') {
    ephemeralVisualHeights.set(key, value);
    return;
  }
  try {
    const raw = window.localStorage.getItem(VISUAL_HEIGHT_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown> | null) : null;
    const next: Record<string, number> = {};
    if (parsed && typeof parsed === 'object') {
      for (const [storedKey, storedValue] of Object.entries(parsed)) {
        if (storedKey !== key && typeof storedValue === 'number' && Number.isFinite(storedValue) && storedValue > 0) {
          next[storedKey] = storedValue;
        }
      }
    }
    next[key] = value;
    window.localStorage.setItem(VISUAL_HEIGHT_CACHE_KEY, JSON.stringify(next));
  } catch {}
}

function InlineVisualCard({
  sessionId,
  hostId,
  visual,
  colorMode,
  failedText,
  onHeightChange,
}: {
  sessionId: string;
  hostId: string;
  visual: ChatVisualRef;
  colorMode: 'light' | 'dark';
  failedText: string;
  onHeightChange?: () => void;
}) {
  const {t} = useI18n();
  const [failed, setFailed] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [frameHeight, setFrameHeight] = useState<number>(
    () => readRememberedVisualHeight(hostId, sessionId, visual.file) ?? VISUAL_DEFAULT_HEIGHT,
  );
  const frameHeightRef = useRef(frameHeight);
  const frameReadyRef = useRef(false);
  const loadTimerRef = useRef<number | null>(null);
  const viewportHeight = useMemo(
    () => (typeof window !== 'undefined' ? Math.max(0, Math.round(window.innerHeight || 0)) : 0),
    [],
  );
  const baseFrameId = useMemo(
    () => `vis-${sessionId}-${visual.file}-${Math.random().toString(36).slice(2, 8)}`,
    [sessionId, visual.file],
  );
  const frameId = reloadCount > 0 ? `${baseFrameId}-${reloadCount}` : baseFrameId;

  useEffect(() => {
    frameReadyRef.current = false;
    return () => {
      if (loadTimerRef.current !== null) {
        window.clearTimeout(loadTimerRef.current);
        loadTimerRef.current = null;
      }
    };
  }, [frameId]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as {__orcaVisualId?: string; height?: number} | null;
      if (data?.__orcaVisualId !== frameId) return;
      frameReadyRef.current = true;
      if (loadTimerRef.current !== null) {
        window.clearTimeout(loadTimerRef.current);
        loadTimerRef.current = null;
      }
      if (
        typeof data.height !== 'number' ||
        !Number.isFinite(data.height) ||
        data.height <= 0
      ) {
        return;
      }
      const next = Math.max(VISUAL_MIN_HEIGHT, Math.ceil(data.height));
      if (Math.abs(frameHeightRef.current - next) <= 1) return;
      frameHeightRef.current = next;
      rememberVisualHeight(hostId, sessionId, visual.file, next);
      setFrameHeight(next);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [frameId, hostId, sessionId, visual.file]);

  useLayoutEffect(() => {
    onHeightChange?.();
  }, [frameHeight, onHeightChange]);

  const frameSrc = `./api/chats/${encodeURIComponent(sessionId)}/visual/frame?host=${encodeURIComponent(hostId)}&file=${encodeURIComponent(visual.file)}&mode=${encodeURIComponent(colorMode)}&id=${encodeURIComponent(frameId)}${
    viewportHeight > 0 ? `&vp=${viewportHeight}` : ''
  }`;

  const handleFrameLoad = () => {
    if (loadTimerRef.current !== null) window.clearTimeout(loadTimerRef.current);
    loadTimerRef.current = window.setTimeout(() => {
      loadTimerRef.current = null;
      if (!frameReadyRef.current) setFailed(true);
    }, VISUAL_LOAD_TIMEOUT_MS);
  };

  const retryFrame = () => {
    frameReadyRef.current = false;
    setFailed(false);
    setReloadCount((count) => count + 1);
  };

  return (
    <div className="chat-visual-card">
      <div className="chat-visual-header">
        <span className="chat-visual-title">{visual.title}</span>
      </div>
      {failed ? (
        <div className="chat-visual-placeholder">
          <span>{failedText}</span>
          <button type="button" className="partial-retry-btn" onClick={retryFrame}>
            {t('retryShort')}
          </button>
        </div>
      ) : (
        <iframe
          key={frameId}
          title={visual.title}
          sandbox="allow-scripts"
          src={frameSrc}
          onLoad={handleFrameLoad}
          onError={() => setFailed(true)}
          style={{height: `${frameHeight}px`}}
          className="chat-visual-frame"
        />
      )}
    </div>
  );
}

function openThreadsOf(group: BotChatGroup | undefined): BotThreadSummary[] {
  if (!group) return [];
  return [...(group.homeChat ? [group.homeChat] : []), ...group.subChats];
}

export function ChatsView({
  colorMode,
  isActive,
  subchatLimit = '3',
  listResetTick = 0,
  boardCommandsRef,
  chatSort,
  botOrder,
  onBotProfilesChange,
  onOpenSettings,
  onReturnToSchedule,
  openConversationTarget,
}: ChatsViewProps) {
  const numericSubLimit =
    subchatLimit === 'all' ? Number.POSITIVE_INFINITY : Number(subchatLimit) || INITIAL_SUB_LIMIT;
  const {locale, t} = useI18n();
  const isSplitView = useMediaQuery('(min-width: 768px) and (min-height: 480px)');
  const shellRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLDivElement | null>(null);
  const [initialCache] = useState<ChatsCacheSnapshot | null>(readChatsCache);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(() =>
    initialCache && initialCache.groups.length > 0 ? 'ready' : 'loading',
  );
  const [errorText, setErrorText] = useState<string | null>(null);
  const [needsPairing, setNeedsPairing] = useState(false);
  const [groups, setGroups] = useState<BotChatGroup[]>(() => initialCache?.groups ?? []);
  const [offlineHosts, setOfflineHosts] = useState<string[]>(
    () => initialCache?.offlineHosts ?? [],
  );
  const [botFilter, setBotFilter] = useState<string>(ALL_BOTS);
  const [botUseCounts, setBotUseCounts] = useState<Record<string, number>>(readBotUseCounts);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [isRefreshing, setIsRefreshing] = useState<boolean>(() =>
    Boolean(initialCache && initialCache.groups.length > 0),
  );
  const [creatingGroupKey, setCreatingGroupKey] = useState<string | null>(null);
  const [closingTarget, setClosingTarget] = useState<ClosingSubchatTarget | null>(null);
  const [closingBusy, setClosingBusy] = useState(false);
  const [closingError, setClosingError] = useState<string | null>(null);
  const longPressRef = useRef<{
    timer: number;
    startX: number;
    startY: number;
    fired: boolean;
  } | null>(null);

  const [selected, setSelected] = useState<SelectedThread | null>(() =>
    readChatsOpen() ? readRememberedSelectedThread<SelectedThread>() : null,
  );
  useEffect(() => {
    rememberSelectedThread(selected);
  }, [selected]);
  const activeSessionRef = useRef<SelectedThread | null>(null);
  activeSessionRef.current = selected;
  const [initialOpenConversation] = useState(() => readChatsOpen());
  const [adoptRestoredConversation, setAdoptRestoredConversation] = useState(
    initialOpenConversation !== null,
  );
  const [restoringConversation, setRestoringConversation] = useState(
    initialOpenConversation !== null,
  );
  const [chatsFetchDone, setChatsFetchDone] = useState(false);
  const [initialChatsListScroll] = useState(() => readChatsListScroll() ?? 0);
  const chatsListScrollsRef = useRef<Map<string, number>>(
    new Map([[ALL_BOTS, initialChatsListScroll]]),
  );
  const chatsListScrollSaver = useScrollSaver(writeChatsListScroll);
  const [roomSlideDir, setRoomSlideDir] = useState<1 | -1>(1);
  const [expandedActivities, setExpandedActivities] = useState<Record<string, boolean>>({});

  const [draftText, setDraftText] = useState('');
  const [queuedSendingId, setQueuedSendingId] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const {pendingAttachments, setPendingAttachments, stageFiles, stagingAttachments} =
    useAttachmentStaging({
      setError: setSendError,
    });
  const sendQueueRef = useRef<
    Array<{
      target: ChatThreadTarget;
      localId: string;
      clientOperationId: string;
      text: string;
      attachments: PendingMessagePayload[];
      botId?: string;
      expectedRuntimeFence?: string | null;
    }>
  >([]);
  const sendPumpRef = useRef(false);
  const pendingActionsRef = useRef<Set<string>>(new Set());
  const refreshTimersRef = useRef<number[]>([]);
  useEffect(
    () => () => {
      for (const timer of refreshTimersRef.current) window.clearTimeout(timer);
      refreshTimersRef.current = [];
    },
    [],
  );
  useDraftPresence(draftText.trim().length > 0 || pendingAttachments.length > 0);
  const chatStreamRef = useRef<HTMLDivElement | null>(null);
  const filterBarRef = useRef<HTMLDivElement | null>(null);
  const roomTabsBarRef = useRef<HTMLDivElement | null>(null);
  const lastSwipeAtRef = useRef<number>(0);
  const hasLoadedOnceRef = useRef(false);
  const offlineHostsRef = useRef<string[]>(offlineHosts);
  offlineHostsRef.current = offlineHosts;

  const {voiceState, toggleVoice} = useVoiceInput({
    lang: locale === 'en' ? 'en-US' : 'ja-JP',
    unsupportedMessage: t('voiceUnsupported'),
    onTranscribed: (spoken) => {
      setSendError(null);
      setDraftText((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
      composerInputRef.current?.focus();
    },
    onError: (msg) => setSendError(msg),
  });

  const clearLongPress = useCallback(() => {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
  }, []);

  useEffect(() => () => clearLongPress(), [clearLongPress]);

  const startSubchatLongPress = (
    e: ReactPointerEvent<HTMLElement>,
    group: BotChatGroup,
    sub: BotThreadSummary,
  ) => {
    if (e.button !== 0) return;
    clearLongPress();
    const state = {
      timer: 0,
      startX: e.clientX,
      startY: e.clientY,
      fired: false,
    };
    state.timer = window.setTimeout(() => {
      state.fired = true;
      navigator.vibrate?.(18);
      setClosingError(null);
      setClosingTarget({group, sub});
    }, LONG_PRESS_MS);
    longPressRef.current = state;
  };

  const moveSubchatLongPress = (e: ReactPointerEvent<HTMLElement>) => {
    const cur = longPressRef.current;
    if (!cur || cur.fired) return;
    if (Math.abs(e.clientX - cur.startX) > 10 || Math.abs(e.clientY - cur.startY) > 10) {
      clearLongPress();
    }
  };

  const endSubchatLongPress = () => {
    const cur = longPressRef.current;
    if (cur && !cur.fired) {
      clearLongPress();
    }
  };

  const consumeLongPressFired = (): boolean => {
    const cur = longPressRef.current;
    if (!cur) return false;
    const fired = cur.fired;
    clearLongPress();
    return fired;
  };

  const handleConfirmCloseSubchat = async () => {
    if (!closingTarget || closingBusy) return;
    const {group, sub} = closingTarget;
    setClosingBusy(true);
    setClosingError(null);
    try {
      const resp = await window.fetch(
        withLocaleParam(`./api/chats/${encodeURIComponent(sub.sessionId)}/close`, locale),
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            hostId: group.hostId,
            orcaBotId: group.orcaBotId,
          }),
        },
      );
      const data = (await resp.json().catch(() => ({}))) as {ok?: boolean; error?: string};
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || t('loadFailedTitle'));
      }
      setGroups((prev) => {
        const next = prev.map((g) =>
          g.groupKey !== group.groupKey
            ? g
            : {
                ...g,
                subChats: g.subChats.filter((c) => c.sessionId !== sub.sessionId),
              },
        );
        writeChatsCache(next, offlineHosts);
        return next;
      });
      if (selected?.sessionId === sub.sessionId) {
        closeThread();
        setAdoptRestoredConversation(false);
        if (isSplitView && group.homeChat) {
          setSelected({
            sessionId: group.homeChat.sessionId,
            title: group.bot.name,
            isHome: true,
            hostId: group.hostId,
            orcaBotId: group.orcaBotId,
            bot: group.bot,
            needsSeen: Boolean(group.homeChat.unread),
            preview: group.homeChat.preview,
          });
        } else {
          setSelected(null);
        }
      }
      setClosingTarget(null);
    } catch (err) {
      setClosingError(err instanceof Error ? err.message : t('loadFailedTitle'));
    } finally {
      setClosingBusy(false);
    }
  };

  const loadChats = useCallback(
    async (fresh = false, background = false) => {
      setIsRefreshing(true);
      try {
        const resp = await window.fetch(
          withLocaleParam(fresh ? './api/chats?fresh=1' : './api/chats', locale),
        );
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          groups?: BotChatGroup[];
          offlineHosts?: string[];
          needsPairing?: boolean;
        };
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || `${t('chatsLoadFailed')} (HTTP ${resp.status})`);
        }
        if (data.needsPairing) {
          setNeedsPairing(true);
          setGroups([]);
          setOfflineHosts([]);
          writeChatsCache([], []);
          setErrorText(null);
          setLoadState('ready');
          setChatsFetchDone(true);
          return;
        }
        setNeedsPairing(false);
        const nextGroups = Array.isArray(data.groups) ? data.groups : [];
        const nextOffline = Array.isArray(data.offlineHosts) ? data.offlineHosts : [];
        setGroups(nextGroups);
        setOfflineHosts(nextOffline);
        writeChatsCache(nextGroups, nextOffline);
        setErrorText(null);
        setLoadState('ready');
        setChatsFetchDone(true);
      } catch (err) {
        setChatsFetchDone(true);
        if (!background) {
          setErrorText(err instanceof Error ? err.message : t('chatsLoadFailed'));
          setLoadState((prev) => (prev === 'ready' ? 'ready' : 'error'));
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [locale, t],
  );

  useEffect(() => {
    if (!isActive) return;
    if (!hasLoadedOnceRef.current) {
      hasLoadedOnceRef.current = true;
      void loadChats(false, false);
    } else {
      void loadChats(false, true);
    }
  }, [isActive, loadChats]);

  useEffect(() => {
    if (!onBotProfilesChange || groups.length === 0) return;
    const profiles: Record<string, BotProfile> = {};
    for (const group of groups) {
      profiles[group.botId] = {...profiles[group.botId], ...group.bot};
    }
    onBotProfilesChange(profiles);
  }, [groups, onBotProfilesChange]);

  const bumpBotUse = useCallback((botId: string, weight = 1) => {
    if (!botId) return;
    setBotUseCounts((prev) => {
      const next = {...prev, [botId]: (prev[botId] ?? 0) + weight};
      try {
        window.localStorage.setItem(BOT_USE_COUNTS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const sortedGroups = useMemo<BotChatGroup[]>(() => {
    const copy = [...groups];
    const compareByBotOrder = (a: BotChatGroup, b: BotChatGroup) => {
      const rankDiff = botOrderRank(a.botId, botOrder) - botOrderRank(b.botId, botOrder);
      if (rankDiff !== 0) return rankDiff;
      return a.bot.name.localeCompare(b.bot.name);
    };
    if (chatSort === 'fixed') {
      copy.sort(compareByBotOrder);
      return copy;
    }
    if (chatSort === 'frequent') {
      copy.sort((a, b) => {
        const scoreA = (botUseCounts[a.botId] ?? 0) * 10 + a.subChats.length;
        const scoreB = (botUseCounts[b.botId] ?? 0) * 10 + b.subChats.length;
        if (scoreB !== scoreA) return scoreB - scoreA;
        if (b.latestAtMs !== a.latestAtMs) return b.latestAtMs - a.latestAtMs;
        return compareByBotOrder(a, b);
      });
      return copy;
    }
    copy.sort((a, b) => {
      const unreadDiff = Number(b.unreadCount > 0) - Number(a.unreadCount > 0);
      if (unreadDiff !== 0) return unreadDiff;
      if (b.latestAtMs !== a.latestAtMs) return b.latestAtMs - a.latestAtMs;
      return compareByBotOrder(a, b);
    });
    return copy;
  }, [botOrder, botUseCounts, chatSort, groups]);

  const tabOrder = useMemo<string[]>(
    () => [ALL_BOTS, ...sortedGroups.map((g) => g.groupKey)],
    [sortedGroups],
  );

  useEffect(() => {
    if (botFilter !== ALL_BOTS && groups.length > 0 && !tabOrder.includes(botFilter)) {
      setBotFilter(ALL_BOTS);
    }
  }, [botFilter, groups.length, tabOrder]);

  useEffect(() => {
    const bar = filterBarRef.current;
    if (!bar) return;
    const activeTab = bar.querySelector<HTMLElement>('[aria-selected="true"]');
    activeTab?.scrollIntoView?.({behavior: 'smooth', block: 'nearest', inline: 'nearest'});
  }, [botFilter]);

  useEffect(() => {
    const bar = roomTabsBarRef.current;
    if (!bar) return;
    const activeTab = bar.querySelector<HTMLElement>('[aria-selected="true"]');
    activeTab?.scrollIntoView?.({behavior: 'smooth', block: 'nearest', inline: 'nearest'});
  }, [selected?.sessionId]);

  const markThreadSeen = useCallback(
    (hostId: string, orcaBotId: string, sessionId: string, shouldNotifyServer: boolean) => {
      setGroups((prev) => {
        let changed = false;
        const next = prev.map((g) => {
          const touchesHome = g.homeChat?.sessionId === sessionId && g.homeChat.unread;
          const touchesSub = g.subChats.some((c) => c.sessionId === sessionId && c.unread);
          if (!touchesHome && !touchesSub) return g;
          changed = true;
          const nextHome =
            g.homeChat?.sessionId === sessionId ? {...g.homeChat, unread: false} : g.homeChat;
          const nextSubs = g.subChats.map((c) =>
            c.sessionId === sessionId ? {...c, unread: false} : c,
          );
          const nextUnreadCount =
            (nextHome?.unread ? 1 : 0) + nextSubs.filter((c) => c.unread).length;
          return {
            ...g,
            homeChat: nextHome,
            subChats: nextSubs,
            unreadCount: nextUnreadCount,
          };
        });
        if (!changed) return prev;
        writeChatsCache(next, offlineHostsRef.current);
        return next;
      });
      const active = activeSessionRef.current;
      if (active && active.sessionId === sessionId && active.needsSeen) {
        rememberSelectedThread({...active, needsSeen: false});
      }
      if (shouldNotifyServer) {
        void fetchOkWithRetry(
          withLocaleParam(`./api/chats/${encodeURIComponent(sessionId)}/seen`, locale),
          {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({hostId, orcaBotId}),
          },
        ).catch(() => {
          void loadChats(true, true);
        });
      }
    },
    [loadChats, locale],
  );

  const {
    threadState,
    threadEntries,
    threadPending,
    threadServerQueued,
    threadEntryKeys,
    setThreadEntries,
    appendPendingMessage,
    updatePendingMessage,
    dismissPendingMessage,
    dismissQueuedMessage,
    readPendingMessage,
    refreshThreadForTarget,
    threadFence,
    threadWorking,
    setThreadWorking,
    threadQueuedSendSupported,
    threadError,
    unreadBoundary,
    setUnreadBoundary,
    refreshThread,
    resetThreadView: resetThreadData,
    closeThread,
    followBottom,
    preserveAfterLayout,
    skeletonVisible,
    setPrefetchThreads,
    prefetchThreadNow,
  } = useChatThread<ChatEntry>({
    isActive,
    selected,
    streamRef: chatStreamRef,
    loadFailedTitle: t('loadFailedTitle'),
    onMarkSeen: markThreadSeen,
    makePreviewEntry: previewChatEntry,
  });

  const resetThreadView = useCallback(() => {
    setExpandedActivities({});
    setQueuedSendingId(null);
    resetThreadData();
  }, [resetThreadData]);

  useEffect(() => {
    if (selected || !chatsFetchDone) return;
    const lastOpen = readLastOpenThread();
    if (lastOpen) {
      let match: {group: BotChatGroup; summary: BotThreadSummary} | null = null;
      for (const group of groups) {
        const summaries = [group.homeChat, ...group.subChats].filter(
          (summary): summary is BotThreadSummary => Boolean(summary),
        );
        const summary = summaries.find(
          (entry) => conversationMarker(group.hostId, entry.sessionId) === lastOpen,
        );
        if (summary) {
          match = {group, summary};
          break;
        }
      }
      if (match) {
        const {group, summary} = match;
        setRoomSlideDir(1);
        setSelected({
          sessionId: summary.sessionId,
          title: summary.isHome ? group.bot.name : summary.title,
          isHome: summary.isHome,
          hostId: group.hostId,
          orcaBotId: group.orcaBotId,
          bot: group.bot,
          needsSeen: Boolean(summary.unread),
          preview: summary.preview,
        });
        setRestoringConversation(false);
        return;
      }
      const target = openConversationTarget;
      if (
        target &&
        lastOpen === conversationMarker(target.hostId ?? 'local', target.sessionId)
      ) {
        const hostId = target.hostId ?? 'local';
        const group = groups.find(
          (entry) =>
            entry.hostId === hostId &&
            ((target.orcaBotId && entry.orcaBotId === target.orcaBotId) ||
              entry.bot.name === target.bot),
        );
        const bot =
          group?.bot ??
          createBotProfile(target.bot, {
            orcaBotId: target.orcaBotId ?? '',
            hostId,
            hostName: target.hostName,
          });
        setRoomSlideDir(1);
        setSelected({
          sessionId: target.sessionId,
          title: target.title || group?.bot.name || target.bot,
          isHome: false,
          hostId,
          orcaBotId: target.orcaBotId ?? group?.orcaBotId ?? '',
          bot,
          needsSeen: false,
        });
        setRestoringConversation(false);
        return;
      }
    }
    if (groups.length === 0) {
      setAdoptRestoredConversation(false);
      setRestoringConversation(false);
      return;
    }
    setAdoptRestoredConversation(false);
    setRestoringConversation(false);
    if (!isSplitView || sortedGroups.length === 0) return;
    const firstGroup = sortedGroups.find((g) => g.homeChat) ?? sortedGroups[0];
    if (firstGroup?.homeChat) {
      resetThreadView();
      setSelected({
        sessionId: firstGroup.homeChat.sessionId,
        title: firstGroup.bot.name,
        isHome: true,
        hostId: firstGroup.hostId,
        orcaBotId: firstGroup.orcaBotId,
        bot: firstGroup.bot,
        needsSeen: Boolean(firstGroup.homeChat.unread),
        preview: firstGroup.homeChat.preview,
      });
    }
  }, [
    chatsFetchDone,
    groups,
    isSplitView,
    openConversationTarget,
    resetThreadView,
    selected,
    sortedGroups,
  ]);

  useEffect(() => {
    if (loadState !== 'error' || !selected) return;
    resetThreadView();
    setSelected(null);
  }, [loadState, resetThreadView, selected]);

  const closeMobileRoom = useCallback(
    (dir: 1 | -1 = 1) => {
      setRoomSlideDir(dir);
      setSendError(null);
      setPendingAttachments([]);
      setAdoptRestoredConversation(false);
      if (onReturnToSchedule) {
        onReturnToSchedule();
        return;
      }
      closeThread();
      setSelected(null);
    },
    [closeThread, onReturnToSchedule],
  );

  const dismissClosingDialog = useCallback(() => {
    if (closingBusy) return;
    setClosingTarget(null);
    setClosingError(null);
  }, [closingBusy]);

  const isMobileRoomOpen = !isSplitView && selected !== null;
  const showRestoringChat =
    restoringConversation &&
    !isSplitView &&
    selected === null &&
    loadState !== 'error' &&
    !needsPairing;
  useHistoryOverlay(
    isMobileRoomOpen,
    () => closeMobileRoom(1),
    selected ? conversationMarker(selected.hostId, selected.sessionId) : undefined,
    adoptRestoredConversation && isMobileRoomOpen,
  );
  useHistoryOverlay(closingTarget !== null, dismissClosingDialog, 'close-subchat');

  const prevResetTickRef = useRef(listResetTick);
  useEffect(() => {
    if (prevResetTickRef.current === listResetTick) return;
    prevResetTickRef.current = listResetTick;
    if (!isSplitView && selected !== null) {
      closeMobileRoom(1);
    }
  }, [closeMobileRoom, isSplitView, listResetTick, selected]);

  const openExistingThread = (group: BotChatGroup, summary: BotThreadSummary) => {
    if (Date.now() - lastSwipeAtRef.current < 260) return;
    bumpBotUse(group.botId, 1);
    setRoomSlideDir(1);
    setSendError(null);
    setQueuedSendingId(null);
    setPendingAttachments([]);
    setAdoptRestoredConversation(false);
    resetThreadView();
    setSelected({
      sessionId: summary.sessionId,
      title: summary.isHome ? group.bot.name : summary.title,
      isHome: summary.isHome,
      hostId: group.hostId,
      orcaBotId: group.orcaBotId,
      bot: group.bot,
      needsSeen: Boolean(summary.unread),
      preview: summary.preview,
    });
  };

  const targetFromSummary = (
    group: BotChatGroup,
    summary: BotThreadSummary,
  ): ChatThreadTarget => ({
    sessionId: summary.sessionId,
    hostId: group.hostId,
    orcaBotId: group.orcaBotId,
    needsSeen: Boolean(summary.unread),
    preview: summary.preview,
  });

  const handleStartChat = async (group: BotChatGroup, isHome: boolean) => {
    if (Date.now() - lastSwipeAtRef.current < 260) return;
    setCreatingGroupKey(group.groupKey);
    setSendError(null);
    setQueuedSendingId(null);
    setAdoptRestoredConversation(false);
    try {
      const resp = await window.fetch(withLocaleParam('./api/chats/new', locale), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          hostId: group.hostId,
          orcaBotId: group.orcaBotId,
          isHome,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        sessionId?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.sessionId) {
        throw new Error(data.error || t('loadFailedTitle'));
      }
      const nextThread: SelectedThread = {
        sessionId: data.sessionId,
        title: isHome ? group.bot.name : t('newThreadDefaultTitle'),
        isHome,
        hostId: group.hostId,
        orcaBotId: group.orcaBotId,
        bot: group.bot,
      };
      setRoomSlideDir(1);
      setPendingAttachments([]);
      resetThreadView();
      setSelected(nextThread);
      void loadChats(true, true);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : t('loadFailedTitle'));
    } finally {
      setCreatingGroupKey(null);
    }
  };

  const handleRoomDrop = (event: DragEvent<HTMLDivElement>) => {
    const files = event.dataTransfer?.files ? Array.from(event.dataTransfer.files) : [];
    if (files.length === 0) return;
    event.preventDefault();
    void stageFiles(files);
  };

  const scheduleThreadRefresh = (target: ChatThreadTarget) => {
    const timer = window.setTimeout(() => {
      refreshTimersRef.current = refreshTimersRef.current.filter((id) => id !== timer);
      void refreshThreadForTarget(target, {silent: true});
      void loadChats(true, true);
    }, 900);
    refreshTimersRef.current.push(timer);
  };

  const pendingTargetOf = (item: PendingThreadEntry<ChatEntry>): ChatThreadTarget => ({
    sessionId: item.sessionId,
    hostId: item.hostId,
    orcaBotId: item.orcaBotId,
  });

  const processSendTask = async (task: {
    target: ChatThreadTarget;
    localId: string;
    clientOperationId: string;
    text: string;
    attachments: PendingMessagePayload[];
    botId?: string;
    expectedRuntimeFence?: string | null;
  }) => {
    try {
      const resp = await window
        .fetch(
          withLocaleParam(
            `./api/chats/${encodeURIComponent(task.target.sessionId)}/send`,
            locale,
          ),
          {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
              hostId: task.target.hostId,
              orcaBotId: task.target.orcaBotId,
              text: task.text,
              clientOperationId: task.clientOperationId,
              ...(task.attachments.length > 0 ? {attachments: task.attachments} : {}),
              ...(task.expectedRuntimeFence
                ? {expectedRuntimeFence: task.expectedRuntimeFence}
                : {}),
            }),
          },
        )
        .catch(() => null);
      if (!resp) {
        throw new Error(t('sendFailedNetwork'));
      }
      const data = (await resp.json().catch(() => ({}))) as {ok?: boolean; error?: string};
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || t('sendFailedNetwork'));
      }
      updatePendingMessage(task.target, task.localId, (item) =>
        item.status === 'sending' ? {...item, status: 'queued', error: null} : item,
      );
      if (task.botId) {
        bumpBotUse(task.botId, 2);
      }
      if (
        activeSessionRef.current?.sessionId === task.target.sessionId &&
        activeSessionRef.current?.hostId === task.target.hostId
      ) {
        setThreadWorking(true);
      }
      scheduleThreadRefresh(task.target);
    } catch (err) {
      await refreshThreadForTarget(task.target, {silent: true}).catch(() => undefined);
      const current = readPendingMessage(task.target, task.localId);
      if (!current || current.status !== 'sending') return;
      const message = err instanceof Error ? err.message : t('sendFailedNetwork');
      updatePendingMessage(task.target, task.localId, (item) =>
        item.status === 'sending' ? {...item, status: 'failed', error: message} : item,
      );
    }
  };

  const pumpSendQueue = () => {
    if (sendPumpRef.current) return;
    sendPumpRef.current = true;
    void (async () => {
      try {
        while (sendQueueRef.current.length > 0) {
          const next = sendQueueRef.current.shift();
          if (next) await processSendTask(next);
        }
      } finally {
        sendPumpRef.current = false;
        if (sendQueueRef.current.length > 0) pumpSendQueue();
      }
    })();
  };

  const enqueueSendTask = (task: {
    target: ChatThreadTarget;
    localId: string;
    clientOperationId: string;
    text: string;
    attachments: PendingMessagePayload[];
    botId?: string;
    expectedRuntimeFence?: string | null;
  }) => {
    sendQueueRef.current.push(task);
    pumpSendQueue();
  };

  const runPendingAction = async (key: string, action: () => Promise<void>) => {
    if (pendingActionsRef.current.has(key)) return;
    pendingActionsRef.current.add(key);
    try {
      await action();
    } finally {
      pendingActionsRef.current.delete(key);
    }
  };

  const handleSendMessage = () => {
    if (!selected || stagingAttachments) return;
    const trimmed = draftText.trim();
    const staged = pendingAttachments;
    if (!trimmed && staged.length === 0) return;
    setSendError(null);
    setUnreadBoundary(null);
    const target: ChatThreadTarget = {
      sessionId: selected.sessionId,
      hostId: selected.hostId,
      orcaBotId: selected.orcaBotId,
    };
    const clientOperationId = createClientOperationId();
    const localId = clientOperationId;
    const optimisticImages: ChatImageRef[] = staged.flatMap((a) =>
      a.previewDataUrl ? [{url: a.previewDataUrl, alt: a.name}] : [],
    );
    const optimisticFiles: ChatFileRef[] = staged
      .filter((a) => a.previewDataUrl === null)
      .map((a) => ({name: a.name}));
    const optimisticEntry: ChatEntry = {
      id: `pending-${localId}`,
      kind: 'message',
      role: 'user',
      text: trimmed,
      visuals: [],
      ...(optimisticImages.length > 0 ? {images: optimisticImages} : {}),
      ...(optimisticFiles.length > 0 ? {files: optimisticFiles} : {}),
    };
    const attachments: PendingMessagePayload[] = staged.map((a) => ({
      name: a.name,
      mimeType: a.mimeType,
      contentBase64: a.contentBase64,
    }));
    appendPendingMessage(target, {
      localId,
      clientOperationId,
      entry: optimisticEntry,
      status: 'sending',
      error: null,
      queuedMessageId: null,
      hostId: target.hostId,
      orcaBotId: target.orcaBotId,
      sessionId: target.sessionId,
      text: trimmed,
      attachments,
    });
    setDraftText('');
    setPendingAttachments([]);
    followBottom();
    enqueueSendTask({
      target,
      localId,
      clientOperationId,
      text: trimmed,
      attachments,
      botId: selected.bot.id,
      expectedRuntimeFence: threadFence ?? null,
    });
  };

  const retryFailedPending = (item: PendingThreadEntry<ChatEntry>) =>
    runPendingAction(item.localId, async () => {
      const target = pendingTargetOf(item);
      await refreshThreadForTarget(target, {silent: true}).catch(() => undefined);
      const current = readPendingMessage(target, item.localId);
      if (!current || current.status !== 'failed') return;
      updatePendingMessage(target, item.localId, (pending) => ({
        ...pending,
        status: 'sending',
        error: null,
      }));
      enqueueSendTask({
        target,
        localId: current.localId,
        clientOperationId: current.clientOperationId,
        text: current.text,
        attachments: current.attachments,
        botId:
          activeSessionRef.current?.sessionId === current.sessionId
            ? activeSessionRef.current.bot.id
            : undefined,
        expectedRuntimeFence:
          activeSessionRef.current?.sessionId === current.sessionId
            ? threadFence ?? null
            : null,
      });
    });

  const resendReturnedPending = (item: PendingThreadEntry<ChatEntry>) =>
    runPendingAction(item.localId, async () => {
      const target = pendingTargetOf(item);
      await refreshThreadForTarget(target, {silent: true}).catch(() => undefined);
      const current = readPendingMessage(target, item.localId);
      if (!current || current.status !== 'returned') return;
      dismissQueuedMessage(target, current.queuedMessageId);
      const nextClientOperationId = createClientOperationId();
      updatePendingMessage(target, item.localId, (pending) => ({
        ...pending,
        clientOperationId: nextClientOperationId,
        status: 'sending',
        error: null,
        queuedMessageId: null,
      }));
      enqueueSendTask({
        target,
        localId: current.localId,
        clientOperationId: nextClientOperationId,
        text: current.text,
        attachments: current.attachments,
        botId:
          activeSessionRef.current?.sessionId === current.sessionId
            ? activeSessionRef.current.bot.id
            : undefined,
        expectedRuntimeFence:
          activeSessionRef.current?.sessionId === current.sessionId
            ? threadFence ?? null
            : null,
      });
    });

  const resendServerReturned = (entry: ChatEntry) => {
    if (!selected || entry.kind !== 'message' || !entry.queuedMessageId) return;
    const target: ChatThreadTarget = {
      sessionId: selected.sessionId,
      hostId: selected.hostId,
      orcaBotId: selected.orcaBotId,
    };
    const queuedMessageId = entry.queuedMessageId;
    return runPendingAction(`server:${entry.id}`, async () => {
      await refreshThreadForTarget(target, {silent: true}).catch(() => undefined);
      let attachments: PendingMessagePayload[];
      try {
        attachments = await attachmentPayloadsFromEntry(entry);
      } catch {
        setSendError(t('sendFailedNetwork'));
        return;
      }
      dismissQueuedMessage(target, queuedMessageId);
      const clientOperationId = createClientOperationId();
      const localId = clientOperationId;
      const optimisticEntry: ChatEntry = {
        id: `pending-${localId}`,
        kind: 'message',
        role: 'user',
        text: entry.text,
        visuals: [],
        ...(entry.images && entry.images.length > 0 ? {images: entry.images} : {}),
        ...(entry.files && entry.files.length > 0 ? {files: entry.files} : {}),
      };
      appendPendingMessage(target, {
        localId,
        clientOperationId,
        entry: optimisticEntry,
        status: 'sending',
        error: null,
        queuedMessageId: null,
        hostId: target.hostId,
        orcaBotId: target.orcaBotId,
        sessionId: target.sessionId,
        text: entry.text,
        attachments,
      });
      enqueueSendTask({
        target,
        localId,
        clientOperationId,
        text: entry.text,
        attachments,
        botId: selected.bot.id,
        expectedRuntimeFence: threadFence ?? null,
      });
    });
  };

  const handleSendQueuedMessage = async (entry: ChatEntry) => {
    if (!selected || queuedSendingId || entry.kind !== 'message' || !entry.queuedMessageId) return;
    const messageId = entry.queuedMessageId;
    const target: ChatThreadTarget = {
      sessionId: selected.sessionId,
      hostId: selected.hostId,
      orcaBotId: selected.orcaBotId,
    };
    setQueuedSendingId(messageId);
    setSendError(null);
    try {
      const resp = await window
        .fetch(
          withLocaleParam(
            `./api/chats/${encodeURIComponent(target.sessionId)}/queued-message-send`,
            locale,
          ),
          {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
              hostId: target.hostId,
              orcaBotId: target.orcaBotId,
              messageId,
              expectedRuntimeFence: threadFence ?? undefined,
            }),
          },
        )
        .catch(() => null);
      if (!resp) {
        throw new Error(t('sendFailedNetwork'));
      }
      const data = (await resp.json().catch(() => ({}))) as {ok?: boolean; error?: string};
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || t('sendFailedNetwork'));
      }
      await refreshThreadForTarget(target, {silent: true}).catch(() => undefined);
      scheduleThreadRefresh(target);
    } catch (err) {
      setSendError(
        `${t('sendFailedPrefix')}${err instanceof Error ? err.message : t('sendFailedNetwork')}`,
      );
      void refreshThreadForTarget(target, {silent: true});
    } finally {
      setQueuedSendingId((current) => (current === messageId ? null : current));
    }
  };

  const queuedSendAriaLabel = (entry: ChatEntry) => {
    if (entry.kind !== 'message') return t('sendQueuedNow');
    const flat = entry.text.trim().replace(/\s+/g, ' ');
    const attachmentCount = (entry.images?.length ?? 0) + (entry.files?.length ?? 0);
    const preview = flat
      ? flat.length > 24
        ? `${flat.slice(0, 24)}…`
        : flat
      : attachmentCount > 0
        ? t('queuedAttachmentPreview')
        : '';
    return preview ? t('sendQueuedNowAria', {preview}) : t('sendQueuedNow');
  };

  const visibleThreadEntries = useMemo(() => {
    const isSingleBot = botFilter !== ALL_BOTS;
    const targetGroups = isSingleBot
      ? sortedGroups.filter((g) => g.groupKey === botFilter)
      : sortedGroups;
    const out: Array<{group: BotChatGroup; summary: BotThreadSummary | null}> = [];
    for (const g of targetGroups) {
      out.push({group: g, summary: g.homeChat ?? null});
      const isExpanded = isSingleBot || Boolean(expandedGroups[g.groupKey]);
      const subs = isExpanded ? g.subChats : g.subChats.slice(0, numericSubLimit);
      for (const s of subs) {
        out.push({group: g, summary: s});
      }
    }
    return out;
  }, [botFilter, expandedGroups, numericSubLimit, sortedGroups]);

  const [isPageVisible, setIsPageVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden',
  );
  useEffect(() => {
    const onVisibility = () =>
      setIsPageVisible(typeof document === 'undefined' || document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!isActive || loadState !== 'ready' || !isPageVisible || isMobileRoomOpen) {
      setPrefetchThreads(false);
      return;
    }
    const targets: ChatThreadTarget[] = [];
    const seen = new Set<string>();
    const add = (group: BotChatGroup, summary: BotThreadSummary | null) => {
      if (!summary) return;
      const key = `${group.hostId}\n${summary.sessionId}`;
      if (seen.has(key)) return;
      seen.add(key);
      targets.push(targetFromSummary(group, summary));
    };
    for (const entry of visibleThreadEntries) {
      if (entry.summary?.unread) add(entry.group, entry.summary);
    }
    let topCount = 0;
    for (const entry of visibleThreadEntries) {
      if (!entry.summary) continue;
      add(entry.group, entry.summary);
      topCount += 1;
      if (topCount >= 3) break;
    }
    setPrefetchThreads(true, targets);
  }, [
    isActive,
    isMobileRoomOpen,
    isPageVisible,
    loadState,
    setPrefetchThreads,
    visibleThreadEntries,
  ]);

  useEffect(() => {
    if (!isActive || !boardCommandsRef) return;
    const selectThreadDirect = (group: BotChatGroup, summary: BotThreadSummary | null) => {
      if (!summary) {
        void handleStartChat(group, true);
        return;
      }
      setRoomSlideDir(1);
      setSendError(null);
      setPendingAttachments([]);
      setAdoptRestoredConversation(false);
      resetThreadView();
      setSelected({
        sessionId: summary.sessionId,
        title: summary.isHome ? group.bot.name : summary.title,
        isHome: summary.isHome,
        hostId: group.hostId,
        orcaBotId: group.orcaBotId,
        bot: group.bot,
        needsSeen: Boolean(summary.unread),
        preview: summary.preview,
      });
      shellRef.current
        ?.querySelector<HTMLElement>(`[data-session-id="${summary.sessionId}"]`)
        ?.scrollIntoView?.({block: 'nearest'});
    };

    boardCommandsRef.current = {
      moveSelection: (delta) => {
        if (visibleThreadEntries.length === 0) return;
        const curIdx = selected
          ? visibleThreadEntries.findIndex((e) => e.summary?.sessionId === selected.sessionId)
          : -1;
        const nextIdx =
          curIdx < 0
            ? 0
            : Math.max(0, Math.min(visibleThreadEntries.length - 1, curIdx + delta));
        const target = visibleThreadEntries[nextIdx]!;
        if (isSplitView || selected !== null) {
          selectThreadDirect(target.group, target.summary);
        } else if (target.summary) {
          shellRef.current
            ?.querySelector<HTMLElement>(`[data-session-id="${target.summary.sessionId}"]`)
            ?.focus();
        }
      },
      moveEdge: (edge) => {
        if (visibleThreadEntries.length === 0) return;
        const target =
          edge === 'first'
            ? visibleThreadEntries[0]!
            : visibleThreadEntries[visibleThreadEntries.length - 1]!;
        if (isSplitView || selected !== null) {
          selectThreadDirect(target.group, target.summary);
        } else if (target.summary) {
          shellRef.current
            ?.querySelector<HTMLElement>(`[data-session-id="${target.summary.sessionId}"]`)
            ?.focus();
        }
      },
      cycleFilter: (delta) => {
        if (tabOrder.length <= 1) return;
        const idx = tabOrder.indexOf(botFilter);
        const nextIdx = ((idx < 0 ? 0 : idx) + delta + tabOrder.length) % tabOrder.length;
        setBotFilter(tabOrder[nextIdx]!);
      },
      focusInput: () => {
        composerInputRef.current?.focus();
      },
      activatePrimary: () => {
        if (!isSplitView && selected === null && visibleThreadEntries.length > 0) {
          const first = visibleThreadEntries[0]!;
          selectThreadDirect(first.group, first.summary);
          return;
        }
        composerInputRef.current?.focus();
      },
      newConversation: () => {
        const activeGrp =
          (selected
            ? groups.find(
                (g) => g.hostId === selected.hostId && g.orcaBotId === selected.orcaBotId,
              )
            : null) ?? groups[0];
        if (activeGrp) {
          void handleStartChat(activeGrp, false).then(() => {
            window.setTimeout(() => composerInputRef.current?.focus(), 60);
          });
        }
      },
      closeSelected: () => {
        if (!selected || selected.isHome) return;
        const grp = groups.find(
          (g) => g.hostId === selected.hostId && g.orcaBotId === selected.orcaBotId,
        );
        const sub = grp?.subChats.find((c) => c.sessionId === selected.sessionId);
        if (grp && sub) {
          setClosingError(null);
          setClosingTarget({group: grp, sub});
        }
      },
      scrollDetail: (ratio) => {
        const el = shellRef.current?.querySelector<HTMLElement>('.chat-stream');
        if (el) el.scrollBy({top: el.clientHeight * ratio, behavior: 'smooth'});
      },
      backToList: () => {
        if (!isSplitView && selected !== null) {
          closeMobileRoom(1);
          return true;
        }
        return false;
      },
      refresh: () => {
        void loadChats(true, false);
        if (selected) void refreshThread();
      },
    };
    return () => {
      if (boardCommandsRef.current) boardCommandsRef.current = null;
    };
  }, [
    boardCommandsRef,
    botFilter,
    closeMobileRoom,
    groups,
    isActive,
    isSplitView,
    loadChats,
    refreshThread,
    resetThreadView,
    selected,
    tabOrder,
    visibleThreadEntries,
  ]);

  const renderGroupsForTab = (targetFilter: string, isPreview: boolean) => {
    const isSingleBot = targetFilter !== ALL_BOTS;
    const targetGroups = isSingleBot
      ? sortedGroups.filter((g) => g.groupKey === targetFilter)
      : sortedGroups;

    return (
      <div className="chats-group-list">
        {targetGroups.map((group) => {
          const bot =
            group.bot ??
            resolveBotProfile({}, group.botId, {
              orcaBotId: group.orcaBotId,
            });
          const isExpanded = isSingleBot || Boolean(expandedGroups[group.groupKey]);
          const visibleSubs = isExpanded
            ? group.subChats
            : group.subChats.slice(0, numericSubLimit);
          const hiddenCount = isSingleBot || !Number.isFinite(numericSubLimit)
            ? 0
            : Math.max(0, group.subChats.length - numericSubLimit);
          const homeSelected =
            isSplitView &&
            selected?.sessionId !== undefined &&
            selected.sessionId === group.homeChat?.sessionId;

          return (
            <motion.section
              layout={isPreview ? false : 'position'}
              transition={{duration: 0.22, ease: [0.22, 1, 0.36, 1]}}
              key={group.groupKey}
              className="bot-chat-group"
              aria-label={bot.name}>
              <button
                type="button"
                data-session-id={group.homeChat?.sessionId}
                className={[
                  'talk-row',
                  'bot-home-row',
                  group.homeChat?.unread ? 'talk-row-unread' : '',
                  homeSelected ? 'talk-row-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onPointerDown={
                  isPreview || !group.homeChat
                    ? undefined
                    : () => prefetchThreadNow(targetFromSummary(group, group.homeChat!))
                }
                onClick={
                  isPreview
                    ? undefined
                    : () =>
                        group.homeChat
                          ? openExistingThread(group, group.homeChat)
                          : void handleStartChat(group, true)
                }>
                <BotAvatar bot={bot} size="row" />
                <div className="talk-body">
                  <div className="talk-line-top">
                    <div className="talk-sender-wrap">
                      <span className="talk-bot-name">{bot.name}</span>
                      {group.hostId !== 'local' && (
                        <span className="talk-project">{group.hostName}</span>
                      )}
                      {group.homeChat?.live && group.homeChat.live !== 'idle' && (
                        <LiveActivityIndicator label={t('liveWorking')} />
                      )}
                    </div>
                    <div className="subchat-meta">
                      {group.homeChat?.updatedLabel && (
                        <time className="talk-time tabular">
                          {localizeAgeLabel(group.homeChat.updatedLabel, locale)}
                        </time>
                      )}
                      {group.homeChat?.unread && (
                        <span
                          className="unread-dot"
                          aria-label={isPreview ? undefined : t('unreadLabel')}
                        />
                      )}
                    </div>
                  </div>
                  <p className="talk-question">
                    {group.homeChat?.preview || t('openMainChatFallback', {bot: bot.name})}
                  </p>
                </div>
              </button>

              {visibleSubs.length > 0 && (
                <ul className="bot-subchat-list">
                  {visibleSubs.map((sub) => {
                    const subSelected =
                      isSplitView && selected?.sessionId === sub.sessionId;
                    return (
                      <li key={sub.sessionId} className="bot-subchat-item">
                        <button
                          type="button"
                          data-session-id={sub.sessionId}
                          className={[
                            'bot-subchat-row',
                            sub.unread ? 'bot-subchat-unread' : '',
                            subSelected ? 'talk-row-selected' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          onPointerDown={
                            isPreview
                              ? undefined
                              : (e) => {
                                  prefetchThreadNow(targetFromSummary(group, sub));
                                  startSubchatLongPress(e, group, sub);
                                }
                          }
                          onPointerMove={isPreview ? undefined : moveSubchatLongPress}
                          onPointerUp={isPreview ? undefined : endSubchatLongPress}
                          onPointerCancel={isPreview ? undefined : clearLongPress}
                          onContextMenu={
                            isPreview
                              ? undefined
                              : (e) => {
                                  e.preventDefault();
                                  setClosingError(null);
                                  setClosingTarget({group, sub});
                                }
                          }
                          onClick={
                            isPreview
                              ? undefined
                              : () => {
                                  if (consumeLongPressFired()) return;
                                  openExistingThread(group, sub);
                                }
                          }>
                          <span className="subchat-branch-dot" aria-hidden="true" />
                          <div className="subchat-body">
                            <div className="subchat-top">
                              <span className="subchat-title">{sub.title}</span>
                              <div className="subchat-meta">
                                {sub.live !== 'idle' && (
                                  <LiveActivityIndicator label={t('liveWorking')} />
                                )}
                                {sub.updatedLabel && (
                                  <time className="talk-time tabular">
                                    {localizeAgeLabel(sub.updatedLabel, locale)}
                                  </time>
                                )}
                                {sub.unread && (
                                  <span
                                    className="unread-dot"
                                    aria-label={isPreview ? undefined : t('unreadLabel')}
                                  />
                                )}
                              </div>
                            </div>
                            {sub.preview && <p className="subchat-preview">{sub.preview}</p>}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {!isSingleBot && Number.isFinite(numericSubLimit) && (hiddenCount > 0 || Boolean(expandedGroups[group.groupKey]) && group.subChats.length > numericSubLimit) && (
                <button
                  type="button"
                  className="subchat-more-btn"
                  onClick={
                    isPreview
                      ? undefined
                      : () =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [group.groupKey]: !prev[group.groupKey],
                          }))
                  }>
                  {expandedGroups[group.groupKey]
                    ? t('foldSubChats')
                    : t('showMoreSubChats', {count: hiddenCount})}
                </button>
              )}

              <div className="bot-group-footer">
                <button
                  type="button"
                  className="new-subchat-footer-btn"
                  disabled={isPreview || creatingGroupKey === group.groupKey}
                  aria-label={t('newThreadAria', {bot: bot.name})}
                  onClick={isPreview ? undefined : () => void handleStartChat(group, false)}>
                  <AnimatedIcon icon={PlusIcon} size={14} />
                  <span>{t('newThread')}</span>
                </button>
              </div>
            </motion.section>
          );
        })}
      </div>
    );
  };

  const renderUserMessageRow = (
    entry: ChatEntry,
    options: {
      rowKey: string;
      status?: 'sending' | 'queued' | 'failed' | 'returned' | 'delivered' | null;
      error?: string | null;
      queuedMessageId?: string | null;
      pendingItem?: PendingThreadEntry<ChatEntry> | null;
      serverQueuedEntry?: ChatEntry | null;
    },
  ): ReactNode => {
    if (entry.kind !== 'message') return null;
    const status = options.status ?? null;
    const queuedMessageId = options.queuedMessageId ?? null;
    const pendingItem = options.pendingItem ?? null;
    const serverQueuedEntry = options.serverQueuedEntry ?? null;
    const dashed =
      status === 'queued' || status === 'failed' || status === 'returned';
    const statusMeta = (() => {
      if (!status) return null;
      if (status === 'delivered') {
        return (
          <div className="chat-queued-meta">
            <span className="chat-queued-label">
              <Clock size={11} aria-hidden="true" />
              <span>{t('deliveredBadge')}</span>
            </span>
          </div>
        );
      }
      if (status === 'sending') {
        return (
          <div className="chat-queued-meta">
            <span className="chat-queued-label">
              <Clock size={11} aria-hidden="true" />
              <span>{t('sending')}</span>
            </span>
          </div>
        );
      }
      if (status === 'queued') {
        const syntheticEntry: ChatEntry =
          entry.kind === 'message' && entry.queuedMessageId === queuedMessageId
            ? entry
            : {...entry, queued: true, queuedMessageId: queuedMessageId ?? undefined};
        return (
          <div className="chat-queued-meta">
            <span className="chat-queued-label">
              <Clock size={11} aria-hidden="true" />
              <span>{t('queuedBadge')}</span>
            </span>
            {threadQueuedSendSupported && queuedMessageId && (
              <button
                type="button"
                className="chat-queued-send-btn"
                disabled={queuedSendingId !== null}
                aria-label={queuedSendAriaLabel(syntheticEntry)}
                onClick={() => void handleSendQueuedMessage(syntheticEntry)}>
                {queuedSendingId === queuedMessageId ? (
                  <>
                    <span className="icon-spin">
                      <LoaderCircle size={12} aria-hidden="true" />
                    </span>
                    <span>{t('sending')}</span>
                  </>
                ) : (
                  <span>{t('sendQueuedNow')}</span>
                )}
              </button>
            )}
          </div>
        );
      }
      if (status === 'failed') {
        return (
          <div className="chat-queued-meta">
            <span className="chat-queued-label">
              <Clock size={11} aria-hidden="true" />
              <span>
                {t('sendFailedPrefix')}
                {options.error || t('sendFailedNetwork')}
              </span>
            </span>
            {pendingItem && (
              <button
                type="button"
                className="chat-queued-send-btn"
                onClick={() => void retryFailedPending(pendingItem)}>
                <span>{t('resendMessage')}</span>
              </button>
            )}
          </div>
        );
      }
      return (
        <div className="chat-queued-meta">
          <span className="chat-queued-label">
            <Clock size={11} aria-hidden="true" />
            <span>{t('returnedBadge')}</span>
          </span>
          <span>{options.error || t('returnedReasonUnknown')}</span>
          {pendingItem ? (
            <span className="chat-queued-actions">
              <button
                type="button"
                className="chat-queued-send-btn"
                onClick={() => void resendReturnedPending(pendingItem)}>
                <span>{t('resendReturnedMessage')}</span>
              </button>
              <button
                type="button"
                className="chat-queued-send-btn"
                onClick={() =>
                  dismissPendingMessage(pendingTargetOf(pendingItem), pendingItem.localId)
                }>
                <span>{t('deletePendingMessage')}</span>
              </button>
            </span>
          ) : serverQueuedEntry ? (
            <span className="chat-queued-actions">
              <button
                type="button"
                className="chat-queued-send-btn"
                onClick={() => void resendServerReturned(serverQueuedEntry)}>
                <span>{t('resendReturnedMessage')}</span>
              </button>
              <button
                type="button"
                className="chat-queued-send-btn"
                onClick={() => {
                  if (!selected) return;
                  const qid =
                    serverQueuedEntry.kind === 'message'
                      ? serverQueuedEntry.queuedMessageId
                      : undefined;
                  if (!qid) return;
                  dismissQueuedMessage(
                    {
                      sessionId: selected.sessionId,
                      hostId: selected.hostId,
                      orcaBotId: selected.orcaBotId,
                    },
                    qid,
                  );
                }}>
                <span>{t('deletePendingMessage')}</span>
              </button>
            </span>
          ) : null}
        </div>
      );
    })();
    return (
      <div
        key={options.rowKey}
        data-entry-id={entry.id}
        className="chat-msg-row chat-msg-row-user">
        <div
          className={
            dashed
              ? 'chat-bubble chat-bubble-user chat-bubble-user-queued'
              : 'chat-bubble chat-bubble-user'
          }>
          {entry.images && entry.images.length > 0 && (
            <div className="chat-entry-images">
              {entry.images.map((img, idx) => (
                <RetryableImage
                  key={`${entry.id}-img-${idx}`}
                  src={img.url}
                  alt={img.alt}
                  loading="lazy"
                  className="chat-entry-image"
                />
              ))}
            </div>
          )}
          {entry.files && entry.files.length > 0 && (
            <div className="chat-entry-files">
              {entry.files.map((f, idx) => (
                <span key={`${entry.id}-file-${idx}`} className="chat-entry-file-chip">
                  <FileText size={14} aria-hidden="true" />
                  <span>{f.name}</span>
                </span>
              ))}
            </div>
          )}
          {entry.text && (
            <div className="chat-user-text">{renderInlineMarkdown(entry.text)}</div>
          )}
          {statusMeta}
        </div>
      </div>
    );
  };

  const renderRoomContent = (active: SelectedThread, showBack: boolean) => {
    const activeGroup = groups.find(
      (g) => g.hostId === active.hostId && g.orcaBotId === active.orcaBotId,
    );
    const openThreads = openThreadsOf(activeGroup);

    return (
      <div
        className="chat-room-pane"
        onDragOver={(e) => {
          if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
        }}
        onDrop={handleRoomDrop}>
        <header className="thread-header">
          <div className="thread-header-start">
            {showBack && (
              <button
                type="button"
                className="back-pill-btn"
                aria-label={t('backToList')}
                onClick={() => closeMobileRoom(1)}>
                <AnimatedIcon icon={ArrowLeftIcon} size={16} />
              </button>
            )}
            <BotAvatar bot={active.bot} size="xs-header" />
            <div className="thread-header-titles">
              <div className="thread-header-top">
                <span className="thread-bot-name">{active.bot.name}</span>
                {active.hostId !== 'local' && (
                  <span className="thread-project">{active.hostId}</span>
                )}
              </div>
              <p className="thread-item-title">
                {active.isHome ? t('chatMainTab') : active.title}
              </p>
            </div>
            {threadWorking && <LiveActivityIndicator label={t('liveWorking')} />}
          </div>
          <div className="thread-header-end">
            <IconButton
              label={t('refreshThread')}
              variant="ghost"
              size="sm"
              icon={<AnimatedIcon icon={RefreshCWIcon} size={15} />}
              onClick={() => void refreshThread()}
            />
          </div>
        </header>

        {activeGroup && openThreads.length > 1 && (
          <div
            ref={roomTabsBarRef}
            className="chat-open-tabs-bar"
            role="tablist"
            aria-label={t('chatThreadTabsAria')}
            data-no-swipe-back="true">
            {openThreads.map((th) => {
              const isCurrent = th.sessionId === active.sessionId;
              const label = th.isHome ? t('chatMainTab') : th.title;
              return (
                <button
                  key={th.sessionId}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  className={
                    isCurrent
                      ? 'chat-open-tab-chip chat-open-tab-chip-active'
                      : 'chat-open-tab-chip'
                  }
                  onPointerDown={(e) => {
                    prefetchThreadNow(targetFromSummary(activeGroup, th));
                    if (!th.isHome) startSubchatLongPress(e, activeGroup, th);
                  }}
                  onPointerMove={th.isHome ? undefined : moveSubchatLongPress}
                  onPointerUp={th.isHome ? undefined : endSubchatLongPress}
                  onPointerCancel={th.isHome ? undefined : clearLongPress}
                  onContextMenu={
                    th.isHome
                      ? undefined
                      : (e) => {
                          e.preventDefault();
                          setClosingError(null);
                          setClosingTarget({group: activeGroup, sub: th});
                        }
                  }
                  onClick={() => {
                    if (!th.isHome && consumeLongPressFired()) return;
                    openExistingThread(activeGroup, th);
                  }}>
                  <span className="chat-open-tab-label">{label}</span>
                  {th.live !== 'idle' && <LiveActivityIndicator label={t('liveWorking')} />}
                  {th.unread && !isCurrent && <span className="unread-dot" />}
                </button>
              );
            })}
          </div>
        )}

        <div
          ref={chatStreamRef}
          className="chat-stream"
          role="log"
          aria-label={t('chatHistoryAria')}>
          {threadState === 'loading' && threadEntries.length === 0 ? (
            skeletonVisible ? (
              <div className="skeleton-list">
                {[0, 1].map((idx) => (
                  <div key={idx} className="skeleton-row">
                    <Skeleton width={28} height={28} radius="rounded" index={idx} />
                    <div className="skeleton-lines">
                      <Skeleton width="76%" height={16} radius={4} index={idx} />
                      <Skeleton width="48%" height={14} radius={4} index={idx} />
                    </div>
                  </div>
                ))}
              </div>
            ) : null
          ) : threadState === 'error' ? (
            <div className="live-fatal-state" role="alert">
              <Icon icon="warning" size="md" color="warning" />
              <p className="empty-title">{threadError}</p>
              <Button
                label={t('reload')}
                variant="secondary"
                size="sm"
                onClick={() => void refreshThread()}
              />
            </div>
          ) : threadEntries.length === 0 &&
            threadPending.length === 0 &&
            threadServerQueued.length === 0 ? (
            <div className="chat-empty-thread">
              <p className="empty-sub">{t('emptyThreadHint', {bot: active.bot.name})}</p>
            </div>
          ) : (
            (() => {
              const streamItems: ReactNode[] = [];
              for (const entry of threadEntries) {
                if (
                  unreadBoundary?.sessionId === active.sessionId &&
                  unreadBoundary.entryId === entry.id
                ) {
                  streamItems.push(
                    <div
                      key={`unread-${entry.id}`}
                      data-unread-divider="true"
                      className="chat-unread-divider"
                      role="separator"
                      aria-label={t('unreadDividerLabel')}>
                      <span className="chat-unread-divider-label">NEW</span>
                    </div>,
                  );
                }
                if (entry.kind === 'message' && entry.role === 'user') {
                  const mappedKey = threadEntryKeys[entry.id];
                  streamItems.push(
                    renderUserMessageRow(entry, {
                      rowKey: mappedKey ?? entry.id,
                      status: mappedKey ? 'delivered' : null,
                    }),
                  );
                  continue;
                }
                if (entry.kind === 'activity') {
                  const steps = entry.steps ?? [];
                  const canExpand = steps.length > 0;
                  const isExpanded = Boolean(expandedActivities[entry.id]);
                  const summaryText = `${t('activitySteps', {count: entry.count})}${
                    entry.tools.length > 0 ? ` · ${entry.tools.join(', ')}` : ''
                  }`;
                  if (!canExpand) {
                    streamItems.push(
                      <div key={entry.id} className="chat-activity-chip">
                        <span>{summaryText}</span>
                      </div>,
                    );
                    continue;
                  }
                  streamItems.push(
                    <div key={entry.id} className="chat-activity-block">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        className="chat-activity-chip chat-activity-toggle"
                        onClick={() =>
                          setExpandedActivities((prev) => ({
                            ...prev,
                            [entry.id]: !prev[entry.id],
                          }))
                        }>
                        <ChevronRight
                          size={13}
                          aria-hidden="true"
                          className={
                            isExpanded
                              ? 'chat-activity-chevron chat-activity-chevron-open'
                              : 'chat-activity-chevron'
                          }
                        />
                        <span>{summaryText}</span>
                      </button>
                      {isExpanded && (
                        <ol className="chat-activity-steps">
                          {steps.map((step, sIdx) => (
                            <li key={`${entry.id}-s-${sIdx}`} className="chat-activity-step-row">
                              <span className={`chat-activity-step-badge chat-step-${step.kind}`}>
                                {step.label}
                              </span>
                              {step.detail && (
                                <span className="chat-activity-step-detail">{step.detail}</span>
                              )}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>,
                  );
                  continue;
                }
                if (entry.kind === 'mail') {
                  streamItems.push(
                    <div key={entry.id} className="chat-mail-chip">
                      <span>{entry.summary}</span>
                    </div>,
                  );
                  continue;
                }
                streamItems.push(
                  <div
                    key={entry.id}
                    data-entry-id={entry.id}
                    className="chat-msg-row chat-msg-row-bot">
                    <div className="chat-bot-stack">
                      {entry.text && (
                        <div className="orca-turn-prose">{renderOrcaMarkdown(entry.text)}</div>
                      )}
                      {entry.images && entry.images.length > 0 && (
                        <div className="chat-entry-images">
                          {entry.images.map((img, idx) => (
                            <RetryableImage
                              key={`${entry.id}-bimg-${idx}`}
                              src={img.url}
                              alt={img.alt}
                              loading="lazy"
                              className="chat-entry-image"
                            />
                          ))}
                        </div>
                      )}
                      {entry.visuals.map((vis) => (
                        <InlineVisualCard
                          key={`${entry.id}-${vis.file}`}
                          sessionId={active.sessionId}
                          hostId={active.hostId}
                          visual={vis}
                          colorMode={colorMode}
                          failedText={t('visualLoadFailed')}
                          onHeightChange={preserveAfterLayout}
                        />
                      ))}
                    </div>
                  </div>,
                );
              }
              if (threadPending.length > 0 || threadServerQueued.length > 0) {
                streamItems.push(
                  <div key="__pending_heading__" className="chat-pending-heading">
                    {t('pendingSectionTitle')}
                  </div>,
                );
              }
              for (const item of threadPending) {
                if (item.entry.kind !== 'message') continue;
                streamItems.push(
                  renderUserMessageRow(item.entry, {
                    rowKey: item.localId,
                    status: item.status,
                    error: item.error ?? null,
                    queuedMessageId: item.queuedMessageId ?? null,
                    pendingItem: item,
                  }),
                );
              }
              for (const entry of threadServerQueued) {
                if (entry.kind !== 'message') continue;
                const returned = entry.queuedState === 'returned';
                streamItems.push(
                  renderUserMessageRow(entry, {
                    rowKey: entry.id,
                    status: returned ? 'returned' : 'queued',
                    error: returned ? entry.returnedReason ?? null : null,
                    queuedMessageId: entry.queuedMessageId ?? null,
                    serverQueuedEntry: entry,
                  }),
                );
              }
              return streamItems;
            })()
          )}
        </div>

        <footer className="chat-composer-dock">
          {sendError && (
            <div className="submit-error-bar" role="alert">
              <span>{sendError}</span>
            </div>
          )}
          {threadError && threadEntries.length > 0 && (
            <div className="submit-error-bar" role="alert">
              <span>{threadError}</span>
            </div>
          )}
          {pendingAttachments.length > 0 && (
            <PendingAttachmentsStrip
              attachments={pendingAttachments}
              onRemove={(id) =>
                setPendingAttachments((prev) => prev.filter((item) => item.id !== id))
              }
            />
          )}
          <div className="chat-composer-row">
            <AttachmentPickerButton
              onFiles={(files) => void stageFiles(files)}
            />
            <RichComposerInput
              inputRef={composerInputRef}
              ariaLabel={t('sendMessageToBotAria')}
              className="chat-composer-input"
              value={draftText}
              placeholder={t('sendMessagePlaceholder', {bot: active.bot.name})}
              onChange={setDraftText}
              onPasteFiles={(files) => void stageFiles(files)}
              onSubmitShortcut={isSplitView ? () => void handleSendMessage() : undefined}
            />
            <button
              type="button"
              aria-label={
                voiceState === 'recording'
                  ? t('voiceStopAria')
                  : voiceState === 'transcribing'
                    ? t('voiceTranscribingAria')
                    : t('voiceStartAria')
              }
              aria-pressed={voiceState === 'recording'}
              disabled={voiceState === 'transcribing'}
              className={
                voiceState === 'recording'
                  ? 'composer-mic-btn composer-mic-btn-recording'
                  : 'composer-mic-btn'
              }
              onClick={() => void toggleVoice()}>
              {voiceState === 'recording' ? (
                <Square size={15} aria-hidden="true" />
              ) : voiceState === 'transcribing' ? (
                <span className="icon-spin">
                  <LoaderCircle size={16} aria-hidden="true" />
                </span>
              ) : (
                <Mic size={16} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              aria-label={t('sendMessageBtnAria')}
              className="composer-send-btn"
              disabled={
                stagingAttachments || (!draftText.trim() && pendingAttachments.length === 0)
              }
              onClick={() => void handleSendMessage()}>
              <AnimatedIcon icon={SendIcon} size={16} />
            </button>
          </div>
        </footer>
      </div>
    );
  };

  const activeGroupForSelected = selected
    ? groups.find((g) => g.hostId === selected.hostId && g.orcaBotId === selected.orcaBotId)
    : undefined;
  const openThreadsForSelected = openThreadsOf(activeGroupForSelected);
  const selectedTabIndex = selected
    ? openThreadsForSelected.findIndex((th) => th.sessionId === selected.sessionId)
    : -1;
  const handleRoomSwipeTab = (dir: 1 | -1) => {
    if (!activeGroupForSelected || selectedTabIndex < 0) return;
    const target = openThreadsForSelected[selectedTabIndex + dir];
    if (target) openExistingThread(activeGroupForSelected, target);
  };

  return (
    <div
      ref={shellRef}
      className={isSplitView ? 'inbox-shell inbox-shell-split' : 'inbox-shell'}>
      <div className={isSplitView ? 'inbox-workspace inbox-workspace-split' : 'inbox-workspace'}>
        <AnimatePresence mode="popLayout" initial={false} custom={roomSlideDir}>
          {!isMobileRoomOpen && !showRestoringChat && (
            <motion.section
              key="chats-list-col"
              custom={roomSlideDir}
              variants={isSplitView ? undefined : MOBILE_LIST_VARIANTS}
              initial={isSplitView ? false : 'enter'}
              animate={isSplitView ? {opacity: 1, x: 0} : 'center'}
              exit={isSplitView ? undefined : 'exit'}
              transition={MOBILE_ROOM_TRANSITION}
              className="list-column"
              aria-label={t('chatsTitle')}>
              <header className="top-bar">
                <div className="top-bar-title-group">
                  <h1 className="app-title">{t('chatsTitle')}</h1>
                  {loadState === 'ready' && !needsPairing && (
                    <span className="count-caption tabular">
                      {t('chatsBotCount', {count: groups.length})}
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
                    label={t('chatsRefresh')}
                    variant="ghost"
                    size="sm"
                    isDisabled={isRefreshing}
                    icon={
                      <span className={isRefreshing ? 'icon-spin' : 'icon-wrap'}>
                        <AnimatedIcon icon={RefreshCWIcon} size={16} />
                      </span>
                    }
                    onClick={() => void loadChats(true, false)}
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

              {loadState === 'ready' && groups.length > 1 && (
                <div ref={filterBarRef} className="bot-filter-bar">
                  <TabList
                    role="tablist"
                    aria-label={t('chatsFilterAria')}
                    size="sm"
                    value={botFilter}
                    onChange={(val) => setBotFilter(String(val))}>
                    <Tab
                      value={ALL_BOTS}
                      label={t('filterAll')}
                      panelId="chats-tab-panel"
                    />
                    {sortedGroups.map((g) => (
                      <Tab
                        key={g.groupKey}
                        value={g.groupKey}
                        label={g.bot.name}
                        panelId="chats-tab-panel"
                        icon={<BotAvatar bot={g.bot} size="chip" />}
                      />
                    ))}
                  </TabList>
                </div>
              )}

              {loadState === 'ready' && offlineHosts.length > 0 && (
                <div className="offline-host-strip" role="status">
                  <span className="offline-host-text">
                    {t('offlineHosts', {hosts: offlineHosts.join(' · ')})}
                  </span>
                  <button
                    type="button"
                    className="partial-retry-btn"
                    disabled={isRefreshing}
                    onClick={() => void loadChats(true, false)}>
                    {t('retryShort')}
                  </button>
                </div>
              )}

              {needsPairing ? (
                <div className="chats-group-scroller">
                  <ConnectGuide
                    onRetry={() => void loadChats(true, false)}
                    busy={isRefreshing}
                  />
                </div>
              ) : loadState === 'loading' ? (
                <div className="chats-group-scroller">
                  <div className="skeleton-list" role="status" aria-label={t('loading')}>
                    {[0, 1, 2].map((idx) => (
                      <div key={idx} className="skeleton-row">
                        <Skeleton width={40} height={40} radius="rounded" index={idx} />
                        <div className="skeleton-lines">
                          <Skeleton width="38%" height={14} radius={2} index={idx} />
                          <Skeleton width="86%" height={16} radius={2} index={idx} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : loadState === 'error' ? (
                <div className="chats-group-scroller">
                  <div className="live-fatal-state" role="alert">
                    <Icon icon="warning" size="lg" color="warning" />
                    <p className="empty-title">{t('chatsLoadFailed')}</p>
                    <p className="empty-sub">{errorText}</p>
                    <Button
                      label={t('reload')}
                      variant="primary"
                      size="sm"
                      onClick={() => void loadChats(true, false)}
                    />
                  </div>
                </div>
              ) : (
                <SwipeFilterPager
                  activeTab={botFilter}
                  tabOrder={tabOrder}
                  onSelectTab={setBotFilter}
                  panelId="chats-tab-panel"
                  testId="chats-swipe-surface"
                  lastSwipeAtRef={lastSwipeAtRef}
                  initialScrollTop={chatsListScrollsRef.current.get(botFilter) ?? 0}
                  onScrollTopChange={(top) => {
                    chatsListScrollsRef.current.set(botFilter, top);
                    if (botFilter === ALL_BOTS) chatsListScrollSaver.schedule(top);
                  }}
                  renderContent={renderGroupsForTab}
                />
              )}
            </motion.section>
          )}

          {isMobileRoomOpen && selected && (
            <motion.section
              key="mobile-chat-room"
              custom={roomSlideDir}
              variants={MOBILE_ROOM_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={MOBILE_ROOM_TRANSITION}
              className="detail-column"
              aria-label={selected.bot.name}>
              <ChatRoomSwipeSurface
                testId="chat-room-swipe-surface"
                hasMultipleTabs={openThreadsForSelected.length > 1}
                hasPrevTab={selectedTabIndex > 0}
                hasNextTab={
                  selectedTabIndex >= 0 && selectedTabIndex < openThreadsForSelected.length - 1
                }
                onClose={closeMobileRoom}
                onSwitchTab={handleRoomSwipeTab}>
                {renderRoomContent(selected, true)}
              </ChatRoomSwipeSurface>
            </motion.section>
          )}
        </AnimatePresence>

        {showRestoringChat && (
          <section className="detail-column" aria-label={t('chatsTitle')}>
            <div className="detail-pane-host">
              <div className="chat-room-pane" aria-hidden="true">
                <header className="thread-header">
                  <Skeleton width="52%" height={16} radius={4} />
                </header>
                <div className="chat-stream">
                  <Skeleton width="82%" height="32%" radius="rounded" />
                  <Skeleton width="66%" height="22%" radius="rounded" />
                </div>
              </div>
            </div>
          </section>
        )}

        {isSplitView && (
          <section className="detail-column" aria-label={t('chatsTitle')}>
            {selected ? (
              renderRoomContent(selected, false)
            ) : (
              <div className="detail-placeholder">
                <p>{t('chatSplitPlaceholder')}</p>
              </div>
            )}
          </section>
        )}
      </div>

      <Dialog
        isOpen={closingTarget !== null}
        onOpenChange={(open) => {
          if (!open) dismissClosingDialog();
        }}
        width={400}>
        <Layout
          header={
            <DialogHeader
              title={t('closeSubchatTitle')}
              onOpenChange={(open) => {
                if (!open) dismissClosingDialog();
              }}
              hasDivider
            />
          }
          content={
            <LayoutContent>
              <div className="close-subchat-dialog-body">
                <p className="close-subchat-desc">
                  {t('closeSubchatDesc', {title: closingTarget?.sub.title ?? ''})}
                </p>
                {closingError && (
                  <div className="submit-error-bar" role="alert">
                    <span>{closingError}</span>
                  </div>
                )}
                <div className="close-subchat-actions">
                  <Button
                    label={t('cancelBtn')}
                    variant="secondary"
                    size="sm"
                    isDisabled={closingBusy}
                    onClick={dismissClosingDialog}
                  />
                  <Button
                    label={t('closeSubchatConfirm')}
                    variant="destructive"
                    size="sm"
                    icon={<Icon icon="default:delete" />}
                    isLoading={closingBusy}
                    onClick={() => void handleConfirmCloseSubchat()}
                  />
                </div>
              </div>
            </LayoutContent>
          }
        />
      </Dialog>
    </div>
  );
}
