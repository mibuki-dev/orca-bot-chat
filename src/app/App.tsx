import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {useMediaQuery} from '@astryxdesign/core/hooks';
import {Kbd} from '@astryxdesign/core/Kbd';
import {Theme} from '@astryxdesign/core/theme';
import {themes, defaultThemeSlug} from '../astryx-themes';
import {AnimatedIcon} from '../components/icons/AnimatedIcon';
import {ActivityIcon} from '../components/icons/animated/activity';
import {MailCheckIcon} from '../components/icons/animated/mail-check';
import {MessageSquareIcon} from '../components/icons/animated/message-square';
import {ClockIcon} from '../components/icons/animated/clock';
import {useHistoryOverlay} from '../components/patterns/historyOverlay';
import {ChatsView} from '../features/chats/ChatsView';
import {rememberSelectedThread} from '../features/chats/useChatThread';
import {
  BOT_ORDER_KEY,
  CHAT_SORT_KEY,
  readBotOrder,
  readChatSort,
  resolveBotOrder,
  type ChatSortOrder,
} from '../features/inbox/botOrder';
import {createBotProfile} from '../features/inbox/bots';
import {InboxView} from '../features/inbox/InboxView';
import {SettingsDialog} from '../features/inbox/SettingsDialog';
import type {BotProfile, FontSize, OpenStyle, SubchatLimit} from '../features/inbox/types';
import {usePushNotifications} from '../features/inbox/usePushNotifications';
import {
  isEditableElement,
  type BoardCommands,
  type KeyboardMode,
} from '../features/keyboard/boardCommands';
import {ShortcutsDialog} from '../features/keyboard/ShortcutsDialog';
import {OPEN_INBOX_ITEM_EVENT} from '../features/links/externalLink';
import {UsageView} from '../features/usage/UsageView';
import {ScheduleView, type ScheduleTaskConversation} from '../features/schedule/ScheduleView';
import {I18nProvider, useI18n} from '../i18n';
import {storageKey} from '../features/shared/storage';
import {hasActiveDraft} from '../features/shared/draftPresence';
import {
  clearViewState,
  conversationMarker,
  isViewStateExpired,
  markViewStateHidden,
  pruneExpiredViewState,
  readActiveTab,
  readViewState,
  type RestorableTab,
  writeActiveTab,
  writeChatsOpen,
} from '../features/shared/viewState';

const MODE_KEY = storageKey('mode');
const OPEN_STYLE_KEY = storageKey('open-style');
const FONT_SIZE_KEY = storageKey('font-size');
const SUBCHAT_LIMIT_KEY = storageKey('subchat-limit');
type MainTab = RestorableTab;

function initialActiveTab(): MainTab {
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('uid')) {
    return 'inbox';
  }
  return readActiveTab() ?? 'inbox';
}

function initialColorMode(): 'light' | 'dark' {
  const saved = localStorage.getItem(MODE_KEY);
  if (saved === 'dark' || saved === 'light') {
    return saved;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function initialOpenStyle(): OpenStyle {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(OPEN_STYLE_KEY);
    if (saved === 'sheet' || saved === 'room') return saved;
  }
  return 'room';
}

function initialFontSize(): FontSize {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(FONT_SIZE_KEY);
    if (saved === 'sm' || saved === 'md' || saved === 'lg') return saved;
  }
  return 'md';
}

function initialSubchatLimit(): SubchatLimit {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(SUBCHAT_LIMIT_KEY);
    if (saved === '1' || saved === '3' || saved === '5' || saved === 'all') return saved;
  }
  return '3';
}

function AppShell() {
  const {t} = useI18n();
  useState(() => pruneExpiredViewState());
  const [mode, setMode] = useState<'light' | 'dark'>(initialColorMode);
  const [openStyle, setOpenStyle] = useState<OpenStyle>(initialOpenStyle);
  const [fontSize, setFontSize] = useState<FontSize>(initialFontSize);
  const [subchatLimit, setSubchatLimit] = useState<SubchatLimit>(initialSubchatLimit);
  const [chatSort, setChatSort] = useState<ChatSortOrder>(readChatSort);
  const [botOrder, setBotOrder] = useState<string[]>(readBotOrder);
  const [botProfiles, setBotProfiles] = useState<Record<string, BotProfile>>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<MainTab>(initialActiveTab);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [inboxResetTick, setInboxResetTick] = useState(0);
  const [chatsResetTick, setChatsResetTick] = useState(0);
  const [viewResetTick, setViewResetTick] = useState(0);
  const [chatOpenedFromSchedule, setChatOpenedFromSchedule] = useState(false);
  const [scheduleConversationTarget, setScheduleConversationTarget] =
    useState<ScheduleTaskConversation | null>(null);
  const pendingResetClearRef = useRef(false);
  const [kbMode, setKbMode] = useState<KeyboardMode>('board');
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const isSplitView = useMediaQuery('(min-width: 768px) and (min-height: 480px)');
  const boardCommandsRef = useRef<BoardCommands | null>(null);
  const lastGKeyAtRef = useRef<number>(0);

  useHistoryOverlay(settingsOpen, () => setSettingsOpen(false), 'settings');
  useHistoryOverlay(shortcutsOpen, () => setShortcutsOpen(false), 'shortcuts');

  useEffect(() => {
    writeActiveTab(activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'chats') return;
    setChatOpenedFromSchedule(false);
    setScheduleConversationTarget(null);
  }, [activeTab]);

  const handleOpenScheduleConversation = useCallback(
    (conversation: ScheduleTaskConversation) => {
      const hostId = conversation.hostId ?? 'local';
      writeChatsOpen(conversationMarker(hostId, conversation.sessionId));
      rememberSelectedThread(null);
      setScheduleConversationTarget(conversation);
      setChatOpenedFromSchedule(true);
      setActiveTab('chats');
    },
    [],
  );

  const handleReturnToSchedule = useCallback(() => {
    setChatOpenedFromSchedule(false);
    setScheduleConversationTarget(null);
    setActiveTab('schedule');
  }, []);

  useEffect(() => {
    if (!pendingResetClearRef.current) return;
    pendingResetClearRef.current = false;
    clearViewState();
  }, [viewResetTick]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        markViewStateHidden();
        return;
      }
      if (document.visibilityState !== 'visible') return;
      if (!hasActiveDraft() && isViewStateExpired(readViewState())) {
        pendingResetClearRef.current = true;
        setActiveTab('inbox');
        setViewResetTick((tick) => tick + 1);
      }
    };
    const onHide = () => {
      if (document.visibilityState !== 'hidden') markViewStateHidden();
    };
    const onPageHide = onHide;
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onHide);
      if (document.visibilityState !== 'hidden') markViewStateHidden();
    };
  }, []);

  useEffect(() => {
    const onOpenInboxItem = () => setActiveTab('inbox');
    window.addEventListener(OPEN_INBOX_ITEM_EVENT, onOpenInboxItem);
    return () => window.removeEventListener(OPEN_INBOX_ITEM_EVENT, onOpenInboxItem);
  }, []);

  const {pushState, pushBusy, pushFeedback, setPushEnabled, sendTestNotification} =
    usePushNotifications();

  useEffect(() => {
    document.documentElement.dataset.colorMode = mode;
    const color = mode === 'dark' ? '#191918' : '#ffffff';
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.setAttribute('content', color);
    }
  }, [mode]);

  useEffect(() => {
    document.documentElement.dataset.fontSize = fontSize;
  }, [fontSize]);

  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const root = document.documentElement;
    let lastWidth = Math.round(vv.width || window.innerWidth || 0);
    let baselineHeight = Math.max(window.innerHeight, vv.height);
    let wasShrunk = false;
    let shrinkHadEditableFocus = false;
    const syncViewport = () => {
      if (vv.scale > 1.01) {
        root.style.removeProperty('--app-vvh');
        root.style.removeProperty('--app-vv-top');
        delete root.dataset.keyboardOpen;
        setKeyboardOpen(false);
        return;
      }
      const currentWidth = Math.round(vv.width || window.innerWidth || 0);
      const currentHeight = Math.round(vv.height);
      if (Math.abs(currentWidth - lastWidth) > 40) {
        lastWidth = currentWidth;
        baselineHeight = currentHeight;
      } else {
        baselineHeight = Math.max(baselineHeight, currentHeight);
      }
      root.style.setProperty('--app-vvh', `${currentHeight}px`);
      root.style.setProperty('--app-vv-top', `${Math.max(0, Math.round(vv.offsetTop))}px`);
      const shrunk =
        baselineHeight - currentHeight >= 120 || window.innerHeight - currentHeight >= 120;
      if (shrunk && !wasShrunk) {
        shrinkHadEditableFocus = isEditableElement(document.activeElement);
      } else if (!shrunk) {
        shrinkHadEditableFocus = false;
      }
      wasShrunk = shrunk;
      const editableFocused = isEditableElement(document.activeElement);
      const nextKeyboardOpen =
        !isSplitView && shrunk && (editableFocused || shrinkHadEditableFocus);
      if (nextKeyboardOpen) {
        root.dataset.keyboardOpen = 'true';
      } else {
        delete root.dataset.keyboardOpen;
      }
      setKeyboardOpen(nextKeyboardOpen);
      if (window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
    };
    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    window.addEventListener('focusin', syncViewport);
    window.addEventListener('focusout', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      window.removeEventListener('focusin', syncViewport);
      window.removeEventListener('focusout', syncViewport);
      root.style.removeProperty('--app-vvh');
      root.style.removeProperty('--app-vv-top');
      delete root.dataset.keyboardOpen;
    };
  }, [isSplitView]);

  const handleModeChange = (next: 'light' | 'dark') => {
    localStorage.setItem(MODE_KEY, next);
    setMode(next);
  };

  const handleOpenStyleChange = (next: OpenStyle) => {
    localStorage.setItem(OPEN_STYLE_KEY, next);
    setOpenStyle(next);
  };

  const handleFontSizeChange = (next: FontSize) => {
    localStorage.setItem(FONT_SIZE_KEY, next);
    setFontSize(next);
  };

  const handleSubchatLimitChange = (next: SubchatLimit) => {
    localStorage.setItem(SUBCHAT_LIMIT_KEY, next);
    setSubchatLimit(next);
  };

  const handleChatSortChange = (next: ChatSortOrder) => {
    localStorage.setItem(CHAT_SORT_KEY, next);
    setChatSort(next);
  };

  const handleBotOrderChange = (next: string[]) => {
    localStorage.setItem(BOT_ORDER_KEY, JSON.stringify(next));
    setBotOrder(next);
  };

  const mergeBotProfiles = useCallback((incoming: Record<string, BotProfile>) => {
    setBotProfiles((prev) => {
      let changed = false;
      const next = {...prev};
      for (const [id, profile] of Object.entries(incoming)) {
        const merged = createBotProfile(id, {...prev[id], ...profile});
        if (JSON.stringify(merged) === JSON.stringify(prev[id])) continue;
        next[id] = merged;
        changed = true;
      }
      return changed ? next : prev;
    });
  }, []);
  const resolvedBotOrder = useMemo(
    () => resolveBotOrder(botOrder, Object.keys(botProfiles)),
    [botOrder, botProfiles],
  );

  const handleCountsChange = useCallback((pending: number) => {
    setPendingCount(pending);
  }, []);

  useEffect(() => {
    const syncFocusMode = () => {
      setKbMode(isEditableElement(document.activeElement) ? 'input' : 'board');
    };
    window.addEventListener('focusin', syncFocusMode);
    window.addEventListener('focusout', syncFocusMode);
    return () => {
      window.removeEventListener('focusin', syncFocusMode);
      window.removeEventListener('focusout', syncFocusMode);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const anyDialogOpen =
        settingsOpen || shortcutsOpen || document.querySelector('[role="dialog"]') !== null;
      const activeEl = document.activeElement;
      const inEditable = isEditableElement(activeEl);

      const isReturnChord =
        (e.ctrlKey && !e.altKey && !e.metaKey && (e.key === ']' || e.key === 'q')) ||
        (e.altKey && !e.ctrlKey && !e.metaKey && e.key === 'q');

      if (inEditable) {
        if (isReturnChord || (!anyDialogOpen && e.key === 'Escape')) {
          e.preventDefault();
          activeEl.blur();
          setKbMode('board');
        }
        return;
      }

      if (anyDialogOpen) return;

      const cmds = boardCommandsRef.current;

      if (e.ctrlKey && !e.altKey && !e.metaKey) {
        if (e.key === 'd') {
          e.preventDefault();
          cmds?.scrollDetail?.(0.5);
          return;
        }
        if (e.key === 'u') {
          e.preventDefault();
          cmds?.scrollDetail?.(-0.5);
          return;
        }
      }

      if (isReturnChord) {
        e.preventDefault();
        if (activeEl instanceof HTMLElement && activeEl.closest('.reply-dock')) {
          activeEl.blur();
          return;
        }
        cmds?.backToList?.();
        return;
      }

      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const inChoiceDock =
        activeEl instanceof HTMLElement && Boolean(activeEl.closest('.reply-dock'));

      if (inChoiceDock && (e.key === 'j' || e.key === 'k' || e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        const dock = (activeEl as HTMLElement).closest('.reply-dock');
        const choiceBtns = dock
          ? Array.from(
              dock.querySelectorAll<HTMLButtonElement>(
                '.reply-choice-btn:not(:disabled), .multi-opt-btn:not(:disabled), .multi-submit-primary-btn:not(:disabled)',
              ),
            )
          : [];
        if (choiceBtns.length > 0) {
          e.preventDefault();
          const idx = choiceBtns.indexOf(activeEl as HTMLButtonElement);
          const step = e.key === 'j' || e.key === 'ArrowDown' ? 1 : -1;
          const nextIdx = Math.max(0, Math.min(choiceBtns.length - 1, (idx < 0 ? 0 : idx) + step));
          choiceBtns[nextIdx]?.focus();
          return;
        }
      }

      switch (e.key) {
        case 'j':
        case 'ArrowDown':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          cmds?.moveSelection(1);
          break;
        case 'k':
        case 'ArrowUp':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          cmds?.moveSelection(-1);
          break;
        case 'g': {
          const now = Date.now();
          if (now - lastGKeyAtRef.current < 480) {
            e.preventDefault();
            lastGKeyAtRef.current = 0;
            cmds?.moveEdge('first');
          } else {
            lastGKeyAtRef.current = now;
          }
          break;
        }
        case 'G':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          cmds?.moveEdge('last');
          break;
        case ']':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          cmds?.cycleFilter(1);
          break;
        case '[':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          cmds?.cycleFilter(-1);
          break;
        case 'i':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          cmds?.focusInput();
          break;
        case 'l':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          cmds?.activatePrimary();
          break;
        case 'Enter': {
          const isInteractiveFocused =
            activeEl instanceof HTMLElement &&
            activeEl !== document.body &&
            !activeEl.classList.contains('talk-row') &&
            !activeEl.classList.contains('bot-subchat-row') &&
            (activeEl.tagName === 'BUTTON' ||
              activeEl.tagName === 'A' ||
              activeEl.tagName === 'INPUT');
          if (!isInteractiveFocused) {
            e.preventDefault();
            lastGKeyAtRef.current = 0;
            cmds?.activatePrimary();
          }
          break;
        }
        case 'h':
        case 'q':
        case 'Escape':
          lastGKeyAtRef.current = 0;
          if (inChoiceDock && activeEl instanceof HTMLElement) {
            e.preventDefault();
            activeEl.blur();
          } else if (cmds?.backToList?.()) {
            e.preventDefault();
          }
          break;
        case 'A':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          cmds?.newConversation?.();
          break;
        case 'd':
          if (cmds?.closeSelected) {
            e.preventDefault();
            lastGKeyAtRef.current = 0;
            cmds.closeSelected();
          }
          break;
        case 's':
          if (cmds?.toggleDefer) {
            e.preventDefault();
            lastGKeyAtRef.current = 0;
            cmds.toggleDefer();
          }
          break;
        case 'o':
          if (cmds?.openExternal) {
            e.preventDefault();
            lastGKeyAtRef.current = 0;
            cmds.openExternal();
          }
          break;
        case 'r':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          cmds?.refresh();
          break;
        case '1':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          if (activeTab === 'inbox') setInboxResetTick((n) => n + 1);
          else setActiveTab('inbox');
          break;
        case '2':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          if (activeTab === 'chats') setChatsResetTick((n) => n + 1);
          else setActiveTab('chats');
          break;
        case '3':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          setActiveTab('usage');
          break;
        case '4':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          setActiveTab('schedule');
          break;
        case ',':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          setSettingsOpen(true);
          break;
        case '?':
          e.preventDefault();
          lastGKeyAtRef.current = 0;
          setShortcutsOpen(true);
          break;
        default:
          lastGKeyAtRef.current = 0;
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, settingsOpen, shortcutsOpen]);

  const hideFooter = !isSplitView && keyboardOpen;

  return (
    <Theme theme={themes[defaultThemeSlug]} mode={mode}>
      <div
        data-color-mode={mode}
        data-font-size={fontSize}
        className="theme-root app-viewport">
        <main className="app-tab-stage">
          <div
            hidden={activeTab !== 'inbox'}
            className={
              activeTab === 'inbox' ? 'app-tab-pane' : 'app-tab-pane app-tab-pane-hidden'
            }>
            <InboxView
              openStyle={openStyle}
              isActive={activeTab === 'inbox'}
              listResetTick={inboxResetTick}
              resetViewTick={viewResetTick}
              boardCommandsRef={boardCommandsRef}
              botOrder={resolvedBotOrder}
              onBotProfilesChange={mergeBotProfiles}
              onOpenSettings={() => setSettingsOpen(true)}
              onCountsChange={handleCountsChange}
            />
          </div>
          {activeTab === 'chats' && (
            <div className="app-tab-pane">
              <ChatsView
                colorMode={mode}
                isActive
                subchatLimit={subchatLimit}
                listResetTick={chatsResetTick}
                boardCommandsRef={boardCommandsRef}
                chatSort={chatSort}
                botOrder={resolvedBotOrder}
                onBotProfilesChange={mergeBotProfiles}
                onOpenSettings={() => setSettingsOpen(true)}
                openConversationTarget={scheduleConversationTarget}
                onReturnToSchedule={
                  chatOpenedFromSchedule ? handleReturnToSchedule : undefined
                }
              />
            </div>
          )}
          {activeTab === 'usage' && (
            <div className="app-tab-pane">
              <UsageView
                isActive
                boardCommandsRef={boardCommandsRef}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            </div>
          )}
          {(activeTab === 'schedule' || chatOpenedFromSchedule) && (
            <div
              hidden={activeTab !== 'schedule'}
              className={
                activeTab === 'schedule' ? 'app-tab-pane' : 'app-tab-pane app-tab-pane-hidden'
              }>
              <ScheduleView
                isActive={activeTab === 'schedule'}
                keepDetailOverlay={chatOpenedFromSchedule}
                boardCommandsRef={boardCommandsRef}
                onOpenSettings={() => setSettingsOpen(true)}
                botOrder={resolvedBotOrder}
                botProfiles={botProfiles}
                onBotProfilesChange={mergeBotProfiles}
                onOpenConversation={handleOpenScheduleConversation}
                resetViewTick={viewResetTick}
              />
            </div>
          )}
        </main>

        <div className="status-bar" aria-hidden="true">
          <div className="status-bar-left">
            <span
              className={
                kbMode === 'input'
                  ? 'mode-pill mode-pill-input'
                  : 'mode-pill mode-pill-board'
              }>
              {kbMode}
            </span>
            {kbMode === 'board' ? (
              <span className="hint-group">
                <span className="hint-item">
                  <Kbd keys="j/k" /> {t('kbBarMove')}
                </span>
                <span className="hint-item">
                  <Kbd keys="[/]" /> {t('kbBarBot')}
                </span>
                {activeTab !== 'schedule' && (
                  <span className="hint-item">
                    <Kbd keys="i" /> {t('kbBarInput')}
                  </span>
                )}
                <span className="hint-item">
                  <Kbd keys="1-4" /> {t('kbBarScreens')}
                </span>
              </span>
            ) : (
              <span className="hint-group">
                <span className="hint-item">
                  <Kbd keys="Esc" /> <Kbd keys="Ctrl+]" /> {t('kbBarBack')}
                </span>
              </span>
            )}
          </div>
          <button
            type="button"
            className="help-trigger"
            onClick={() => setShortcutsOpen(true)}>
            <Kbd keys="?" /> {t('kbBarHelp')}
          </button>
        </div>

        {!hideFooter && (
          <nav className="app-footer-nav" aria-label={t('navAria')}>
            <button
              type="button"
              aria-current={activeTab === 'inbox' ? 'page' : undefined}
              className={
                activeTab === 'inbox' ? 'footer-nav-btn footer-nav-btn-active' : 'footer-nav-btn'
              }
              onClick={() => {
                if (activeTab === 'inbox') {
                  setInboxResetTick((n) => n + 1);
                } else {
                  setActiveTab('inbox');
                }
              }}>
              <span className="footer-nav-icon-wrap">
                <AnimatedIcon icon={MailCheckIcon} size={18} />
                {pendingCount > 0 && (
                  <span className="footer-nav-badge tabular">
                    {pendingCount > 99 ? '99+' : pendingCount}
                  </span>
                )}
              </span>
              <span className="footer-nav-label">{t('tabInbox')}</span>
            </button>

            <button
              type="button"
              aria-current={activeTab === 'chats' ? 'page' : undefined}
              className={
                activeTab === 'chats' ? 'footer-nav-btn footer-nav-btn-active' : 'footer-nav-btn'
              }
              onClick={() => {
                if (activeTab === 'chats') {
                  setChatsResetTick((n) => n + 1);
                } else {
                  setActiveTab('chats');
                }
              }}>
              <span className="footer-nav-icon-wrap">
                <AnimatedIcon icon={MessageSquareIcon} size={18} />
              </span>
              <span className="footer-nav-label">{t('tabChats')}</span>
            </button>

            <button
              type="button"
              aria-current={activeTab === 'usage' ? 'page' : undefined}
              className={
                activeTab === 'usage' ? 'footer-nav-btn footer-nav-btn-active' : 'footer-nav-btn'
              }
              onClick={() => setActiveTab('usage')}>
              <span className="footer-nav-icon-wrap">
                <AnimatedIcon icon={ActivityIcon} size={18} />
              </span>
              <span className="footer-nav-label">{t('tabUsage')}</span>
            </button>

            <button
              type="button"
              aria-current={activeTab === 'schedule' ? 'page' : undefined}
              className={
                activeTab === 'schedule' ? 'footer-nav-btn footer-nav-btn-active' : 'footer-nav-btn'
              }
              onClick={() => setActiveTab('schedule')}>
              <span className="footer-nav-icon-wrap">
                <AnimatedIcon icon={ClockIcon} size={18} />
              </span>
              <span className="footer-nav-label">{t('tabSchedule')}</span>
            </button>
          </nav>
        )}

        <SettingsDialog
          isOpen={settingsOpen}
          onOpenChange={setSettingsOpen}
          colorMode={mode}
          onColorModeChange={handleModeChange}
          fontSize={fontSize}
          onFontSizeChange={handleFontSizeChange}
          subchatLimit={subchatLimit}
          onSubchatLimitChange={handleSubchatLimitChange}
          chatSort={chatSort}
          onChatSortChange={handleChatSortChange}
          botOrder={resolvedBotOrder}
          onBotOrderChange={handleBotOrderChange}
          botProfiles={botProfiles}
          openStyle={openStyle}
          onOpenStyleChange={handleOpenStyleChange}
          pushState={pushState}
          pushBusy={pushBusy}
          pushFeedback={pushFeedback}
          onPushToggle={(enabled) => void setPushEnabled(enabled)}
          onPushTest={() => void sendTestNotification()}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />
        <ShortcutsDialog isOpen={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      </div>
    </Theme>
  );
}

export function App() {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AppShell />
      </I18nProvider>
    </QueryClientProvider>
  );
}
