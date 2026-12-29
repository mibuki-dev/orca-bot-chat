import {createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode} from 'react';
import {storageKey} from '../features/shared/storage';

export type Locale = 'ja' | 'en';

export const LANG_STORAGE_KEY = storageKey('lang');

// English is the source text; ja is the translation table.
const DICT = {
  ja: {
    navAria: 'メイン画面切替',
    tabInbox: '対応待ち',
    tabChats: 'チャット',
    tabUsage: '利用量',
    inboxListAria: 'ボット横断の対応待ち一覧',
    threadColumnAria: 'トークと回答',
    inboxTitle: '対応待ち',
    inboxCount: '{count}件 · 未読 {unread}',
    refresh: '更新',
    refreshTooltip: '最新の一覧を読み込む',
    settings: '設定',
    settingsTooltip: '通知・言語・開き方・外観モード',
    filterAll: 'すべて',
    filterLater: 'あとで',
    filterAnswered: '対応済み',
    filterByBotAria: 'ボットで絞り込む',
    offlineHosts: '{hosts} はオフラインです',
    retryShort: '再試行',
    failedBots: '{bots} の分を読めませんでした',
    reload: 'もう一度読み込む',
    loading: '読み込み中',
    loadFailedTitle: '読み込めませんでした',
    connectTitle: 'Orca につなぐ',
    connectDesc: 'Orca を開いたまま、端末で次のコマンドを1回実行してから、読み込み直してください。',
    connectCommand: 'node orca-bot-chat pair',
    inboxBadResponse: 'サーバーから正しい応答が返りませんでした',
    listHttpError: '一覧を取得できませんでした（HTTP {status}）',
    checkConnection: '通信を確認してもう一度お試しください',
    answerSendFailed: 'Orca 本体へ返事を送れませんでした',
    linkOpenLabel: '関連リンクを開く',
    pushOffFailed: '通知をオフにできませんでした',
    pushKeyFailed: '通知鍵を取得できませんでした',
    pushSaveFailed: '通知の登録を保存できませんでした',
    pushEnabled: 'この端末への通知をオンにしました',
    pushEnableFailed: '通知をオンにできませんでした',
    pushTestSent: 'テスト通知を送りました',
    pushSubscriptionExpired: '購読が切れていたためオフに戻しました。もう一度オンにしてください',
    pushTestFailed: 'テスト通知を送れませんでした',
    emptyAnsweredTitle: 'このセッションで返事した項目はまだありません',
    emptyLaterTitle: 'あとでに回した項目はありません',
    emptyPendingWithLater: 'いま対応待ちの項目はありません（あとで {count}件）',
    emptyPending: 'いま対応待ちの項目はありません',
    emptySubLaterHint: '後回しにした項目は「あとで」タブからいつでも返事できます',
    emptySubClean: '答えた項目は一覧から消え、新しい質問が届いたときだけここに出ます',
    viewLaterCount: 'あとで（{count}件）を見る',
    checkLatest: '最新状態を確認する',
    unreadLabel: '未読',
    unreadDividerLabel: '未読の先頭',
    answeredBadge: '済',
    splitPlaceholder: '左の一覧から項目を選ぶと、ここで内容の確認と返事ができます',
    undo: '元に戻す',
    close: '閉じる',
    closeNoticeAria: '通知を閉じる',
    snackLater: 'あとでに回しました',
    snackBackToPending: '対応待ちに戻しました',
    snackSentTo: '{bot} に返事を送りました',
    refreshFailed: '更新できませんでした',
    snackLaterFailed: 'あとでに回せませんでした',
    snackBackFailed: '対応待ちに戻せませんでした',
    snackUnreadFailed: '未読に戻せませんでした',
    justSent: 'たった今 送信済み',
    backToList: '一覧へ戻る',
    markUnread: '未読に戻す',
    markUnreadTooltip: '未読に戻して一覧へ戻る',
    summaryAndBg: '要約と背景',
    detailsAndBg: '詳しい手順と背景',
    questionKicker: '確認したいこと',
    sentBadge: '送信済み',
    replyDockAria: '返事を選ぶ',
    sendFailedPrefix: '送れませんでした: ',
    sendFailedNetwork: '通信エラー',
    sending: '送信中...',
    sendAllMulti: 'まとめて返事を送る（{count}問）',
    recommended: '推奨',
    acknowledgeBtn: '確認しましたと返事する',
    acknowledgeNote: '確認しました',
    backToQueue: '待ちに戻す',
    freeNoteAria: 'ひとこと添える・自由入力',
    freeNotePlaceholder: 'ひとこと・自由入力',
    sendFreeNoteAria: '自由入力で送信',
    settledCaption: 'この項目は対応済みのため対応待ち一覧から非表示になっています',
    settingsSubtitle: '通知・言語・表示の切り替え',
    pushTitle: '新しい対応待ちの通知',
    pushDescOn: 'オンです。画面を閉じていても新しい対応待ちが届きます',
    pushDescBlocked: 'ブラウザのサイト設定で通知がブロックされています',
    pushDescIos: 'iPad・iPhone は共有メニューから「ホーム画面に追加」して開くと通知を受け取れます',
    pushDescUnsupported: 'このブラウザではプッシュ通知を利用できません',
    pushDescChecking: '通知の状態を確認しています',
    pushDescOff: '新しい対応待ちが届いたとき、画面を閉じていてもこの端末に通知します',
    pushTestBtn: 'テスト通知を送る',
    langTitle: '表示言語',
    langDesc: '画面のラベルを日本語と英語で切り替えます',
    langJapanese: '日本語',
    langEnglish: 'English',
    openStyleTitle: 'タップ時の開き方',
    openStyleDesc: 'スマホ縦画面での開き方です（iPad 横表示などの広い画面では常に左右分割になります）',
    openStyleRoom: 'トーク画面',
    openStyleSheet: 'その場シート',
    fontSizeTitle: '文字サイズ',
    fontSizeDesc: '一覧やチャットの文字の大きさを調整します',
    fontSizeSmall: '小',
    fontSizeMedium: '標準',
    fontSizeLarge: '大',
    subchatLimitTitle: 'サブチャット表示数',
    subchatLimitDesc: 'チャット一覧で各ボットに最初から広げて出す件数です',
    subchatLimit1: '1件',
    subchatLimit3: '3件',
    subchatLimit5: '5件',
    subchatLimitAll: '全件',
    themeTitle: '外観モード',
    themeDesc: '暗い場所でも見やすい配色に切り替えます',
    themeLight: 'ライト',
    themeDark: 'ダーク',
    chatsTitle: 'チャット',
    chatsBotCount: '{count}ボット',
    chatsRefresh: 'チャット一覧を更新',
    chatsFilterAria: 'チャットをボットで絞り込む',
    chatsLoadFailed: 'チャット一覧を読み込めませんでした',
    openMainChatFallback: '{bot} のメインチャットを開く',
    newThread: '新規スレッド',
    newThreadAria: '{bot} の新しいサブチャットを作成',
    newThreadDefaultTitle: '新しいスレッド',
    foldSubChats: 'サブチャットを折りたたむ',
    showMoreSubChats: '他 {count} 件のサブチャットを表示',
    liveWorking: '動作中',
    refreshThread: '会話を更新',
    chatHistoryAria: '会話の履歴',
    emptyThreadHint: 'まだメッセージがありません。下の欄から {bot} に話しかけられます。',
    activitySteps: '作業ステップ {count}件',
    queuedBadge: '送信待ち',
    sendQueuedNow: 'いま送る',
    sendQueuedNowAria: 'いま送る: {preview}',
    queuedAttachmentPreview: '添付ファイル',
    sendMessageToBotAria: 'ボットへメッセージを送る',
    sendMessagePlaceholder: '{bot} にメッセージを送る…',
    sendMessageBtnAria: 'メッセージを送信',
    visualLoadFailed: '表示データを読み込めませんでした',
    chatSplitPlaceholder: '左の一覧からボットまたはスレッドを選ぶと会話が表示されます',
    usageTitle: '利用量',
    usageProviderCount: '{count}プロバイダー',
    usageShowUsedToggle: '表示: 使用率％',
    usageShowRemToggle: '表示: 残り％',
    usageSwitchToUsedAria: '使用率％表示に切り替え',
    usageSwitchToRemAria: '残り％表示に切り替え',
    usageRefresh: '利用量を更新',
    usageLoadFailed: '利用量を読み込めませんでした',
    usageErrorLogin: 'ログインし直してください',
    usageErrorUnavailable: 'いま取れていません',
    usageUpdatedMinsAgo: '{m}分前',
    usageEmptyTitle: '登録済みのプロバイダーが見つかりません',
    usageEmptySub: 'Orca のアカウントや OpenKodo・Command Code・OpenDesign・OpenCode Go を自動検出します',
    creditsRemaining: '残り ${rem}',
    usageDeviceCost: 'この端末の利用額 ${usd}',
    usageDeviceCostNote: 'omp の記録から集計したこの端末の利用額です。omp の記録に無い利用は含みません。',
    usedSuffix: '使用',
    remSuffix: '残り',
    usageBarAriaUsed: '{pct}% 使用、時間は{elapsed}%経過',
    usageBarAriaRemaining: '{pct}% 残り、残り時間は{time}%',
    noQuotaLimit: '枠制限なし',
    usageLimitReached: '上限に達しています',
    resetSoon: 'まもなくリセット',
    resetMins: 'あと{m}分',
    resetHoursMins: 'あと{h}時間{m}分',
    resetHours: 'あと{h}時間',
    resetDaysHours: 'あと{d}日{h}時間',
    resetDays: 'あと{d}日',
    grassTitle: '日別の利用コスト',
    grassSubtitle: 'マス目をタップするとその日の内訳を表示します（定額プランはAPI単価換算）',
    todayLabel: '今日',
    yesterdayLabel: '昨日',
    days28Label: '直近28日',
    noSpendOnDay: 'この日の記録はありません',
    indexingHint: '過去ログを集計中…',
    tapCardDailyHint: '今日 ${today} · 昨日 ${yesterday}',
    providerDaily7dTitle: '直近7日の消費推移',
    usageIncludeInTotal: '集計に含める',
    unclassifiedProvider: '未分類',
    otherModelsProvider: 'ほかのモデル',
    listSeparator: '・',
    chatMainTab: 'メイン',
    chatThreadTabsAria: '開いているスレッド切替',
    attachFilesAria: '画像やファイルを添付',
    pendingAttachmentsAria: '添付予定のファイル',
    removeAttachmentAria: '{name} を外す',
    attachmentTooLarge: '{name} は 20MB を超えているため添付できません',
    attachmentLimitExceeded: '一度に添付できるのは8件までです',
    shortcutsTitle: 'キーボード操作',
    shortcutsSubtitle: 'Vim 風のキーで画面と会話を操作できます',
    shortcutsOpenBtn: 'ショートカット一覧（?）',
    shortcutsGroupNav: '移動と切り替え',
    shortcutsGroupAct: '操作と入力',
    kbMoveRow: '項目・スレッドを上下に移動（右欄も追従）',
    kbMoveEdge: '一覧の先頭 / 末尾へ移動',
    kbCycleBot: 'ボット絞り込みタブを前後に移動',
    kbSwitchTab: '対応待ち・チャット・利用量を切り替え',
    kbScrollPane: '右の会話・詳細を半画面スクロール',
    kbFocusInput: '返事・メッセージ入力欄へ入る',
    kbEnterItem: '項目を開く・選択肢へフォーカスを移す',
    kbLeaveInput: '入力欄からボード操作へ戻る（Alt+q / Ctrl+q も可）',
    kbNewThread: '選択中ボットで新規スレッドを開始（チャット）',
    kbToggleLater: 'あとで / 待ちに戻すを切り替え（対応待ち）',
    kbOpenLink: '関連リンクを新しいタブで開く（対応待ち）',
    kbRefresh: '最新状態に更新',
    kbOpenSettings: '設定を開く',
    kbShowHelp: 'キーボード操作一覧を開く',
    kbBarMove: '移動',
    kbBarBot: 'ボット',
    kbBarInput: '入力',
    kbBarBack: 'ボードへ戻る',
    kbBarScreens: '画面',
    kbBarHelp: 'キー一覧',
    kbCloseSubchat: '選択中のサブチャットを閉じる（チャット）',
    updatingStatus: '更新中',
    closeSubchatTitle: 'スレッドを閉じますか？',
    closeSubchatDesc: '「{title}」を一覧から閉じます。メインの会話には影響しません。',
    closeSubchatConfirm: 'スレッドを閉じる',
    cancelBtn: 'キャンセル',
    voiceStartAria: '音声で入力',
    voiceStopAria: '録音を完了して文字にする',
    voiceTranscribingAria: '音声を文字にしています',
    voiceUnsupported: 'このブラウザでは音声入力を利用できません',
    voiceTranscribeFailed: '音声を文字起こしできませんでした',
    chatSortTitle: 'ボットの並び順',
    chatSortDesc: 'チャット一覧のボットの並べ方です',
    chatSortRecent: '新着順',
    chatSortFrequent: 'よく使う順',
    chatSortFixed: '固定順',
    botOrderTitle: '固定順のボットの並び',
    botOrderDesc: 'つまみをドラッグするか矢印で入れ替えます。対応待ちのボット絞り込みにも使います',
    botOrderHandleAria: '{bot} をドラッグして並び替え',
    botOrderMoveUpAria: '{bot} を上へ移動',
    botOrderMoveDownAria: '{bot} を下へ移動',
    settingsVersion: 'Orca Bot Chat v{version}',
  },
  en: {
    navAria: 'Main navigation',
    tabInbox: 'Needs You',
    tabChats: 'Chats',
    tabUsage: 'Usage',
    inboxListAria: 'Cross-bot Needs You list',
    threadColumnAria: 'Thread and reply',
    inboxTitle: 'Needs You',
    inboxCount: '{count} open · {unread} unread',
    refresh: 'Refresh',
    refreshTooltip: 'Fetch latest items',
    settings: 'Settings',
    settingsTooltip: 'Notifications, language, layout & theme',
    filterAll: 'All',
    filterLater: 'Later',
    filterAnswered: 'Done',
    filterByBotAria: 'Filter by bot',
    offlineHosts: '{hosts} offline',
    retryShort: 'Retry',
    failedBots: 'Could not read {bots}',
    reload: 'Try again',
    loading: 'Loading',
    loadFailedTitle: 'Could not load items',
    connectTitle: 'Connect to your Orca',
    connectDesc: 'With Orca open, run this command once in a terminal, then reload.',
    connectCommand: 'node orca-bot-chat pair',
    inboxBadResponse: 'The server returned an unexpected response',
    listHttpError: 'Could not load items (HTTP {status})',
    checkConnection: 'Check your connection and try again',
    answerSendFailed: 'Could not send the reply to Orca',
    linkOpenLabel: 'Open link',
    pushOffFailed: 'Could not turn off notifications',
    pushKeyFailed: 'Could not get the notification key',
    pushSaveFailed: 'Could not save the notification subscription',
    pushEnabled: 'Notifications are on for this device',
    pushEnableFailed: 'Could not turn on notifications',
    pushTestSent: 'Test notification sent',
    pushSubscriptionExpired: 'The subscription had expired, so notifications are off again. Turn them on again.',
    pushTestFailed: 'Could not send the test notification',
    emptyAnsweredTitle: 'No answered items in this session yet',
    emptyLaterTitle: 'No deferred items',
    emptyPendingWithLater: 'All caught up ({count} saved for later)',
    emptyPending: 'All caught up',
    emptySubLaterHint: 'Deferred questions stay ready in the Later tab whenever you want them',
    emptySubClean: 'Answered items clear immediately and reappear only when a bot asks something new',
    viewLaterCount: 'View Later ({count})',
    checkLatest: 'Check for updates',
    unreadLabel: 'Unread',
    unreadDividerLabel: 'Start of unread messages',
    answeredBadge: 'Sent',
    splitPlaceholder: 'Select an item on the left to review context and reply',
    undo: 'Undo',
    close: 'Close',
    closeNoticeAria: 'Dismiss notification',
    snackLater: 'Moved to Later',
    snackBackToPending: 'Moved back to Needs You',
    snackSentTo: 'Sent reply to {bot}',
    refreshFailed: 'Could not refresh',
    snackLaterFailed: 'Could not move to Later',
    snackBackFailed: 'Could not move back to Needs You',
    snackUnreadFailed: 'Could not mark as unread',
    justSent: 'Sent just now',
    backToList: 'Back to list',
    markUnread: 'Mark unread',
    markUnreadTooltip: 'Mark unread and return to list',
    summaryAndBg: 'Summary & context',
    detailsAndBg: 'Full details & context',
    questionKicker: 'Decision needed',
    sentBadge: 'Sent',
    replyDockAria: 'Reply options',
    sendFailedPrefix: 'Could not send: ',
    sendFailedNetwork: 'Network error',
    sending: 'Sending...',
    sendAllMulti: 'Send all replies ({count})',
    recommended: 'Recommended',
    acknowledgeBtn: 'Acknowledge',
    acknowledgeNote: 'Acknowledged',
    backToQueue: 'Move to active',
    freeNoteAria: 'Add a note or custom reply',
    freeNotePlaceholder: 'Add a note or custom reply',
    sendFreeNoteAria: 'Send custom reply',
    settledCaption: 'This item has been answered and removed from your active queue',
    settingsSubtitle: 'Notifications, language & appearance',
    pushTitle: 'Push notifications',
    pushDescOn: 'Enabled. New questions notify this device even when closed',
    pushDescBlocked: 'Notifications are blocked in your browser site settings',
    pushDescIos: 'On iPad/iPhone, use Share -> Add to Home Screen to receive Web Push',
    pushDescUnsupported: 'Push notifications are not supported in this browser',
    pushDescChecking: 'Checking notification status',
    pushDescOff: 'Notify this device when a bot needs your decision',
    pushTestBtn: 'Send test notification',
    langTitle: 'Language',
    langDesc: 'Switch interface text between Japanese and English',
    langJapanese: 'Japanese',
    langEnglish: 'English',
    openStyleTitle: 'Item open style',
    openStyleDesc: 'Used on portrait phones (wide screens like iPad always use split view)',
    openStyleRoom: 'Full thread',
    openStyleSheet: 'Quick sheet',
    fontSizeTitle: 'Text size',
    fontSizeDesc: 'Adjust text size across lists and chats',
    fontSizeSmall: 'Small',
    fontSizeMedium: 'Medium',
    fontSizeLarge: 'Large',
    subchatLimitTitle: 'Sub-threads shown',
    subchatLimitDesc: 'Number of sub-threads shown per bot before expanding',
    subchatLimit1: '1',
    subchatLimit3: '3',
    subchatLimit5: '5',
    subchatLimitAll: 'All',
    themeTitle: 'Appearance',
    themeDesc: 'Switch between light and dark color themes',
    themeLight: 'Light',
    themeDark: 'Dark',
    chatsTitle: 'Chats',
    chatsBotCount: '{count} bots',
    chatsRefresh: 'Refresh chats',
    chatsFilterAria: 'Filter chats by bot',
    chatsLoadFailed: 'Could not load chats',
    openMainChatFallback: 'Open main chat with {bot}',
    newThread: 'New thread',
    newThreadAria: 'Start new sub-chat with {bot}',
    newThreadDefaultTitle: 'New thread',
    foldSubChats: 'Collapse threads',
    showMoreSubChats: 'Show {count} more threads',
    liveWorking: 'Working',
    refreshThread: 'Refresh thread',
    chatHistoryAria: 'Conversation history',
    emptyThreadHint: 'No messages yet. Say hello to {bot} below.',
    activitySteps: '{count} tool steps',
    queuedBadge: 'Queued',
    sendQueuedNow: 'Send now',
    sendQueuedNowAria: 'Send now: {preview}',
    queuedAttachmentPreview: 'Attachment',
    sendMessageToBotAria: 'Message bot',
    sendMessagePlaceholder: 'Message {bot}…',
    sendMessageBtnAria: 'Send message',
    visualLoadFailed: 'Could not load visual',
    chatSplitPlaceholder: 'Select a bot or thread on the left to view the conversation',
    usageTitle: 'Usage',
    usageProviderCount: '{count} providers',
    usageShowUsedToggle: 'View: Used %',
    usageShowRemToggle: 'View: Left %',
    usageSwitchToUsedAria: 'Switch to used percentage',
    usageSwitchToRemAria: 'Switch to remaining percentage',
    usageRefresh: 'Refresh usage',
    usageLoadFailed: 'Could not load usage',
    usageErrorLogin: 'Log in again',
    usageErrorUnavailable: 'Unable to fetch right now',
    usageUpdatedMinsAgo: '{m}m ago',
    usageEmptyTitle: 'No configured providers found',
    usageEmptySub: 'Automatically detects Orca accounts, OpenKodo, Command Code, OpenDesign & OpenCode Go',
    creditsRemaining: '${rem} left',
    usageDeviceCost: 'This device ${usd}',
    usageDeviceCostNote: 'This device spend from omp logs; usage not recorded in omp is not included.',
    usedSuffix: 'used',
    remSuffix: 'left',
    usageBarAriaUsed: '{pct}% used, {elapsed}% of time elapsed',
    usageBarAriaRemaining: '{pct}% left, {time}% of time remaining',
    noQuotaLimit: 'No window cap',
    usageLimitReached: 'Limit reached',
    resetSoon: 'Resets soon',
    resetMins: '{m}m left',
    resetHoursMins: '{h}h {m}m left',
    resetHours: '{h}h left',
    resetDaysHours: '{d}d {h}h left',
    resetDays: '{d}d left',
    grassTitle: 'Daily Spend',
    grassSubtitle: 'Tap any square to inspect daily USD spend by provider (flat plans shown as API-equivalent)',
    todayLabel: 'Today',
    yesterdayLabel: 'Yesterday',
    days28Label: 'Last 28d',
    noSpendOnDay: 'No recorded spend on this day',
    indexingHint: 'Indexing logs…',
    tapCardDailyHint: 'Today ${today} · Yday ${yesterday}',
    providerDaily7dTitle: 'Last 7 days spend',
    usageIncludeInTotal: 'Include in total',
    unclassifiedProvider: 'Unclassified',
    otherModelsProvider: 'Other models',
    listSeparator: ', ',
    chatMainTab: 'Main',
    chatThreadTabsAria: 'Open threads',
    attachFilesAria: 'Attach images or files',
    pendingAttachmentsAria: 'Staged attachments',
    removeAttachmentAria: 'Remove {name}',
    attachmentTooLarge: '{name} exceeds the 20 MB limit',
    attachmentLimitExceeded: 'You can attach up to 8 files at once',
    shortcutsTitle: 'Keyboard shortcuts',
    shortcutsSubtitle: 'Navigate items and threads with Vim-style keys',
    shortcutsOpenBtn: 'View shortcuts (?)',
    shortcutsGroupNav: 'Navigation',
    shortcutsGroupAct: 'Actions & input',
    kbMoveRow: 'Move down / up (updates right pane)',
    kbMoveEdge: 'Jump to first / last item',
    kbCycleBot: 'Previous / next bot filter',
    kbSwitchTab: 'Switch Needs You / Chats / Usage',
    kbScrollPane: 'Scroll right pane half page',
    kbFocusInput: 'Focus reply or message input',
    kbEnterItem: 'Open item or focus reply choices',
    kbLeaveInput: 'Return from input to board (also Alt+q / Ctrl+q)',
    kbNewThread: 'Start new sub-thread on selected bot (Chats)',
    kbToggleLater: 'Toggle Later on selected item (Needs You)',
    kbOpenLink: 'Open primary context link in new tab',
    kbRefresh: 'Refresh current view',
    kbOpenSettings: 'Open settings',
    kbShowHelp: 'Show keyboard shortcuts',
    kbBarMove: 'move',
    kbBarBot: 'bot',
    kbBarInput: 'input',
    kbBarBack: 'to board',
    kbBarScreens: 'tabs',
    kbBarHelp: 'keys',
    kbCloseSubchat: 'Close selected sub-thread (Chats)',
    updatingStatus: 'Updating',
    closeSubchatTitle: 'Close thread?',
    closeSubchatDesc: 'Close "{title}" from open threads. Your main Home chat stays open.',
    closeSubchatConfirm: 'Close thread',
    cancelBtn: 'Cancel',
    voiceStartAria: 'Voice input',
    voiceStopAria: 'Stop and transcribe',
    voiceTranscribingAria: 'Transcribing audio',
    voiceUnsupported: 'Voice input is not supported in this browser',
    voiceTranscribeFailed: 'Could not transcribe the audio',
    chatSortTitle: 'Bot order',
    chatSortDesc: 'How bots are ordered in the chat list',
    chatSortRecent: 'Recent',
    chatSortFrequent: 'Most used',
    chatSortFixed: 'Fixed',
    botOrderTitle: 'Fixed-order bot positions',
    botOrderDesc: 'Drag the handle or use the arrows to reorder. Also used for the Needs You bot filters',
    botOrderHandleAria: 'Drag {bot} to reorder',
    botOrderMoveUpAria: 'Move {bot} up',
    botOrderMoveDownAria: 'Move {bot} down',
    settingsVersion: 'Orca Bot Chat v{version}',
  },
} as const;

export type MessageKey = keyof typeof DICT.en;

function resolveInitialLocale(): Locale {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const qLang = params.get('lang');
    if (qLang === 'en' || qLang === 'ja') return qLang;
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'ja') return saved;
  }
  return 'en';
}

export function localizeWindowLabel(label: string, locale: Locale): string {
  if (locale !== 'ja') return label;
  return label
    .replaceAll('5h window', '5時間枠')
    .replaceAll('7d window', '7日間枠')
    .replaceAll('30d window', '30日間枠')
    .replaceAll('7d spend', '7日間消費')
    .replaceAll('30d spend', '30日間消費')
    .replaceAll('Usage window', '利用枠')
    .replaceAll('Weekly', '週次枠')
    .replaceAll('Monthly', '月次枠')
    .replaceAll('Limit reached', '利用上限')
    .replaceAll('Cooling down', '枠回復待ち')
    .replaceAll('Cooldown', 'クールダウン');
}

export function localizePlanLabel(plan: string | null, locale: Locale): string | null {
  if (!plan || locale !== 'ja') return plan;
  return plan.replace('/mo', '/月').replace('Monthly plan', '月額プラン');
}

export function localizeNoteLabel(note: string | undefined, locale: Locale): string | undefined {
  if (!note || locale !== 'ja') return note;
  return note
    .replace('Estimated from local execution logs', 'ローカル実行ログから算出したクレジット消費')
    .replace('Rate limit cooldown active', '枠上限クールダウン中')
    .replace('API key configured', 'APIキー設定済み（残量API非公開・稼働可能）');
}

export function withLocaleParam(path: string, locale: Locale): string {
  return `${path}${path.includes('?') ? '&' : '?'}lang=${locale}`;
}

export function localizeAgeLabel(rawLabel: string, locale: Locale): string {
  if (!rawLabel || locale !== 'ja') return rawLabel;
  if (rawLabel === 'Just now') return 'たった今';
  if (rawLabel === 'Yesterday') return '昨日';
  const minM = rawLabel.match(/^(\d+)m ago$/);
  if (minM) return `${minM[1]}分前`;
  const hrM = rawLabel.match(/^(\d+)h ago$/);
  if (hrM) return `${hrM[1]}時間前`;
  const dayM = rawLabel.match(/^(\d+)d ago$/);
  if (dayM) return `${dayM[1]}日前`;
  return rawLabel;
}

export function formatShortDate(dateKey: string, locale: Locale): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!Number.isFinite(m) || !Number.isFinite(d)) return dateKey;
  return locale === 'ja' ? `${m}月${d}日` : `${m}/${d}`;
}

type I18nContextValue = {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({children}: {children: ReactNode}) {
  const [locale, setLocaleState] = useState<Locale>(resolveInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    window.localStorage.setItem(LANG_STORAGE_KEY, next);
    setLocaleState(next);
  }, []);

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>): string => {
      let str: string = DICT[locale][key] ?? DICT.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          str = str.split(`{${k}}`).join(String(v));
        }
      }
      return str;
    },
    [locale],
  );

  const value = useMemo(() => ({locale, setLocale, t}), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      locale: 'en',
      setLocale: () => {},
      t: (key, vars) => {
        let str: string = DICT.en[key] ?? key;
        if (vars) {
          for (const [k, v] of Object.entries(vars)) {
            str = str.split(`{${k}}`).join(String(v));
          }
        }
        return str;
      },
    };
  }
  return ctx;
}
