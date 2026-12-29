import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {BOT_ORDER_KEY} from '../features/inbox/botOrder';
import {resetChatThreadCacheForTests} from '../features/chats/useChatThread';
import {conversationMarker, entryMarker, scheduleMarker} from '../features/shared/viewState';
import {App} from './App';

beforeEach(() => {
  resetChatThreadCacheForTests();
  localStorage.clear();
  window.history.replaceState({}, '', '/?lang=ja');
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Taps right after opening an item are ignored; wait until that window passes. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 450));

const jsonRes = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: {'content-type': 'application/json'},
  });

function captureLinkClicks() {
  const clicks: Array<{href: string; prevented: boolean}> = [];
  const onClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target.closest('a') : null;
    clicks.push({href: target?.getAttribute('href') ?? '', prevented: event.defaultPrevented});
    event.preventDefault();
  };
  document.addEventListener('click', onClick);
  return {clicks, stop: () => document.removeEventListener('click', onClick)};
}

function expectExternalAnchor(link: HTMLElement, href: string) {
  expect(link.getAttribute('href')).toBe(href);
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer');
}

function stubStandaloneMatchMedia(standalone: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: standalone && query === '(display-mode: standalone)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}

function overlayLayerCount(state: unknown): number {
  if (typeof state !== 'object' || state === null || !('__orcaOverlay' in state)) return 0;
  const overlay = state.__orcaOverlay;
  if (typeof overlay !== 'object' || overlay === null || !('layers' in overlay)) return 0;
  return Array.isArray(overlay.layers) ? overlay.layers.length : 0;
}

const SAMPLE_LIVE_PAYLOAD = {
  ok: true,
  mode: 'live',
  bots: {
    Atlas: {
      id: 'Atlas',
      orcaBotId: 'bot-atlas',
      name: 'Atlas',
      role: 'サンプル',
      monogram: 'At',
      toneClass: 'bot-tone-slate',
    },
    Nova: {
      id: 'Nova',
      orcaBotId: 'bot-Nova',
      name: 'Nova',
      role: 'マーケ',
      monogram: 'No',
      toneClass: 'bot-tone-amber',
    },
  },
  items: [
    {
      uid: 'live-529',
      number: 529,
      botId: 'Nova',
      orcaBotId: 'bot-Nova',
      project: 'サンプル製品',
      title: '内容の確認',
      questionId: 'e7801',
      question: 'この内容で進めてよいですか？',
      summary: '要約テキスト',
      fullContext: '詳しい背景テキスト',
      options: [{label: '進める', recommended: true}],
      links: [],
      updatedAtMinutesAgo: 3,
      updatedLabel: '3分前',
      unread: true,
      status: 'needs_you',
    },
    {
      uid: 'live-569',
      number: 569,
      botId: 'Atlas',
      orcaBotId: 'bot-atlas',
      project: 'サンプル製品',
      title: 'ログイン確認',
      questionId: 'e7802',
      question: 'ログインをお願いできますか？',
      summary: 'ログイン確認の要約',
      fullContext: 'ログイン確認の背景',
      options: [{label: 'ログイン完了', recommended: true}],
      links: [],
      updatedAtMinutesAgo: 10,
      updatedLabel: '10分前',
      unread: false,
      status: 'needs_you',
    },
  ],
};

const SAMPLE_BOTS = {
  Atlas: {
    id: 'Atlas',
    orcaBotId: 'bot-atlas',
    name: 'Atlas',
    role: 'サンプル',
    monogram: 'At',
    toneClass: 'bot-tone-slate',
  },
  Nova: {
    id: 'Nova',
    orcaBotId: 'bot-nova',
    name: 'Nova',
    role: 'マーケ',
    monogram: 'No',
    toneClass: 'bot-tone-amber',
  },
  Scout: {
    id: 'Scout',
    orcaBotId: 'bot-scout',
    name: 'Scout',
    role: '開発環境',
    monogram: 'Sc',
    toneClass: 'bot-tone-teal',
  },
};

const sampleInboxItems = Object.keys(SAMPLE_BOTS).map((botId, index) => ({
  uid: `item-${botId}`,
  number: index + 1,
  botId,
  orcaBotId: SAMPLE_BOTS[botId as keyof typeof SAMPLE_BOTS].orcaBotId,
  project: '確認',
  title: '確認',
  questionId: `q-${botId}`,
  question: `${botId}の確認`,
  summary: '要約',
  fullContext: '背景',
  options: [{label: '進める'}],
  links: [],
  updatedAtMinutesAgo: index + 1,
  updatedLabel: `${index + 1}分前`,
  unread: false,
  status: 'needs_you',
}));

type SampleSubChat = {
  sessionId: string;
  title: string;
  isHome: boolean;
  live: 'idle';
  unread: boolean;
  preview: string;
  updatedAtMs: number;
  updatedLabel: string;
};

function sampleChatGroup(
  botId: 'Atlas' | 'Nova' | 'Scout',
  latestAtMs: number,
  subChats: SampleSubChat[] = [],
) {
  const bot = SAMPLE_BOTS[botId];
  return {
    groupKey: `local::bot-${botId.toLowerCase()}`,
    botId,
    orcaBotId: bot.orcaBotId,
    hostId: 'local',
    hostName: 'local',
    bot,
    homeChat: {
      sessionId: `sess-${botId.toLowerCase()}-home`,
      title: 'Home',
      isHome: true,
      live: 'idle',
      unread: false,
      preview: `${botId}の会話`,
      updatedAtMs: latestAtMs,
      updatedLabel: '1分前',
    },
    subChats,
    unreadCount: 0,
    latestAtMs,
  };
}

function makeChatSwipeFetchMock(options: {withVisual?: boolean} = {}) {
  const fetchedUrls: string[] = [];
  const atlasGroup = sampleChatGroup('Atlas', 3000, [
    {
      sessionId: 'sess-atlas-sub-1',
      title: 'サブ1',
      isHome: false,
      live: 'idle',
      unread: false,
      preview: 'サブ1のプレビュー',
      updatedAtMs: 2500,
      updatedLabel: '1分前',
    },
    {
      sessionId: 'sess-atlas-sub-2',
      title: 'サブ2',
      isHome: false,
      live: 'idle',
      unread: true,
      preview: 'サブ2のプレビュー',
      updatedAtMs: 2000,
      updatedLabel: '1分前',
    },
  ]);
  atlasGroup.unreadCount = 1;
  const groups = [atlasGroup, sampleChatGroup('Nova', 1000)];
  const homeText =
    'メインの返答\n\n| 項目 | 値 |\n| --- | --- |\n| A | 1 |\n\n```\nconst x = 1;\n```';
  vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    fetchedUrls.push(url);
    if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
    if (url.includes('/seen') && init?.method === 'POST') return jsonRes({ok: true});
    if (url.includes('/api/chats/sess-atlas-home')) {
      return jsonRes({
        ok: true,
        sessionId: 'sess-atlas-home',
        fence: 1,
        working: false,
        firstUnreadEntryId: null,
        entries: [
          {
            id: 'atlas-home-1',
            kind: 'message',
            role: 'assistant',
            text: homeText,
            visuals: options.withVisual ? [{file: 'chart.html', title: '進捗ビジュアル'}] : [],
          },
        ],
      });
    }
    if (url.includes('/api/chats/sess-atlas-sub-1')) {
      return jsonRes({
        ok: true,
        sessionId: 'sess-atlas-sub-1',
        fence: 2,
        working: false,
        firstUnreadEntryId: null,
        entries: [
          {id: 'atlas-sub1-1', kind: 'message', role: 'assistant', text: 'サブ1の返答', visuals: []},
        ],
      });
    }
    if (url.includes('/api/chats/sess-atlas-sub-2')) {
      return jsonRes({
        ok: true,
        sessionId: 'sess-atlas-sub-2',
        fence: 3,
        working: false,
        firstUnreadEntryId: 'atlas-sub2-new',
        entries: [
          {
            id: 'atlas-sub2-old',
            kind: 'message',
            role: 'assistant',
            text: 'サブ2の既読返答',
            visuals: [],
          },
          {
            id: 'atlas-sub2-new',
            kind: 'message',
            role: 'assistant',
            text: 'サブ2の新着返答',
            visuals: [],
          },
        ],
      });
    }
    if (url.includes('/api/chats/sess-nova-home')) {
      return jsonRes({
        ok: true,
        sessionId: 'sess-nova-home',
        fence: 4,
        working: false,
        firstUnreadEntryId: null,
        entries: [
          {id: 'nova-home-1', kind: 'message', role: 'assistant', text: 'Novaの返答', visuals: []},
        ],
      });
    }
    if (url.includes('/api/chats')) {
      return jsonRes({ok: true, offlineHosts: [], groups});
    }
    return jsonRes({ok: true});
  });
  return {fetchedUrls};
}

describe('Orca Bot Chat UI', () => {
  it('never shows sample data while loading or after an initial failure, and shows real data on retry', async () => {
    let attempt = 0;
    let resolvePending!: (res: Response) => void;

    vi.spyOn(window, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        attempt += 1;
        if (attempt === 1) {
          return new Promise<Response>((resolve) => {
            resolvePending = resolve;
          });
        }
        if (attempt === 2) {
          return Promise.reject(new Error('Network offline'));
        }
        return Promise.resolve(
          new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
            status: 200,
            headers: {'content-type': 'application/json'},
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ok: true}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        }),
      );
    });

    const user = userEvent.setup();
    render(<App />);

    expect(screen.queryByText(/見本です/)).toBeNull();
    expect(screen.queryByText(/Android のログインを、確認ページで/)).toBeNull();
    expect(screen.getByLabelText('読み込み中')).toBeTruthy();

    resolvePending(
      new Response(JSON.stringify({ok: false, error: '一時的な通信エラー'}), {
        status: 502,
        headers: {'content-type': 'application/json'},
      }),
    );

    expect(await screen.findByText('読み込めませんでした')).toBeTruthy();
    expect(screen.queryByText(/見本です/)).toBeNull();

    await user.click(screen.getByRole('button', {name: 'もう一度読み込む'}));
    expect(await screen.findByText('読み込めませんでした')).toBeTruthy();
    expect(screen.queryByText(/見本です/)).toBeNull();

    await user.click(screen.getByRole('button', {name: 'もう一度読み込む'}));
    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
  });

  it('shows a demo mode response (mode: demo) as a normal list', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({...SAMPLE_LIVE_PAYLOAD, mode: 'demo', demo: true});
      }
      return jsonRes({ok: true});
    });

    render(<App />);

    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
  });

  it('sends lang=en in English display (?lang=en) and refetches with lang=ja after switching', async () => {
    window.history.replaceState({}, '', '/?lang=en');
    const listUrls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        listUrls.push(url);
        return jsonRes({...SAMPLE_LIVE_PAYLOAD, mode: 'demo', demo: true});
      }
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
    await waitFor(() =>
      expect(listUrls.some((url) => url.startsWith('./api/inbox') && url.includes('lang=en'))).toBe(
        true,
      ),
    );

    await user.click(screen.getByRole('button', {name: 'Settings'}));
    await user.click(await screen.findByRole('radio', {name: 'Japanese'}));
    await waitFor(() =>
      expect(listUrls.some((url) => url.startsWith('./api/inbox') && url.includes('lang=ja'))).toBe(
        true,
      ),
    );
  });

  it('opens in English on a fresh device with a Japanese browser even without saved settings', async () => {
    window.history.replaceState({}, '', '/');
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('ja-JP');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['ja-JP', 'en-US']);
    const listUrls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        listUrls.push(url);
        return jsonRes(SAMPLE_LIVE_PAYLOAD);
      }
      return jsonRes({ok: true});
    });

    render(<App />);

    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
    expect((await screen.findAllByText('Needs You')).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('対応待ち')).toBeNull();
    expect(listUrls[0]).toBe('./api/inbox?lang=en');
    expect(window.localStorage.getItem('orca-bot-chat:lang')).toBeNull();
  });

  it('opens in English on a fresh device with an English browser', async () => {
    window.history.replaceState({}, '', '/');
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US', 'en']);
    const listUrls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        listUrls.push(url);
        return jsonRes(SAMPLE_LIVE_PAYLOAD);
      }
      return jsonRes({ok: true});
    });

    render(<App />);

    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
    expect((await screen.findAllByText('Needs You')).length).toBeGreaterThanOrEqual(1);
    expect(listUrls[0]).toBe('./api/inbox?lang=en');
  });

  it('opens in English when English was saved on a Japanese browser', async () => {
    window.history.replaceState({}, '', '/');
    window.localStorage.setItem('orca-bot-chat:lang', 'en');
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('ja-JP');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['ja-JP', 'en-US']);
    const listUrls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        listUrls.push(url);
        return jsonRes(SAMPLE_LIVE_PAYLOAD);
      }
      return jsonRes({ok: true});
    });

    render(<App />);

    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
    expect((await screen.findAllByText('Needs You')).length).toBeGreaterThanOrEqual(1);
    expect(listUrls[0]).toBe('./api/inbox?lang=en');
  });

  it('opens in Japanese when Japanese was saved on an English browser', async () => {
    window.history.replaceState({}, '', '/');
    window.localStorage.setItem('orca-bot-chat:lang', 'ja');
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US', 'en']);
    const listUrls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        listUrls.push(url);
        return jsonRes(SAMPLE_LIVE_PAYLOAD);
      }
      return jsonRes({ok: true});
    });

    render(<App />);

    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
    expect(screen.getAllByText('対応待ち').length).toBeGreaterThanOrEqual(1);
    expect(listUrls[0]).toBe('./api/inbox?lang=ja');
  });

  it('migrates old-shape settings on first open and keeps Japanese on an existing device', async () => {
    window.history.replaceState({}, '', '/');
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('ja-JP');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['ja-JP', 'en-US']);
    window.localStorage.setItem('legacy:ui:font-size', 'sm');
    window.localStorage.setItem('legacy:inbox:open-style', 'sheet');
    window.localStorage.setItem('legacy:ui:usage-cache:v2', '{"providers":[],"dailyUsage":null}');
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      return jsonRes({ok: true});
    });

    render(<App />);

    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
    expect(window.localStorage.getItem('orca-bot-chat:font-size')).toBe('sm');
    expect(window.localStorage.getItem('orca-bot-chat:open-style')).toBe('sheet');
    expect(window.localStorage.getItem('orca-bot-chat:usage-cache:v2')).toBe(
      '{"providers":[],"dailyUsage":null}',
    );
    expect(window.localStorage.getItem('orca-bot-chat:lang')).toBe('ja');
    expect(window.localStorage.getItem('legacy:ui:font-size')).toBeNull();
    expect(window.localStorage.getItem('legacy:inbox:open-style')).toBeNull();
    expect(screen.getAllByText('対応待ち').length).toBeGreaterThanOrEqual(1);
  });

  it('keeps English on an existing device with an English browser', async () => {
    window.history.replaceState({}, '', '/');
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
    window.localStorage.setItem('legacy:ui:font-size', 'sm');
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      return jsonRes({ok: true});
    });

    render(<App />);

    expect((await screen.findAllByText('Needs You')).length).toBeGreaterThanOrEqual(1);
    expect(window.localStorage.getItem('orca-bot-chat:lang')).toBe('en');
    expect(window.localStorage.getItem('orca-bot-chat:font-size')).toBe('sm');
    expect(screen.queryByText('対応待ち')).toBeNull();
  });

  it('migrates a saved language from old-shape settings', async () => {
    window.history.replaceState({}, '', '/');
    window.localStorage.setItem('legacy:ui:lang', 'en');
    window.localStorage.setItem('legacy:ui:chat-sort', 'fixed');
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      return jsonRes({ok: true});
    });

    render(<App />);

    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
    expect(window.localStorage.getItem('orca-bot-chat:lang')).toBe('en');
    expect(window.localStorage.getItem('orca-bot-chat:chat-sort')).toBe('fixed');
    expect((await screen.findAllByText('Needs You')).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('対応待ち')).toBeNull();
  });

  it('Before connecting, show exactly one command, then bots after reload', async () => {
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('ja-JP');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['ja-JP', 'en-US']);
    let inboxCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        inboxCalls += 1;
        if (inboxCalls === 1) {
          return jsonRes({
            ok: true,
            mode: 'live',
            needsPairing: true,
            bots: {},
            items: [],
            failedBots: [],
            offlineHosts: [],
          });
        }
        return jsonRes(SAMPLE_LIVE_PAYLOAD);
      }
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);

    const guide = await screen.findByTestId('connect-guide');
    expect(within(guide).getByText('Orca につなぐ')).toBeTruthy();
    expect(within(guide).getByText('node orca-bot-chat pair')).toBeTruthy();
    expect(guide.textContent).not.toMatch(/ENOENT|pairing\.json/);

    await user.click(within(guide).getByRole('button', {name: 'もう一度読み込む'}));
    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
    expect(screen.queryByTestId('connect-guide')).toBeNull();
  });

  it('Connect screen also shows one command in English', async () => {
    window.history.replaceState({}, '', '/?lang=en');
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({
          ok: true,
          mode: 'live',
          needsPairing: true,
          bots: {},
          items: [],
          failedBots: [],
          offlineHosts: [],
        });
      }
      return jsonRes({ok: true});
    });

    render(<App />);

    const guide = await screen.findByTestId('connect-guide');
    expect(within(guide).getByText('Connect to your Orca')).toBeTruthy();
    expect(within(guide).getByText('node orca-bot-chat pair')).toBeTruthy();
    expect(guide.textContent).not.toContain('つなぐ');
  });

  it('renders no Japanese text anywhere when English is active', async () => {
    window.history.replaceState({}, '', '/?lang=en');
    const enBot = {
      id: 'Atlas',
      orcaBotId: 'bot-atlas',
      name: 'Atlas',
      role: 'Planner',
      monogram: 'At',
      toneClass: 'bot-tone-slate',
    };
    const enInbox = {
      ok: true,
      mode: 'demo',
      demo: true,
      bots: {Atlas: enBot},
      items: [
        {
          uid: 'en-1',
          number: 1,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          project: 'Project',
          title: 'Confirm plan',
          questionId: 'q-en-1',
          question: 'Proceed with the plan?',
          summary: 'Summary',
          fullContext: 'Context',
          options: [{label: 'Proceed', recommended: true}],
          links: [],
          updatedAtMinutesAgo: 2,
          updatedLabel: '2m ago',
          unread: false,
          status: 'needs_you',
        },
      ],
    };
    const enChats = {
      ok: true,
      offlineHosts: [],
      groups: [
        {
          groupKey: 'local::bot-atlas',
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          hostId: 'local',
          hostName: 'local',
          bot: enBot,
          homeChat: {
            sessionId: 'sess-atlas-home',
            title: 'Home',
            isHome: true,
            live: 'idle',
            unread: false,
            preview: 'Hello there',
            updatedAtMs: 2000,
            updatedLabel: '1m ago',
          },
          subChats: [],
          unreadCount: 0,
          latestAtMs: 2000,
        },
      ],
    };
    const enUsage = {
      ok: true,
      updatedAt: Date.now(),
      dailyUsage: {
        todayUsd: 1.5,
        yesterdayUsd: 2,
        total28dUsd: 10,
        days: [{date: '2026-12-25', totalUsd: 2, byProvider: {Claude: 2}}],
      },
      providers: [
        {
          id: 'claude',
          name: 'Claude',
          source: 'orca',
          configured: true,
          error: null,
          plan: 'Pro',
          note: null,
          hostName: 'local',
          windows: [{id: '5h', label: '5h window', usedPercent: 20, resetsAt: null, windowMinutes: 300}],
          creditsRemainingUsd: null,
          creditsLimitUsd: null,
          todayUsd: 1.5,
          yesterdayUsd: 2,
        },
      ],
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(enInbox);
      if (url.includes('/api/chats')) return jsonRes(enChats);
      if (url.includes('/api/usage')) return jsonRes(enUsage);
      if (url.includes('/api/push/status')) return jsonRes({subscribed: false});
      return jsonRes({ok: true});
    });
    const hasJapanese = () => /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(document.body.textContent ?? '');
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Proceed with the plan?')).toBeTruthy();
    expect(hasJapanese()).toBe(false);

    await user.click(screen.getByRole('button', {name: 'Chats'}));
    expect(await screen.findByText('Hello there')).toBeTruthy();
    expect(hasJapanese()).toBe(false);

    await user.click(screen.getByRole('button', {name: 'Usage'}));
    expect(await screen.findByRole('article', {name: 'Claude'})).toBeTruthy();
    expect(hasJapanese()).toBe(false);

    await user.click(screen.getByRole('button', {name: 'Settings'}));
    expect(await screen.findByText('Language')).toBeTruthy();
    expect(hasJapanese()).toBe(false);

    await user.click(screen.getByRole('button', {name: 'View shortcuts (?)'}));
    expect(await screen.findByRole('heading', {name: 'Keyboard shortcuts'})).toBeTruthy();
    expect(hasJapanese()).toBe(false);
  });

  it('hides the open-style bar and top tab bar; answering removes the item and shows the Done chip', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      return new Response(JSON.stringify({ok: true, eventId: 'e7900'}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('この内容で進めてよいですか？');

    expect(screen.queryByRole('radiogroup', {name: 'タップ時の開き方'})).toBeNull();
    expect(screen.queryByRole('tab', {name: /対応済み/})).toBeNull();

    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await settle();
    await user.click(await screen.findByRole('button', {name: /進める/}));

    await waitFor(() => {
      expect(screen.queryByText('この内容で進めてよいですか？')).toBeNull();
    });
    expect(screen.getByRole('tab', {name: /対応済み/})).toBeTruthy();
  });

  it('opens the matching item directly for a notification link (?uid=...) and retries with the same requestId', async () => {
    window.history.replaceState({}, '', '/?lang=ja&uid=live-569');

    const sentRequestIds: string[] = [];
    let answerCalls = 0;

    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/answer')) {
        answerCalls += 1;
        const parsed = JSON.parse(String(init?.body ?? '{}')) as {requestId?: string};
        sentRequestIds.push(parsed.requestId ?? '');
        if (answerCalls === 1) {
          return new Response(JSON.stringify({ok: false, error: 'Orca 接続エラー'}), {
            status: 502,
            headers: {'content-type': 'application/json'},
          });
        }
        return new Response(JSON.stringify({ok: true, eventId: 'e7880'}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);

    const answerBtn = await screen.findByRole('button', {name: /ログイン完了/});
    await settle();
    vi.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(9999);

    await user.click(answerBtn);
    expect(await screen.findByText(/送れませんでした: Orca 接続エラー/)).toBeTruthy();

    await user.click(screen.getByRole('button', {name: /ログイン完了/}));
    await waitFor(() => {
      expect(sentRequestIds).toHaveLength(2);
    });
    expect(sentRequestIds[0]).toBeTruthy();
    expect(sentRequestIds[1]).toBe(sentRequestIds[0]);
  });

  it('shows failed bot names and a Try again button when only some bots fail to load', async () => {
    let inboxCall = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        inboxCall += 1;
        if (inboxCall === 1) {
          return new Response(
            JSON.stringify({
              ...SAMPLE_LIVE_PAYLOAD,
              items: SAMPLE_LIVE_PAYLOAD.items.filter((i) => i.botId === 'Atlas'),
              failedBots: ['Nova'],
            }),
            {status: 200, headers: {'content-type': 'application/json'}},
          );
        }
        return new Response(
          JSON.stringify({
            ...SAMPLE_LIVE_PAYLOAD,
            failedBots: [],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Nova の分を読めませんでした')).toBeTruthy();
    expect(screen.getByText('ログインをお願いできますか？')).toBeTruthy();

    await user.click(screen.getByRole('button', {name: 'もう一度読み込む'}));
    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
    expect(screen.queryByText('Nova の分を読めませんでした')).toBeNull();
  });

  it('turns on Web Push notifications and sends a test notification from Settings', async () => {
    const p256dh = new Uint8Array(65).fill(4);
    const auth = new Uint8Array(16).fill(7);
    const fakeSub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/test-sub-1',
      getKey: (name: string) => (name === 'p256dh' ? p256dh.buffer : auth.buffer),
      unsubscribe: vi.fn().mockResolvedValue(true),
    };
    const subscribeMock = vi.fn().mockResolvedValue(fakeSub);
    let currentSub: typeof fakeSub | null = null;

    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: {
        permission: 'default',
        requestPermission: vi.fn().mockImplementation(async () => {
          (window.Notification as {permission: string}).permission = 'granted';
          return 'granted';
        }),
      },
    });
    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: function PushManager() {},
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: vi.fn().mockResolvedValue({}),
        ready: Promise.resolve({
          pushManager: {
            getSubscription: vi.fn().mockImplementation(async () => currentSub),
            subscribe: vi.fn().mockImplementation(async (opts) => {
              currentSub = await subscribeMock(opts);
              return currentSub;
            }),
          },
        }),
      },
    });

    const vapidPub = btoa(String.fromCharCode(...new Uint8Array(65).fill(4)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const calls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/push/config')) {
        return new Response(JSON.stringify({ok: true, publicKey: vapidPub}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/push/status')) {
        return new Response(JSON.stringify({ok: true, subscribed: Boolean(currentSub)}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: '設定'}));

    const toggle = await screen.findByRole('switch', {name: '新しい対応待ちの通知'});
    await user.click(toggle);

    await waitFor(() => {
      expect(calls.some((u) => u.includes('/api/push/subscribe'))).toBe(true);
    });

    const testBtn = await screen.findByRole('button', {name: 'テスト通知を送る'});
    await user.click(testBtn);

    await waitFor(() => {
      expect(calls.some((u) => u.includes('/api/push/test'))).toBe(true);
    });
  });

  it('Later defers without replying, moves to the Later tab, and can move back to active', async () => {
    const calledUrls: string[] = [];
    const laterBodies: Array<{deferred?: boolean; questionKey?: string}> = [];

    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.includes('/api/inbox')) {
        return new Response(
          JSON.stringify({
            ...SAMPLE_LIVE_PAYLOAD,
            bots: {
              ...SAMPLE_LIVE_PAYLOAD.bots,
              Atlas: {...SAMPLE_LIVE_PAYLOAD.bots.Atlas, avatarUrl: './api/bots/Atlas/avatar?rev=1'},
              Nova: {...SAMPLE_LIVE_PAYLOAD.bots.Nova, avatarUrl: './api/bots/Nova/avatar?rev=2'},
            },
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/later')) {
        laterBodies.push(JSON.parse(String(init?.body ?? '{}')));
        return new Response(JSON.stringify({ok: true}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('この内容で進めてよいですか？');

    const imgs = document.querySelectorAll('img[src*="api/bots/"]');
    expect(imgs.length).toBeGreaterThan(0);

    await user.click(screen.getByText('この内容で進めてよいですか？'));
    const laterBtn = await screen.findByRole('button', {name: 'あとで'});
    await settle();
    await user.click(laterBtn);

    await waitFor(() => {
      expect(screen.queryByText('この内容で進めてよいですか？')).toBeNull();
    });
    expect(calledUrls.some((u) => u.includes('/answer'))).toBe(false);
    expect(laterBodies[0]).toMatchObject({deferred: true});

    const laterTab = screen.getByRole('tab', {name: /あとで/});
    await user.click(laterTab);
    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();

    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await settle();
    await user.click(await screen.findByRole('button', {name: '待ちに戻す'}));

    await user.click(screen.getByRole('tab', {name: /すべて/}));
    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
    expect(laterBodies[1]).toMatchObject({deferred: false});
  });

  it('retries Later after a transient failure and stays off the active list after returning', async () => {
    const deferred = new Set<string>();
    let laterCalls = 0;
    let inboxCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        inboxCalls += 1;
        return jsonRes({
          ...SAMPLE_LIVE_PAYLOAD,
          items: SAMPLE_LIVE_PAYLOAD.items.map((item) => ({
            ...item,
            othersEventNum: 100 + item.number,
            deferred: deferred.has(item.uid),
          })),
        });
      }
      if (url.includes('/later') && init?.method === 'POST') {
        laterCalls += 1;
        if (laterCalls === 1) return new Response('unavailable', {status: 503});
        const uid = decodeURIComponent(url.split('/api/items/')[1]?.split('/later')[0] ?? '');
        const body = JSON.parse(String(init.body ?? '{}')) as {deferred?: boolean};
        if (body.deferred) deferred.add(uid);
        else deferred.delete(uid);
        return jsonRes({ok: true});
      }
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await settle();
    await user.click(await screen.findByRole('button', {name: 'あとで'}));
    await waitFor(() => expect(laterCalls).toBe(2), {timeout: 1500});
    const inboxBeforeReturn = inboxCalls;
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(inboxCalls).toBeGreaterThan(inboxBeforeReturn));
    expect(screen.queryByText('この内容で進めてよいですか？')).toBeNull();
    const laterTab = screen.getByRole('tab', {name: /あとで/});
    expect(laterTab.textContent).toContain('1');
    await user.click(laterTab);
    expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
  });

  it('retries mark-seen for an unread item after a transient failure and keeps it read', async () => {
    let markCalls = 0;
    let seenOnServer = false;
    let inboxCalls = 0;
    const base = SAMPLE_LIVE_PAYLOAD.items[0]!;
    const other = SAMPLE_LIVE_PAYLOAD.items[1]!;
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        inboxCalls += 1;
        return jsonRes({
          ...SAMPLE_LIVE_PAYLOAD,
          items: [
            {...base, unread: !seenOnServer, othersEventNum: 101},
            {...other, unread: false, othersEventNum: 102},
          ],
        });
      }
      if (url.includes('/mark') && init?.method === 'POST') {
        markCalls += 1;
        if (markCalls === 1) return new Response('unavailable', {status: 503});
        seenOnServer = true;
        return jsonRes({ok: true});
      }
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await waitFor(() => expect(document.title).toBe('(1) Orca Bot Chat'));
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await waitFor(() => expect(markCalls).toBe(2), {timeout: 1500});
    const inboxBeforeReturn = inboxCalls;
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(inboxCalls).toBeGreaterThan(inboxBeforeReturn));
    await waitFor(() => expect(document.title).toBe('Orca Bot Chat'));
  });

  it('keeps an opened item read and silent when mark-seen keeps failing, then retries once when its host is back', async () => {
    let markSeenCalls = 0;
    let seenOnServer = false;
    let failSeen = true;
    let hostOffline = true;
    let inboxCalls = 0;
    const base = SAMPLE_LIVE_PAYLOAD.items[0]!;
    const other = SAMPLE_LIVE_PAYLOAD.items[1]!;
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        inboxCalls += 1;
        return jsonRes({
          ...SAMPLE_LIVE_PAYLOAD,
          offlineHosts: hostOffline ? ['work-laptop'] : [],
          items: [
            {
              ...base,
              hostId: 'work-laptop',
              hostName: 'work-laptop',
              unread: !seenOnServer,
              othersEventNum: 101,
            },
            {...other, unread: false, othersEventNum: 102},
          ],
        });
      }
      if (url.includes('/mark') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body ?? '{}')) as {seen?: number; unread?: number};
        if (body.seen !== undefined) {
          markSeenCalls += 1;
          if (failSeen) return new Response('unavailable', {status: 503});
          seenOnServer = true;
        }
        return jsonRes({ok: true});
      }
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await waitFor(() => expect(document.title).toBe('(1) Orca Bot Chat'));
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await waitFor(() => expect(markSeenCalls).toBe(3), {timeout: 4000});
    await waitFor(() => expect(inboxCalls).toBeGreaterThanOrEqual(2));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(markSeenCalls).toBe(3);
    expect(document.querySelector('.undo-snackbar')).toBeNull();
    expect(document.title).toBe('Orca Bot Chat');

    hostOffline = false;
    failSeen = false;
    const inboxBeforeReturn = inboxCalls;
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(markSeenCalls).toBe(4), {timeout: 2000});
    expect(seenOnServer).toBe(true);
    await waitFor(() => expect(inboxCalls).toBe(inboxBeforeReturn + 1));
    await waitFor(() => expect(document.title).toBe('Orca Bot Chat'));

    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(inboxCalls).toBeGreaterThan(inboxBeforeReturn + 1));
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(markSeenCalls).toBe(4);
  });

  it('shows an item unread when a newer reply arrives while mark-seen is pending', async () => {
    let markCalls = 0;
    let inboxCalls = 0;
    let eventNum = 101;
    let hostOffline = true;
    const base = SAMPLE_LIVE_PAYLOAD.items[0]!;
    const other = SAMPLE_LIVE_PAYLOAD.items[1]!;
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        inboxCalls += 1;
        return jsonRes({
          ...SAMPLE_LIVE_PAYLOAD,
          offlineHosts: hostOffline ? ['work-laptop'] : [],
          items: [
            {
              ...base,
              hostId: 'work-laptop',
              hostName: 'work-laptop',
              unread: true,
              othersEventNum: eventNum,
            },
            {...other, unread: false, othersEventNum: 102},
          ],
        });
      }
      if (url.includes('/mark') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body ?? '{}')) as {seen?: number; unread?: number};
        if (body.seen !== undefined) {
          markCalls += 1;
          return new Response('unavailable', {status: 503});
        }
        return jsonRes({ok: true});
      }
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await waitFor(() => expect(markCalls).toBe(3), {timeout: 4000});
    await waitFor(() => expect(inboxCalls).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(document.title).toBe('Orca Bot Chat'));
    expect(document.querySelector('.undo-snackbar')).toBeNull();

    eventNum = 202;
    hostOffline = false;
    const inboxBeforeReturn = inboxCalls;
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(inboxCalls).toBeGreaterThan(inboxBeforeReturn));
    await waitFor(() => expect(document.title).toBe('(1) Orca Bot Chat'));
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(markCalls).toBe(3);
  });

  it('clears a pending seen mark when the item is marked unread', async () => {
    let seenCalls = 0;
    let unreadCalls = 0;
    let inboxCalls = 0;
    let hostOffline = true;
    const base = SAMPLE_LIVE_PAYLOAD.items[0]!;
    const other = SAMPLE_LIVE_PAYLOAD.items[1]!;
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        inboxCalls += 1;
        return jsonRes({
          ...SAMPLE_LIVE_PAYLOAD,
          offlineHosts: hostOffline ? ['work-laptop'] : [],
          items: [
            {
              ...base,
              hostId: 'work-laptop',
              hostName: 'work-laptop',
              unread: true,
              othersEventNum: 101,
            },
            {...other, unread: false, othersEventNum: 102},
          ],
        });
      }
      if (url.includes('/mark') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body ?? '{}')) as {seen?: number; unread?: number};
        if (body.seen !== undefined) {
          seenCalls += 1;
          return new Response('unavailable', {status: 503});
        }
        if (body.unread !== undefined) {
          unreadCalls += 1;
        }
        return jsonRes({ok: true});
      }
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await waitFor(() => expect(seenCalls).toBe(3), {timeout: 4000});
    await waitFor(() => expect(inboxCalls).toBeGreaterThanOrEqual(2));
    await user.click(await screen.findByRole('button', {name: '未読に戻す'}));
    await waitFor(() => expect(unreadCalls).toBe(1));

    hostOffline = false;
    const inboxBeforeReturn = inboxCalls;
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(inboxCalls).toBeGreaterThan(inboxBeforeReturn));
    await waitFor(() => expect(document.title).toBe('(1) Orca Bot Chat'));
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(seenCalls).toBe(3);
  });

  it('retries mark-seen for an unread chat after a transient failure and keeps it read after tab return', async () => {
    let seenCalls = 0;
    let seenOnServer = false;
    let chatsCalls = 0;
    const makeGroups = () => {
      const atlas = sampleChatGroup('Atlas', 3000);
      atlas.homeChat.unread = !seenOnServer;
      atlas.unreadCount = seenOnServer ? 0 : 1;
      return [atlas];
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/seen') && init?.method === 'POST') {
        seenCalls += 1;
        if (seenCalls === 1) return new Response('unavailable', {status: 503});
        seenOnServer = true;
        return jsonRes({ok: true});
      }
      if (url.includes('/api/chats/sess-atlas-home')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-atlas-home',
          fence: 1,
          working: false,
          firstUnreadEntryId: null,
          entries: [
            {id: 'atlas-home-1', kind: 'message', role: 'assistant', text: '既読の返答', visuals: []},
          ],
        });
      }
      if (url.includes('/api/chats')) {
        chatsCalls += 1;
        return jsonRes({ok: true, offlineHosts: [], groups: makeGroups()});
      }
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await screen.findByRole('heading', {name: 'チャット'});
    const row = await waitFor(() => {
      const el = document.querySelector<HTMLButtonElement>('[data-session-id="sess-atlas-home"]');
      expect(el).toBeTruthy();
      return el!;
    });
    expect(row.className).toContain('talk-row-unread');
    await user.click(row);
    await screen.findByText('既読の返答');
    await waitFor(() => expect(seenCalls).toBe(2), {timeout: 1500});
    await user.click(screen.getByRole('button', {name: '一覧へ戻る'}));
    await screen.findByRole('heading', {name: 'チャット'});
    const chatsBeforeReturn = chatsCalls;
    await user.click(screen.getByRole('button', {name: /対応待ち/}));
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await waitFor(() => expect(chatsCalls).toBeGreaterThan(chatsBeforeReturn));
    await waitFor(() => {
      const nextRow = document.querySelector<HTMLButtonElement>('[data-session-id="sess-atlas-home"]');
      expect(nextRow?.className ?? '').not.toContain('talk-row-unread');
    });
  });

  it('keeps the visible Needs You list on refresh failure and reports that refresh failed', async () => {
    let inboxCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        inboxCalls += 1;
        if (inboxCalls === 1) return jsonRes(SAMPLE_LIVE_PAYLOAD);
        return new Response('unavailable', {status: 503});
      }
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: '更新'}));
    await waitFor(() => expect(inboxCalls).toBe(2));
    expect(screen.getByText('この内容で進めてよいですか？')).toBeTruthy();
    expect(screen.queryByText('読み込めませんでした')).toBeNull();
    expect(await screen.findByText('更新できませんでした')).toBeTruthy();
  });

  it('Undo during a Later retry prevents the old retry from overwriting the server', async () => {
    const deferred = new Set<string>();
    let laterCalls = 0;
    let inboxCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        inboxCalls += 1;
        return jsonRes({
          ...SAMPLE_LIVE_PAYLOAD,
          items: SAMPLE_LIVE_PAYLOAD.items.map((item) => ({
            ...item,
            othersEventNum: 100 + item.number,
            deferred: deferred.has(item.uid),
          })),
        });
      }
      if (url.includes('/later') && init?.method === 'POST') {
        laterCalls += 1;
        if (laterCalls === 1) return new Response('unavailable', {status: 503});
        const uid = decodeURIComponent(url.split('/api/items/')[1]?.split('/later')[0] ?? '');
        const body = JSON.parse(String(init.body ?? '{}')) as {deferred?: boolean};
        if (body.deferred) deferred.add(uid);
        else deferred.delete(uid);
        return jsonRes({ok: true});
      }
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await settle();
    await user.click(await screen.findByRole('button', {name: 'あとで'}));
    await user.click(await screen.findByRole('button', {name: '元に戻す'}));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(laterCalls).toBe(2);
    expect(deferred.size).toBe(0);

    const inboxBeforeReturn = inboxCalls;
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(inboxCalls).toBeGreaterThan(inboxBeforeReturn));
    expect(screen.getByText('この内容で進めてよいですか？')).toBeTruthy();
  });

  it('Mark unread during a seen retry prevents the old seen retry from clearing unread', async () => {
    let unreadOnServer = true;
    const markCalls: Array<{seen?: number; unread?: number}> = [];
    let inboxCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        inboxCalls += 1;
        return jsonRes({
          ...SAMPLE_LIVE_PAYLOAD,
          items: SAMPLE_LIVE_PAYLOAD.items.map((item) => ({
            ...item,
            othersEventNum: 100 + item.number,
            unread: item.uid === 'live-529' ? unreadOnServer : item.unread,
          })),
        });
      }
      if (url.includes('/mark') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body ?? '{}')) as {seen?: number; unread?: number};
        markCalls.push(body);
        if (body.unread !== undefined) {
          unreadOnServer = true;
          return jsonRes({ok: true});
        }
        if (body.seen !== undefined) {
          if (markCalls.length === 1) return new Response('unavailable', {status: 503});
          unreadOnServer = false;
          return jsonRes({ok: true});
        }
      }
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    expect(document.title).toContain('(1)');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await user.click(await screen.findByRole('button', {name: '未読に戻す'}));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(markCalls).toHaveLength(2);
    expect(unreadOnServer).toBe(true);

    const inboxBeforeReturn = inboxCalls;
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(inboxCalls).toBeGreaterThan(inboxBeforeReturn));
    expect(document.title).toContain('(1)');
  });

  it('swiping the home list left or right moves between bot tabs', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const {fireEvent} = await import('@testing-library/react');
    render(<App />);

    await screen.findByText('この内容で進めてよいですか？');
    expect(screen.getByText('ログインをお願いできますか？')).toBeTruthy();

    const swipeSurface = screen.getByTestId('inbox-swipe-surface');

    fireEvent.pointerDown(swipeSurface, {pointerId: 1, clientX: 280, clientY: 220});
    fireEvent.pointerMove(swipeSurface, {pointerId: 1, clientX: 140, clientY: 224});
    fireEvent.pointerUp(swipeSurface, {pointerId: 1, clientX: 140, clientY: 224});

    await waitFor(() => {
      expect(screen.getByRole('tab', {name: /Atlas/}).getAttribute('aria-selected')).toBe('true');
      expect(screen.queryByText('この内容で進めてよいですか？')).toBeNull();
    });
    expect(screen.getByText('ログインをお願いできますか？')).toBeTruthy();

    fireEvent.pointerDown(swipeSurface, {pointerId: 2, clientX: 280, clientY: 220});
    fireEvent.pointerMove(swipeSurface, {pointerId: 2, clientX: 140, clientY: 222});
    fireEvent.pointerUp(swipeSurface, {pointerId: 2, clientX: 140, clientY: 222});

    await waitFor(() => {
      expect(screen.getByRole('tab', {name: /Nova/}).getAttribute('aria-selected')).toBe('true');
    });
    expect(screen.getByText('この内容で進めてよいですか？')).toBeTruthy();

    fireEvent.pointerDown(swipeSurface, {pointerId: 3, clientX: 90, clientY: 220});
    fireEvent.pointerMove(swipeSurface, {pointerId: 3, clientX: 240, clientY: 222});
    fireEvent.pointerUp(swipeSurface, {pointerId: 3, clientX: 240, clientY: 222});

    await waitFor(() => {
      expect(screen.getByRole('tab', {name: /Atlas/}).getAttribute('aria-selected')).toBe('true');
    });
  });

  it('wide layouts always use split view even with Quick sheet and auto-open the next item after answering', async () => {
    localStorage.setItem('orca-bot-chat:open-style', 'sheet');
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('min-width: 768px'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    try {
      vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/api/inbox')) {
          return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
            status: 200,
            headers: {'content-type': 'application/json'},
          });
        }
        return new Response(JSON.stringify({ok: true, eventId: 'e7910'}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      });

      const user = userEvent.setup();
      render(<App />);

      expect(await screen.findByRole('button', {name: /進める/})).toBeTruthy();
      expect(screen.getByLabelText('ボット横断の対応待ち一覧')).toBeTruthy();
      expect(screen.getByLabelText('トークと回答')).toBeTruthy();

      await settle();
      await user.click(screen.getByRole('button', {name: /進める/}));

      expect(await screen.findByRole('button', {name: /ログイン完了/})).toBeTruthy();
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: origMatchMedia,
      });
    }
  });

  describe('Prevents wrong replies', () => {
    const origMatchMedia = window.matchMedia;
    let livePayload: Record<string, unknown> = SAMPLE_LIVE_PAYLOAD;
    let answeredUids: string[] = [];
    let answeredTexts: string[] = [];

    beforeEach(() => {
      livePayload = SAMPLE_LIVE_PAYLOAD;
      answeredUids = [];
      answeredTexts = [];
      vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        const answered = url.match(/\/api\/items\/([^/]+)\/answer/);
        if (answered) {
          answeredUids.push(answered[1]);
          answeredTexts.push((JSON.parse(String(init?.body)) as {text: string}).text);
        }
        return new Response(
          JSON.stringify(url.includes('/api/inbox') ? livePayload : {ok: true, eventId: 'e7920'}),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      });
    });

    afterEach(() => {
      Object.defineProperty(window, 'matchMedia', {configurable: true, value: origMatchMedia});
    });

    const useSplitView = () => {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: (query: string) => ({
          matches: query.includes('min-width: 768px'),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }),
      });
    };

    it('a new question arriving while reading in split view does not replace the right item or draft', async () => {
      useSplitView();
      const user = userEvent.setup();
      render(<App />);

      expect(await screen.findByRole('button', {name: /進める/})).toBeTruthy();
      await user.type(screen.getByLabelText('ひとこと添える・自由入力'), '書きかけ');

      const [first] = SAMPLE_LIVE_PAYLOAD.items;
      livePayload = {
        ...SAMPLE_LIVE_PAYLOAD,
        items: [
          {
            ...first,
            uid: 'live-600',
            number: 600,
            questionId: 'e7930',
            question: '公開してよいですか？',
            options: [{label: '公開する', recommended: true}],
            updatedAtMinutesAgo: 0,
          },
          ...SAMPLE_LIVE_PAYLOAD.items,
        ],
      };
      document.dispatchEvent(new Event('visibilitychange'));

      expect((await screen.findAllByText('公開してよいですか？')).length).toBe(1);
      expect(screen.queryByRole('button', {name: /公開する/})).toBeNull();
      expect(screen.getByLabelText('ひとこと添える・自由入力').textContent).toBe('書きかけ');
    });

    it('after answering moves to the next item, an immediate second tap does not send until it settles', async () => {
      useSplitView();
      const user = userEvent.setup();
      render(<App />);

      await screen.findByRole('button', {name: /進める/});
      await settle();
      await user.click(screen.getByRole('button', {name: /進める/}));
      await user.click(await screen.findByRole('button', {name: /ログイン完了/}));
      await settle();
      expect(answeredUids).toEqual(['live-529']);

      await user.click(screen.getByRole('button', {name: /ログイン完了/}));
      await waitFor(() => expect(answeredUids).toEqual(['live-529', 'live-569']));
    });

    it('does not send an answer picked for the previous question if the open item question changes', async () => {
      const withDecisions = (questionId: string, suffix: string) => ({
        ...SAMPLE_LIVE_PAYLOAD,
        items: [
          {
            ...SAMPLE_LIVE_PAYLOAD.items[0],
            questionId,
            decisions: ['見た目', '公開'].map((name) => ({
              question: `${name}${suffix}`,
              options: [{label: `${name}${suffix}に同意`, recommended: true}],
            })),
          },
        ],
      });
      useSplitView();
      livePayload = withDecisions('e7940', '1');
      const user = userEvent.setup();
      render(<App />);
      await screen.findByRole('button', {name: /見た目1に同意/});
      await settle();

      livePayload = withDecisions('e7941', '2');
      document.dispatchEvent(new Event('visibilitychange'));
      await screen.findByRole('button', {name: /見た目2に同意/});
      await settle();
      await user.click(screen.getByRole('button', {name: /まとめて返事を送る/}));

      await waitFor(() =>
        expect(answeredTexts).toEqual(['見た目2 → 見た目2に同意\n公開2 → 公開2に同意']),
      );
    });

    it('double-tapping a row on mobile does not send a choice right after opening', async () => {
      const user = userEvent.setup();
      render(<App />);

      await user.click(await screen.findByText('この内容で進めてよいですか？'));
      await user.click(await screen.findByRole('button', {name: /進める/}));
      await settle();
      expect(answeredUids).toEqual([]);
    });
  });

  it('sends hostId when answering an item on work-laptop and shows sleeping hosts quietly', async () => {
    let sentBody: Record<string, unknown> | null = null;
    const listUrls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        listUrls.push(url);
        return new Response(
          JSON.stringify({
            ok: true,
            mode: 'live',
            offlineHosts: ['spare-laptop'],
            bots: {
              Juno: {
                id: 'Juno',
                orcaBotId: 'bot-juno',
                hostId: 'work-laptop',
                hostName: 'work-laptop',
                name: 'Juno',
                role: '案件進行',
                monogram: 'Ju',
                toneClass: 'bot-tone-slate',
              },
            },
            items: [
              {
                uid: 'remote-101',
                number: 101,
                botId: 'Juno',
                orcaBotId: 'bot-juno',
                hostId: 'work-laptop',
                hostName: 'work-laptop',
                project: 'work-laptop · 定例確認',
                title: '仕様確認',
                questionId: 'e101',
                question: 'この方針で進めてよいですか？',
                summary: '要約',
                fullContext: '背景',
                options: [{label: '進める', recommended: true}],
                links: [],
                updatedAtMinutesAgo: 2,
                updatedLabel: '2分前',
                unread: true,
                status: 'needs_you',
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/answer')) {
        sentBody = JSON.parse(String(init?.body ?? '{}'));
        return new Response(JSON.stringify({ok: true, eventId: 'e202'}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/spare-laptop はオフラインです/)).toBeTruthy();
    await user.click(screen.getByRole('button', {name: '再試行'}));
    await waitFor(() =>
      expect(listUrls).toEqual(['./api/inbox?lang=ja', './api/inbox?fresh=1&lang=ja']),
    );
    await user.click(screen.getByText('この方針で進めてよいですか？'));
    await settle();
    await user.click(await screen.findByRole('button', {name: /進める/}));

    await waitFor(() => {
      expect(sentBody).not.toBeNull();
    });
    expect(sentBody).toMatchObject({
      hostId: 'work-laptop',
      orcaBotId: 'bot-juno',
      itemNumber: 101,
    });
  });

  it('refetches instead of reverting to unanswered if a reply is sent while the list is loading', async () => {
    let releaseOldList!: () => void;
    let listRequests = 0;
    const listOf = (items: typeof SAMPLE_LIVE_PAYLOAD.items) =>
      new Response(JSON.stringify({...SAMPLE_LIVE_PAYLOAD, items}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    vi.spyOn(window, 'fetch').mockImplementation((input) => {
      if (!String(input).includes('/api/inbox')) {
        return Promise.resolve(
          new Response(JSON.stringify({ok: true}), {
            status: 200,
            headers: {'content-type': 'application/json'},
          }),
        );
      }
      listRequests += 1;
      if (listRequests === 1) return Promise.resolve(listOf(SAMPLE_LIVE_PAYLOAD.items));
      if (listRequests === 2) {
        return new Promise<Response>((resolve) => {
          releaseOldList = () => resolve(listOf(SAMPLE_LIVE_PAYLOAD.items));
        });
      }
      return Promise.resolve(listOf(SAMPLE_LIVE_PAYLOAD.items.slice(1)));
    });

    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByText('この内容で進めてよいですか？'));
    await settle();
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(listRequests).toBe(2));

    await user.click(screen.getByRole('button', {name: /進める/}));
    await screen.findByText('Nova に返事を送りました');
    releaseOldList();
    await settle();

    expect(screen.queryByText('この内容で進めてよいですか？')).toBeNull();
    expect(listRequests).toBe(3);
  });

  it('list follows the finger during horizontal drag and tab switches slide panels with overlap', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const {fireEvent} = await import('@testing-library/react');
    render(<App />);

    const novaRowText = await screen.findByText('この内容で進めてよいですか？');
    const swipeSurface = screen.getByTestId('inbox-swipe-surface');

    fireEvent.pointerDown(swipeSurface, {pointerId: 10, clientX: 260, clientY: 200});
    fireEvent.pointerMove(swipeSurface, {pointerId: 10, clientX: 180, clientY: 202});

    const draggingPanel = swipeSurface.querySelector('.list-tab-panel') as HTMLElement | null;
    expect(draggingPanel?.style.transform).toMatch(/translate(?:X|3d)\(-[1-9]/);

    fireEvent.pointerMove(swipeSurface, {pointerId: 10, clientX: 236, clientY: 202});
    fireEvent.pointerUp(swipeSurface, {pointerId: 10, clientX: 236, clientY: 202});
    fireEvent.click(novaRowText);

    expect(screen.getByRole('tab', {name: /すべて/}).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByLabelText('トークと回答')).toBeNull();

    fireEvent.pointerDown(swipeSurface, {pointerId: 11, clientX: 280, clientY: 200});
    fireEvent.pointerMove(swipeSurface, {pointerId: 11, clientX: 140, clientY: 203});
    fireEvent.pointerUp(swipeSurface, {pointerId: 11, clientX: 140, clientY: 203});

    expect(screen.getByRole('tab', {name: /Atlas/}).getAttribute('aria-selected')).toBe('true');
    expect( swipeSurface.querySelectorAll('.list-tab-panel').length ).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('この内容で進めてよいですか？')).not.toBeNull();

    await waitFor(() => {
      expect(screen.queryByText('この内容で進めてよいですか？')).toBeNull();
      expect(swipeSurface.querySelectorAll('.list-tab-panel').length).toBe(1);
    });
  });

  it('remembers viewed positions per tab; adjacent tabs start at top and reopened items restore position', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const {fireEvent} = await import('@testing-library/react');
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    const surface = () => screen.getByTestId('inbox-swipe-surface');
    const panels = () => [...surface().querySelectorAll<HTMLElement>('.list-tab-panel')];
    const scrollList = (top: number) => {
      const panel = panels()[0]!;
      panel.scrollTop = top;
      fireEvent.scroll(panel);
    };
    const swipe = (pointerId: number, fromX: number, toX: number) => {
      fireEvent.pointerDown(surface(), {pointerId, clientX: fromX, clientY: 200});
      fireEvent.pointerMove(surface(), {pointerId, clientX: toX, clientY: 202});
    };

    scrollList(420);
    swipe(21, 280, 140);
    expect(surface().querySelector<HTMLElement>('.list-tab-peek')?.scrollTop).toBe(0);
    fireEvent.pointerUp(surface(), {pointerId: 21, clientX: 140, clientY: 202});
    expect(panels().map((panel) => panel.scrollTop).sort((a, b) => a - b)).toEqual([0, 420]);
    await waitFor(() => expect(panels().length).toBe(1));

    swipe(22, 90, 240);
    expect(surface().querySelector<HTMLElement>('.list-tab-peek')?.scrollTop).toBe(420);
    fireEvent.pointerUp(surface(), {pointerId: 22, clientX: 240, clientY: 202});
    await waitFor(() => expect(panels().map((panel) => panel.scrollTop)).toEqual([420]));

    await settle();
    await userEvent.click(screen.getByText('ログインをお願いできますか？'));
    await userEvent.click(await screen.findByRole('button', {name: '一覧へ戻る'}));
    await waitFor(() => expect(panels().map((panel) => panel.scrollTop)).toEqual([420]));
  });

  it('footer 3 tabs switch Needs You/Chats/Usage and cover threads, new thread, HTML, and provider percentage', async () => {
    const sentMessages: Array<{url: string; body: Record<string, unknown>}> = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats/new')) {
        return new Response(JSON.stringify({ok: true, sessionId: 'sess-new-1'}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats/sess-home/visual')) {
        return new Response(JSON.stringify({ok: true, html: '<!doctype html><p>図表OK</p>'}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats/sess-home/send')) {
        sentMessages.push({url, body: JSON.parse(String(init?.body ?? '{}'))});
        return new Response(JSON.stringify({ok: true}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats/sess-')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionId: 'sess-home',
            fence: 'f1',
            working: false,
            entries: [
              {id: 'msg-1', kind: 'message', role: 'user', text: '今日の進捗教えて', visuals: []},
              {
                id: 'msg-2',
                kind: 'message',
                role: 'assistant',
                text: '表にまとめました。',
                visuals: [{file: 'chart.html', title: '進捗ビジュアル'}],
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/api/chats')) {
        return new Response(
          JSON.stringify({
            ok: true,
            offlineHosts: [],
            groups: [
              {
                groupKey: 'local::bot-atlas',
                botId: 'Atlas',
                orcaBotId: 'bot-atlas',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Atlas',
                  orcaBotId: 'bot-atlas',
                  name: 'Atlas',
                  role: '進行役',
                  monogram: 'At',
                  toneClass: 'bot-tone-teal',
                },
                homeChat: {
                  sessionId: 'sess-home',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: true,
                  preview: '表にまとめました。',
                  updatedAtMs: 1000,
                  updatedLabel: '1分前',
                },
                subChats: [
                  {
                    sessionId: 'sess-sub',
                    title: '作業メモの整理',
                    isHome: false,
                    live: 'replying',
                    unread: false,
                    preview: '確認中です',
                    updatedAtMs: 900,
                    updatedLabel: '3分前',
                  },
                ],
                unreadCount: 1,
                latestAtMs: 1000,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/api/usage')) {
        return new Response(
          JSON.stringify({
            ok: true,
            updatedAt: Date.now(),
            providers: [
              {
                id: 'claude',
                name: 'Claude',
                source: 'orca',
                hostName: 'Local',
                configured: true,
                error: null,
                plan: 'MAX 20x',
                windows: [{id: '5h', label: '5時間枠', usedPercent: 20, resetsAt: null}],
                creditsRemainingUsd: null,
                creditsLimitUsd: null,
              },
              {
                id: 'openkodo',
                name: 'OpenKodo',
                source: 'external',
                hostName: 'Local',
                configured: true,
                error: null,
                plan: 'Pro',
                windows: [{id: '5h', label: '5時間枠', usedPercent: 35, resetsAt: null}],
                creditsRemainingUsd: 213.8,
                creditsLimitUsd: 250,
              },
              {
                id: 'command-code',
                name: 'Command Code',
                source: 'external',
                hostName: 'work-laptop',
                configured: true,
                error: null,
                plan: 'Pro',
                windows: [{id: '5h', label: '5時間枠', usedPercent: 12, resetsAt: null}],
                creditsRemainingUsd: 48.5,
                creditsLimitUsd: null,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('この内容で進めてよいですか？');
    const footerNav = screen.getByRole('navigation', {name: 'メイン画面切替'});
    expect(footerNav).toBeTruthy();

    await user.click(screen.getByRole('button', {name: /チャット/}));
    expect(await screen.findByText('作業メモの整理')).toBeTruthy();
    await user.click(screen.getByText('表にまとめました。'));

    expect(await screen.findByText('今日の進捗教えて')).toBeTruthy();
    expect(await screen.findByTitle('進捗ビジュアル')).toBeTruthy();

    await user.type(screen.getByLabelText('ボットへメッセージを送る'), '了解、進めて');
    await user.click(screen.getByRole('button', {name: 'メッセージを送信'}));
    await waitFor(() => expect(sentMessages).toHaveLength(1));
    expect(sentMessages[0]?.body).toMatchObject({text: '了解、進めて'});

    await user.click(screen.getByRole('button', {name: /利用量/}));
    expect(await screen.findByText('OpenKodo')).toBeTruthy();
    expect(screen.getByText('Command Code')).toBeTruthy();
    expect(screen.getByText(/35%/)).toBeTruthy();

    await user.click(screen.getByRole('button', {name: '残り％表示に切り替え'}));
    expect(await screen.findByText(/65%/)).toBeTruthy();
  });

  it('covers chat swipe, expand all on filter, no Home label, bottom new thread, JA/EN switch, and heatmap day spend', async () => {
    window.localStorage.setItem('orca-bot-chat:lang', 'ja');
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats')) {
        return new Response(
          JSON.stringify({
            ok: true,
            offlineHosts: [],
            groups: [
              {
                groupKey: 'local::bot-atlas',
                botId: 'Atlas',
                orcaBotId: 'bot-atlas',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Atlas',
                  orcaBotId: 'bot-atlas',
                  name: 'Atlas',
                  role: '進行役',
                  monogram: 'At',
                  toneClass: 'bot-tone-teal',
                },
                homeChat: {
                  sessionId: 'sess-home-atlas',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: false,
                  preview: 'Atlasのメイン会話',
                  updatedAtMs: 2000,
                  updatedLabel: '1分前',
                },
                subChats: [
                  {
                    sessionId: 'sub-1',
                    title: 'サブ1',
                    isHome: false,
                    live: 'replying',
                    unread: false,
                    preview: '進行1',
                    updatedAtMs: 1900,
                    updatedLabel: '2分前',
                  },
                  {
                    sessionId: 'sub-2',
                    title: 'サブ2',
                    isHome: false,
                    live: 'idle',
                    unread: false,
                    preview: '進行2',
                    updatedAtMs: 1800,
                    updatedLabel: '3分前',
                  },
                  {
                    sessionId: 'sub-3',
                    title: 'サブ3',
                    isHome: false,
                    live: 'idle',
                    unread: false,
                    preview: '進行3',
                    updatedAtMs: 1700,
                    updatedLabel: '4分前',
                  },
                  {
                    sessionId: 'sub-4',
                    title: 'サブ4',
                    isHome: false,
                    live: 'idle',
                    unread: false,
                    preview: '進行4',
                    updatedAtMs: 1600,
                    updatedLabel: '5分前',
                  },
                ],
                unreadCount: 0,
                latestAtMs: 2000,
              },
              {
                groupKey: 'local::bot-Nova',
                botId: 'Nova',
                orcaBotId: 'bot-Nova',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Nova',
                  orcaBotId: 'bot-Nova',
                  name: 'Nova',
                  role: 'マーケ',
                  monogram: 'No',
                  toneClass: 'bot-tone-amber',
                },
                homeChat: {
                  sessionId: 'sess-home-Nova',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: false,
                  preview: 'Novaのメイン会話',
                  updatedAtMs: 1500,
                  updatedLabel: '8分前',
                },
                subChats: [],
                unreadCount: 0,
                latestAtMs: 1500,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/api/usage')) {
        return new Response(
          JSON.stringify({
            ok: true,
            updatedAt: Date.now(),
            dailyUsage: {
              todayUsd: 18.4,
              yesterdayUsd: 26.75,
              total28dUsd: 312.5,
              days: [
                {
                  date: '2026-12-25',
                  totalUsd: 26.75,
                  byProvider: {OpenKodo: 14.25, 'Ollama Cloud': 12.5},
                },
                {
                  date: '2026-12-26',
                  totalUsd: 18.4,
                  byProvider: {OpenDesign: 6.4, 'Ollama Cloud': 12.0},
                },
              ],
            },
            providers: [
              {
                id: 'opendesign',
                name: 'OpenDesign',
                source: 'external',
                hostName: 'Local',
                configured: true,
                error: null,
                plan: 'Pro',
                windows: [
                  {id: '5h', label: '5時間枠 ($10)', usedPercent: 24, resetsAt: null},
                  {id: '7d', label: '7日間枠 ($30)', usedPercent: 48, resetsAt: null},
                ],
                creditsRemainingUsd: 121.6,
                creditsLimitUsd: 100,
                todayUsd: 6.4,
                yesterdayUsd: 3.1,
              },
              {
                id: 'opencode-go',
                name: 'OpenCode Go',
                source: 'orca',
                hostName: 'Local',
                configured: true,
                error: null,
                plan: 'Go',
                windows: [
                  {id: '5h', label: '5時間枠', usedPercent: 0, resetsAt: null},
                  {id: 'weekly', label: '週次枠', usedPercent: 100, resetsAt: null},
                ],
                creditsRemainingUsd: null,
                creditsLimitUsd: null,
                todayUsd: 0,
                yesterdayUsd: 1.8,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const {fireEvent} = await import('@testing-library/react');
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    await user.click(screen.getByRole('button', {name: /チャット/}));
    await screen.findByText('Atlasのメイン会話');

    expect(screen.queryByText('Home')).toBeNull();
    expect(screen.queryByText('稼働中')).toBeNull();
    expect(document.querySelectorAll('.live-activity-indicator').length).toBeGreaterThan(0);

    const chatSwipe = screen.getByTestId('chats-swipe-surface');
    fireEvent.pointerDown(chatSwipe, {pointerId: 31, clientX: 280, clientY: 200});
    fireEvent.pointerMove(chatSwipe, {pointerId: 31, clientX: 120, clientY: 202});
    fireEvent.pointerUp(chatSwipe, {pointerId: 31, clientX: 120, clientY: 202});

    expect(await screen.findByText('サブ4')).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText(/件のサブチャットを表示/)).toBeNull();
    });

    await user.click(screen.getByRole('button', {name: /利用量/}));
    expect(await screen.findByRole('article', {name: 'OpenDesign'})).toBeTruthy();
    expect(screen.getByRole('article', {name: 'OpenCode Go'})).toBeTruthy();
    expect(screen.getAllByText('$18.40').length).toBeGreaterThan(0);
    expect(screen.getAllByText('$26.75').length).toBeGreaterThan(0);

    const yesterdayCell = screen.getByRole('button', {name: /2026-12-25/});
    await user.click(yesterdayCell);
    expect(await screen.findByText('$14.25')).toBeTruthy();

    await user.click(screen.getByRole('button', {name: '設定'}));
    await user.click(await screen.findByRole('radio', {name: 'English'}));
    expect((await screen.findAllByText('Needs You')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Chats')).toBeTruthy();
    expect(screen.getAllByText('Usage').length).toBeGreaterThanOrEqual(2);
    window.localStorage.removeItem('orca-bot-chat:lang');
  });

  it('shows the open thread name and tab bar in chat and renders agent mail and nested links intact', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats/sess-orion-home')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionId: 'sess-orion-home',
            fence: 197,
            working: false,
            entries: [
              {id: 'mail-1', kind: 'mail', summary: 'Juno · Re: 予定の確認完了'},
              {
                id: 'bot-1',
                kind: 'message',
                role: 'assistant',
                text: '不具合も [[#581] fix(calendar): 予定の重複表示を修正](https://github.com/acme/sample-app/pull/581) で反映しました。',
                visuals: [],
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/api/chats/sess-orion-sub')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionId: 'sess-orion-sub',
            fence: 205,
            working: false,
            entries: [
              {
                id: 'u-1',
                kind: 'message',
                role: 'user',
                text: '予定表はいつ頃できそうですか',
                visuals: [],
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/api/chats')) {
        return new Response(
          JSON.stringify({
            ok: true,
            offlineHosts: [],
            groups: [
              {
                groupKey: 'local::bot-orion',
                botId: 'Orion',
                orcaBotId: 'bot-orion',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Orion',
                  orcaBotId: 'bot-orion',
                  name: 'Orion',
                  role: '開発環境',
                  monogram: 'Or',
                  toneClass: 'bot-tone-teal',
                },
                homeChat: {
                  sessionId: 'sess-orion-home',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: false,
                  preview: '音声入力の設定を確認しました',
                  updatedAtMs: Date.now() - 300_000,
                  updatedLabel: '5分前',
                },
                subChats: [
                  {
                    sessionId: 'sess-orion-sub',
                    title: 'Add Orca schedule calendar Web UI',
                    isHome: false,
                    live: 'idle',
                    unread: true,
                    preview: '予定表はいつ頃できそうですか',
                    updatedAtMs: Date.now() - 60_000,
                    updatedLabel: '1分前',
                  },
                ],
                unreadCount: 1,
                latestAtMs: Date.now() - 60_000,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('音声入力の設定を確認しました'));

    expect(await screen.findByText('Juno · Re: 予定の確認完了')).toBeTruthy();
    const prLink = await screen.findByRole('link', {name: '[#581] fix(calendar): 予定の重複表示を修正'});
    expect(prLink.getAttribute('href')).toBe('https://github.com/acme/sample-app/pull/581');

    const subTab = screen.getByRole('tab', {name: /Add Orca schedule calendar Web UI/});
    await user.click(subTab);
    expect(await screen.findByText('予定表はいつ頃できそうですか')).toBeTruthy();
  });

  it('horizontal swipe returns to the list in mobile chat and Needs You; dragging inputs or top tabs does not close', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats/sess-orion-home')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionId: 'sess-orion-home',
            fence: 197,
            working: false,
            entries: [
              {
                id: 'bot-1',
                kind: 'message',
                role: 'assistant',
                text: 'スレッド本文のメッセージです。',
                visuals: [],
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/api/chats/sess-orion-sub')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionId: 'sess-orion-sub',
            fence: 198,
            working: false,
            entries: [
              {
                id: 'bot-sub-1',
                kind: 'message',
                role: 'assistant',
                text: 'サブスレッドの返答です。',
                visuals: [],
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/api/chats')) {
        return new Response(
          JSON.stringify({
            ok: true,
            offlineHosts: [],
            groups: [
              {
                groupKey: 'local::bot-orion',
                botId: 'Orion',
                orcaBotId: 'bot-orion',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Orion',
                  orcaBotId: 'bot-orion',
                  name: 'Orion',
                  role: '開発環境',
                  monogram: 'Or',
                  toneClass: 'bot-tone-teal',
                },
                homeChat: {
                  sessionId: 'sess-orion-home',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: false,
                  preview: '音声入力の設定を確認しました',
                  updatedAtMs: Date.now() - 300_000,
                  updatedLabel: '5分前',
                },
                subChats: [
                  {
                    sessionId: 'sess-orion-sub',
                    title: 'Add Orca schedule calendar Web UI',
                    isHome: false,
                    live: 'idle',
                    unread: false,
                    preview: 'サブ会話プレビュー',
                    updatedAtMs: Date.now() - 60_000,
                    updatedLabel: '1分前',
                  },
                ],
                unreadCount: 0,
                latestAtMs: Date.now() - 60_000,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const {fireEvent} = await import('@testing-library/react');
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('音声入力の設定を確認しました'));
    const historyLog = await screen.findByRole('log', {name: '会話の履歴'});
    await waitFor(() => {
      expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull();
    });

    const openTabsBar = screen.getByRole('tablist', {name: '開いているスレッド切替'});
    fireEvent.pointerDown(openTabsBar, {pointerId: 41, clientX: 280, clientY: 88});
    fireEvent.pointerMove(openTabsBar, {pointerId: 41, clientX: 90, clientY: 90});
    fireEvent.pointerUp(openTabsBar, {pointerId: 41, clientX: 90, clientY: 90});
    expect(screen.getByRole('log', {name: '会話の履歴'})).toBeTruthy();

    const composerInput = screen.getByLabelText('ボットへメッセージを送る');
    fireEvent.pointerDown(composerInput, {pointerId: 42, clientX: 260, clientY: 540});
    fireEvent.pointerMove(composerInput, {pointerId: 42, clientX: 80, clientY: 542});
    fireEvent.pointerUp(composerInput, {pointerId: 42, clientX: 80, clientY: 542});
    expect(screen.getByRole('log', {name: '会話の履歴'})).toBeTruthy();

    fireEvent.pointerDown(historyLog, {pointerId: 43, clientX: 290, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 43, clientX: 96, clientY: 264});
    fireEvent.pointerUp(historyLog, {pointerId: 43, clientX: 96, clientY: 264});

    await waitFor(() => {
      expect(
        screen.getByRole('tab', {name: /Add Orca schedule calendar Web UI/}).getAttribute('aria-selected'),
      ).toBe('true');
    });
    expect(await screen.findByText('サブスレッドの返答です。')).toBeTruthy();
    expect(screen.getByRole('log', {name: '会話の履歴'})).toBeTruthy();

    fireEvent.pointerDown(historyLog, {pointerId: 46, clientX: 96, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 46, clientX: 250, clientY: 264});
    fireEvent.pointerUp(historyLog, {pointerId: 46, clientX: 250, clientY: 264});
    await waitFor(() => {
      expect(screen.getByRole('tab', {name: 'メイン'}).getAttribute('aria-selected')).toBe('true');
    });
    expect(await screen.findByText('スレッド本文のメッセージです。')).toBeTruthy();

    fireEvent.pointerDown(historyLog, {pointerId: 43, clientX: 16, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 43, clientX: 170, clientY: 264});
    fireEvent.pointerUp(historyLog, {pointerId: 43, clientX: 170, clientY: 264});

    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByRole('log', {name: '会話の履歴'})).toBeNull();
    });

    await user.click(await screen.findByText('音声入力の設定を確認しました'));
    const historyLog2 = await screen.findByRole('log', {name: '会話の履歴'});
    fireEvent.pointerDown(historyLog2, {pointerId: 44, clientX: 42, clientY: 260});
    fireEvent.pointerMove(historyLog2, {pointerId: 44, clientX: 236, clientY: 264});
    fireEvent.pointerUp(historyLog2, {pointerId: 44, clientX: 236, clientY: 264});
    expect(screen.getByRole('log', {name: '会話の履歴'})).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull());

    await user.click(screen.getByRole('button', {name: /対応待ち/}));
    await user.click(await screen.findByText('この内容で進めてよいですか？'));
    const replyBtn = await screen.findByRole('button', {name: /進める/});
    await waitFor(() => {
      expect(screen.queryByRole('heading', {name: '対応待ち'})).toBeNull();
    });

    fireEvent.pointerDown(replyBtn.parentElement!, {pointerId: 45, clientX: 290, clientY: 240});
    fireEvent.pointerMove(replyBtn.parentElement!, {pointerId: 45, clientX: 96, clientY: 244});
    fireEvent.pointerUp(replyBtn.parentElement!, {pointerId: 45, clientX: 96, clientY: 244});

    expect(await screen.findByRole('heading', {name: '対応待ち'})).toBeTruthy();
  });

  it('sends selected images and files from chat input without text and shows attached image and file chips', async () => {
    let sentPayloads: Array<{
      text?: string;
      attachments?: Array<{name: string; mimeType: string; contentBase64: string}>;
    }> = [];

    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats/sess-orion-home/send')) {
        sentPayloads.push(JSON.parse(String(init?.body ?? '{}')));
        return new Response(JSON.stringify({ok: true, operationId: 'op-1'}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats/sess-orion-home')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionId: 'sess-orion-home',
            fence: 197,
            working: false,
            entries:
              sentPayloads.length === 0
                ? []
                : [
                    {
                      id: 'u-att-1',
                      kind: 'message',
                      role: 'user',
                      text: '',
                      visuals: [],
                      images: [{url: './api/chats/sess-orion-home/attachment?token=t1', alt: 'screen.png'}],
                      files: [{name: 'notes.txt'}],
                    },
                  ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/api/chats')) {
        return new Response(
          JSON.stringify({
            ok: true,
            offlineHosts: [],
            groups: [
              {
                groupKey: 'local::bot-orion',
                botId: 'Orion',
                orcaBotId: 'bot-orion',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Orion',
                  orcaBotId: 'bot-orion',
                  name: 'Orion',
                  role: '開発環境',
                  monogram: 'Or',
                  toneClass: 'bot-tone-teal',
                },
                homeChat: {
                  sessionId: 'sess-orion-home',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: false,
                  preview: '音声入力の設定を確認しました',
                  updatedAtMs: Date.now() - 300_000,
                  updatedLabel: '5分前',
                },
                subChats: [],
                unreadCount: 0,
                latestAtMs: Date.now() - 300_000,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('音声入力の設定を確認しました'));
    await screen.findByRole('log', {name: '会話の履歴'});

    const sendBtn = screen.getByRole('button', {name: 'メッセージを送信'}) as HTMLButtonElement;
    expect(sendBtn.disabled).toBe(true);

    const fileInput = screen.getByLabelText('画像やファイルを添付') as HTMLInputElement;
    const pngFile = new File([new Uint8Array([137, 80, 78, 71])], 'screen.png', {
      type: 'image/png',
    });
    const txtFile = new File(['memo body'], 'notes.txt', {type: 'text/plain'});
    await user.upload(fileInput, [pngFile, txtFile]);

    expect(await screen.findByText('notes.txt')).toBeTruthy();
    expect(screen.getByAltText('screen.png')).toBeTruthy();
    expect(sendBtn.disabled).toBe(false);

    await user.click(sendBtn);

    await waitFor(() => {
      expect(sentPayloads).toHaveLength(1);
    });
    expect(sentPayloads[0]!.text).toBe('');
    expect(sentPayloads[0]!.attachments).toHaveLength(2);
    expect(sentPayloads[0]!.attachments![0]!.name).toBe('screen.png');
    expect(sentPayloads[0]!.attachments![0]!.mimeType).toBe('image/png');
    expect(sentPayloads[0]!.attachments![0]!.contentBase64.length).toBeGreaterThan(0);
    expect(sentPayloads[0]!.attachments![1]!.name).toBe('notes.txt');
      expect(await screen.findByAltText('screen.png')).toBeTruthy();
      expect(screen.getByText('notes.txt')).toBeTruthy();
    });

    it('pastes, picks, or drags images in a Needs You reply, previews and removes them, and sends only images', async () => {
      const answerBodies: Array<{
        text: string;
        attachments?: Array<{name: string; mimeType: string; contentBase64: string}>;
      }> = [];
      vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes('/api/inbox')) {
          return jsonRes(SAMPLE_LIVE_PAYLOAD);
        }
        if (url.includes('/answer')) {
          answerBodies.push(JSON.parse(String(init?.body ?? '{}')));
          return jsonRes({ok: true, eventId: 'e9301'});
        }
        return jsonRes({ok: true});
      });
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByText('この内容で進めてよいですか？'));
      await settle();

      const composer = await screen.findByLabelText('ひとこと添える・自由入力');
      expect(composer.getAttribute('contenteditable')).toBe('true');
      expect(composer.getAttribute('enterkeyhint')).toBe('send');
      const sendBtn = screen.getByRole('button', {name: '自由入力で送信'}) as HTMLButtonElement;
      expect(sendBtn.disabled).toBe(true);

      const fileInput = screen.getByLabelText('画像やファイルを添付') as HTMLInputElement;
      expect(fileInput.getAttribute('accept')).toBe('image/*');
      const image = new File([new Uint8Array([137, 80, 78, 71])], 'shot.png', {
        type: 'image/png',
      });
      const textFile = new File(['memo'], 'memo.txt', {type: 'text/plain'});
      await user.upload(fileInput, [image, textFile]);
      expect(await screen.findByAltText('shot.png')).toBeTruthy();
      expect(screen.queryByText('memo.txt')).toBeNull();
      expect(sendBtn.disabled).toBe(false);

      await user.click(screen.getByRole('button', {name: 'shot.png を外す'}));
      await waitFor(() => expect(screen.queryByAltText('shot.png')).toBeNull());
      expect(sendBtn.disabled).toBe(true);

      const pasted = new File([new Uint8Array([137, 80, 78, 71, 1])], 'pasted.png', {
        type: 'image/png',
      });
      fireEvent.paste(composer, {
        clipboardData: {
          files: [],
          items: [
            {
              kind: 'file',
              type: 'image/png',
              getAsFile: () => pasted,
            },
          ],
          getData: () => '',
        },
      });
      const tinyPngB64 =
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const insertedImg = document.createElement('img');
      insertedImg.setAttribute('src', `data:image/png;base64,${tinyPngB64}`);
      composer.appendChild(insertedImg);
      fireEvent.input(composer);
      const strip = () => screen.getByRole('list', {name: '添付予定のファイル'});
      await waitFor(() => {
        expect(within(strip()).getAllByRole('listitem')).toHaveLength(2);
      });

      const dropped = new File([new Uint8Array([137, 80, 78, 71, 2])], 'dropped.png', {
        type: 'image/png',
      });
      const pane = document.querySelector('.thread-pane') as HTMLElement;
      fireEvent.dragOver(pane, {dataTransfer: {types: ['Files']}});
      fireEvent.drop(pane, {dataTransfer: {files: [dropped]}});
      await waitFor(() => {
        expect(within(strip()).getAllByRole('listitem')).toHaveLength(3);
      });
      expect(await screen.findByAltText('dropped.png')).toBeTruthy();

      await user.click(screen.getByRole('button', {name: 'dropped.png を外す'}));
      await waitFor(() => expect(screen.queryByAltText('dropped.png')).toBeNull());
      expect(sendBtn.disabled).toBe(false);
      await user.click(sendBtn);

      await waitFor(() => expect(answerBodies).toHaveLength(1));
      expect(answerBodies[0]!.text).toBe('');
      expect(answerBodies[0]!.attachments).toHaveLength(2);
      expect(answerBodies[0]!.attachments![0]!.name).toBe('pasted.png');
      expect(answerBodies[0]!.attachments![0]!.mimeType).toBe('image/png');
      expect(answerBodies[0]!.attachments![1]!.mimeType).toBe('image/png');
      expect(answerBodies[0]!.attachments![1]!.contentBase64.length).toBeGreaterThan(0);
    });

    it('pressing a choice with an image sends the choice text, typed text, and image together', async () => {
      const answerBodies: Array<{
        text: string;
        attachments?: Array<{name: string; mimeType: string; contentBase64: string}>;
      }> = [];
      vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes('/api/inbox')) {
          return jsonRes(SAMPLE_LIVE_PAYLOAD);
        }
        if (url.includes('/answer')) {
          answerBodies.push(JSON.parse(String(init?.body ?? '{}')));
          return jsonRes({ok: true, eventId: 'e9302'});
        }
        return jsonRes({ok: true});
      });
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByText('この内容で進めてよいですか？'));
      await settle();

      const image = new File([new Uint8Array([137, 80, 78, 71, 3])], 'before.png', {
        type: 'image/png',
      });
      await user.upload(screen.getByLabelText('画像やファイルを添付'), [image]);
      expect(await screen.findByAltText('before.png')).toBeTruthy();
      const composer = screen.getByLabelText('ひとこと添える・自由入力');
      await user.type(composer, 'ここを直して');
      expect(composer.textContent).toBe('ここを直して');

      await user.click(screen.getByRole('button', {name: /進める/}));
      await waitFor(() => expect(answerBodies).toHaveLength(1));
      expect(answerBodies[0]!.text).toBe('進める\nここを直して');
      expect(answerBodies[0]!.attachments).toEqual([
        expect.objectContaining({name: 'before.png', mimeType: 'image/png'}),
      ]);
    });

    it('sends a Needs You reply with Enter and includes the image', async () => {
      const answerBodies: Array<{
        text: string;
        attachments?: Array<{name: string; mimeType: string; contentBase64: string}>;
      }> = [];
      vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes('/api/inbox')) {
          return jsonRes(SAMPLE_LIVE_PAYLOAD);
        }
        if (url.includes('/answer')) {
          answerBodies.push(JSON.parse(String(init?.body ?? '{}')));
          return jsonRes({ok: true, eventId: 'e9303'});
        }
        return jsonRes({ok: true});
      });
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByText('この内容で進めてよいですか？'));
      await settle();

      const image = new File([new Uint8Array([137, 80, 78, 71, 4])], 'enter.png', {
        type: 'image/png',
      });
      await user.upload(screen.getByLabelText('画像やファイルを添付'), [image]);
      expect(await screen.findByAltText('enter.png')).toBeTruthy();
      const composer = screen.getByLabelText('ひとこと添える・自由入力');
      await user.type(composer, '画像を確認して');
      expect(composer.textContent).toBe('画像を確認して');
      await user.keyboard('{Enter}');

      await waitFor(() => expect(answerBodies).toHaveLength(1));
      expect(answerBodies[0]!.text).toBe('画像を確認して');
      expect(answerBodies[0]!.attachments).toEqual([
        expect.objectContaining({name: 'enter.png', mimeType: 'image/png'}),
      ]);
    });

    it('shows the same limit message and caps at 8 when attaching 9 or more images to a reply', async () => {
      vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/api/inbox')) {
          return jsonRes(SAMPLE_LIVE_PAYLOAD);
        }
        return jsonRes({ok: true});
      });
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByText('この内容で進めてよいですか？'));
      await settle();

      const images = Array.from(
        {length: 9},
        (_, i) =>
          new File([new Uint8Array([137, 80, 78, 71, i])], `shot-${i + 1}.png`, {
            type: 'image/png',
          }),
      );
      await user.upload(screen.getByLabelText('画像やファイルを添付'), images);
      expect(await screen.findByText('一度に添付できるのは8件までです')).toBeTruthy();
      await waitFor(() => {
        expect(
          within(screen.getByRole('list', {name: '添付予定のファイル'})).getAllByRole('listitem'),
        ).toHaveLength(8);
      });
    });

    it('pressing the same footer tab while in mobile chat or detail returns to the list', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats/sess-orion-home')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionId: 'sess-orion-home',
            fence: 197,
            working: false,
            entries: [
              {
                id: 'bot-1',
                kind: 'message',
                role: 'assistant',
                text: 'フッター戻りの確認メッセージ',
                visuals: [],
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/api/chats')) {
        return new Response(
          JSON.stringify({
            ok: true,
            offlineHosts: [],
            groups: [
              {
                groupKey: 'local::bot-orion',
                botId: 'Orion',
                orcaBotId: 'bot-orion',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Orion',
                  orcaBotId: 'bot-orion',
                  name: 'Orion',
                  role: '開発環境',
                  monogram: 'Or',
                  toneClass: 'bot-tone-teal',
                },
                homeChat: {
                  sessionId: 'sess-orion-home',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: false,
                  preview: '音声入力の設定を確認しました',
                  updatedAtMs: Date.now() - 300_000,
                  updatedLabel: '5分前',
                },
                subChats: [],
                unreadCount: 0,
                latestAtMs: Date.now() - 300_000,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await screen.findByRole('button', {name: /進める/});
    await waitFor(() => {
      expect(screen.queryByRole('heading', {name: '対応待ち'})).toBeNull();
    });

    await user.click(screen.getByRole('button', {name: /対応待ち/}));
    expect(await screen.findByRole('heading', {name: '対応待ち'})).toBeTruthy();

    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('音声入力の設定を確認しました'));
    await screen.findByRole('log', {name: '会話の履歴'});
    await waitFor(() => {
      expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull();
    });

    await user.click(screen.getByRole('button', {name: /チャット/}));
    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByRole('log', {name: '会話の履歴'})).toBeNull();
    });
  });

  it('switches and saves text size from Settings and keeps it after reload', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    const {unmount} = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    expect(document.documentElement.dataset.fontSize).toBe('md');

    await user.click(screen.getByRole('button', {name: '設定'}));
    const fontGroup = await screen.findByRole('radiogroup', {name: '文字サイズ'});
    expect(within(fontGroup).getByRole('radio', {name: '標準'}).getAttribute('aria-checked')).toBe(
      'true',
    );

    await user.click(within(fontGroup).getByRole('radio', {name: '小'}));
    expect(document.documentElement.dataset.fontSize).toBe('sm');
    expect(window.localStorage.getItem('orca-bot-chat:font-size')).toBe('sm');

    await user.click(screen.getByRole('radio', {name: 'English'}));
    const enFontGroup = await screen.findByRole('radiogroup', {name: 'Text size'});
    expect(
      within(enFontGroup).getByRole('radio', {name: 'Small'}).getAttribute('aria-checked'),
    ).toBe('true');

    await user.click(within(enFontGroup).getByRole('radio', {name: 'Large'}));
    expect(document.documentElement.dataset.fontSize).toBe('lg');
    expect(window.localStorage.getItem('orca-bot-chat:font-size')).toBe('lg');

    unmount();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    expect(document.documentElement.dataset.fontSize).toBe('lg');
  });

  it('uses Orca Bot Chat and Needs You consistently and follows visualViewport height when the keyboard opens', async () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('interactive-widget=resizes-content');
    expect(html).toContain('<title>Orca Bot Chat</title>');
    expect(html).toContain('content="Orca Bot Chat"');
    expect(html).toContain('href="./icon-192.png?v=2"');
    expect(html).toContain('href="./apple-touch-icon.png?v=2"');
    expect(html).toContain('href="./manifest.webmanifest?v=2"');

    const manifest = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public/manifest.webmanifest'), 'utf8'),
    ) as {
      name: string;
      short_name: string;
      theme_color: string;
      background_color: string;
      icons: Array<{src: string; sizes: string; type: string; purpose?: string}>;
    };
    expect(manifest.name).toBe('Orca Bot Chat');
    expect(manifest.short_name).toBe('Orca Bot Chat');
    expect(manifest.theme_color).toBe('#191918');
    expect(manifest.background_color).toBe('#191918');
    expect(manifest.icons).toEqual([
      {src: '/icon-192.png?v=2', sizes: '192x192', type: 'image/png', purpose: 'any'},
      {src: '/icon-512.png?v=2', sizes: '512x512', type: 'image/png', purpose: 'any'},
      {src: '/icon-maskable-512.png?v=2', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
    ]);
    const icons = [
      ...manifest.icons,
      {src: '/apple-touch-icon.png?v=2', sizes: '180x180', type: 'image/png'},
      {src: '/badge-96.png?v=2', sizes: '96x96', type: 'image/png'},
    ];
    for (const icon of icons) {
      const file = new URL(icon.src, 'https://example.invalid').pathname.replace(/^\//, '');
      const bytes = readFileSync(resolve(process.cwd(), 'plugin', 'web', file));
      expect(bytes.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`).toBe(icon.sizes);
    }

    const listeners = new Map<string, Set<() => void>>();
    const mockVv = {
      height: 740,
      width: 360,
      offsetTop: 0,
      scale: 1,
      addEventListener: (type: string, cb: () => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(cb);
      },
      removeEventListener: (type: string, cb: () => void) => {
        listeners.get(type)?.delete(cb);
      },
    };
    const origInnerHeight = window.innerHeight;
    const origVv = window.visualViewport;
    Object.defineProperty(window, 'innerHeight', {configurable: true, value: 740});
    Object.defineProperty(window, 'visualViewport', {configurable: true, value: mockVv});

    try {
      vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/api/inbox')) {
          return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
            status: 200,
            headers: {'content-type': 'application/json'},
          });
        }
        return new Response(JSON.stringify({ok: true}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      });

      render(<App />);
      expect(await screen.findByRole('heading', {name: '対応待ち'})).toBeTruthy();
      expect(screen.getByRole('button', {name: /対応待ち/})).toBeTruthy();
      await waitFor(() => {
        expect(document.title).toBe('(1) Orca Bot Chat');
      });
      expect(document.documentElement.style.getPropertyValue('--app-vvh')).toBe('740px');
      expect(document.documentElement.dataset.keyboardOpen).toBeUndefined();

      act(() => {
        Object.defineProperty(window, 'innerHeight', {configurable: true, value: 676});
        mockVv.height = 676;
        listeners.get('resize')?.forEach((fn) => fn());
      });
      expect(document.documentElement.style.getPropertyValue('--app-vvh')).toBe('676px');
      expect(document.documentElement.dataset.keyboardOpen).toBeUndefined();
      expect(screen.getByRole('navigation', {name: 'メイン画面切替'})).toBeTruthy();

      act(() => {
        Object.defineProperty(window, 'innerHeight', {configurable: true, value: 740});
        mockVv.height = 740;
        listeners.get('resize')?.forEach((fn) => fn());
      });
      expect(document.documentElement.style.getPropertyValue('--app-vvh')).toBe('740px');
      expect(document.documentElement.dataset.keyboardOpen).toBeUndefined();
    } finally {
      Object.defineProperty(window, 'innerHeight', {configurable: true, value: origInnerHeight});
      Object.defineProperty(window, 'visualViewport', {configurable: true, value: origVv});
    }
  });

  it('PC split view supports Vim-style shortcuts (j/k, [/], i, Ctrl+], 1/2/3, ,, ?) while inputs keep normal typing', async () => {
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('min-width: 768px') || query.includes('pointer: fine'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    try {
      vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/api/inbox')) {
          return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
            status: 200,
            headers: {'content-type': 'application/json'},
          });
        }
        if (url.includes('/api/chats/sess-orion-home')) {
          return new Response(
            JSON.stringify({
              ok: true,
              sessionId: 'sess-orion-home',
              fence: 1,
              working: false,
              entries: [{id: 'msg-1', kind: 'message', role: 'assistant', text: 'メイン会話本文', visuals: []}],
            }),
            {status: 200, headers: {'content-type': 'application/json'}},
          );
        }
        if (url.includes('/api/chats/sess-orion-sub')) {
          return new Response(
            JSON.stringify({
              ok: true,
              sessionId: 'sess-orion-sub',
              fence: 2,
              working: false,
              entries: [{id: 'msg-2', kind: 'message', role: 'assistant', text: 'サブ会話本文', visuals: []}],
            }),
            {status: 200, headers: {'content-type': 'application/json'}},
          );
        }
        if (url.includes('/api/chats')) {
          return new Response(
            JSON.stringify({
              ok: true,
              offlineHosts: [],
              groups: [
                {
                  groupKey: 'local::bot-orion',
                  botId: 'Orion',
                  orcaBotId: 'bot-orion',
                  hostId: 'local',
                  hostName: 'local',
                  bot: {
                    id: 'Orion',
                    orcaBotId: 'bot-orion',
                    name: 'Orion',
                    role: '開発環境',
                    monogram: 'Or',
                    toneClass: 'bot-tone-teal',
                  },
                  homeChat: {
                    sessionId: 'sess-orion-home',
                    title: 'Home',
                    isHome: true,
                    live: 'idle',
                    unread: false,
                    preview: 'メインのプレビュー',
                    updatedAtMs: Date.now() - 120_000,
                    updatedLabel: '2分前',
                  },
                  subChats: [
                    {
                      sessionId: 'sess-orion-sub',
                      title: '案内サブスレッド',
                      isHome: false,
                      live: 'idle',
                      unread: false,
                      preview: 'サブのプレビュー',
                      updatedAtMs: Date.now() - 60_000,
                      updatedLabel: '1分前',
                    },
                  ],
                  unreadCount: 0,
                  latestAtMs: Date.now() - 60_000,
                },
              ],
            }),
            {status: 200, headers: {'content-type': 'application/json'}},
          );
        }
        return new Response(JSON.stringify({ok: true, providers: [], daily: []}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      });

      const user = userEvent.setup();
      render(<App />);
      expect(await screen.findByText('要約テキスト')).toBeTruthy();

      await user.keyboard('j');
      expect(await screen.findByText('ログイン確認の要約')).toBeTruthy();

      await user.keyboard('k');
      expect(await screen.findByText('要約テキスト')).toBeTruthy();

      await user.keyboard(']');
      const atlasTab = screen.getByRole('tab', {name: /Atlas/});
      expect(atlasTab.getAttribute('aria-selected')).toBe('true');

      await user.keyboard('[[');
      const allTab = screen.getByRole('tab', {name: /すべて/});
      expect(allTab.getAttribute('aria-selected')).toBe('true');

      await user.keyboard('i');
      const noteInput = screen.getByLabelText('ひとこと添える・自由入力') as HTMLInputElement;
      expect(document.activeElement).toBe(noteInput);

      await user.keyboard('j2,');
      expect(noteInput.textContent).toBe('j2,');
      expect(screen.queryByRole('heading', {name: '設定'})).toBeNull();

      await user.keyboard('{Control>}]{/Control}');
      expect(document.activeElement).not.toBe(noteInput);

      await user.keyboard('2');
      expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
      expect(await screen.findByText('メイン会話本文')).toBeTruthy();

      await user.keyboard('j');
      expect(await screen.findByText('サブ会話本文')).toBeTruthy();

      await user.keyboard('i');
      const chatInput = screen.getByLabelText('ボットへメッセージを送る') as HTMLTextAreaElement;
      expect(document.activeElement).toBe(chatInput);

      await user.keyboard('{Escape}');
      expect(document.activeElement).not.toBe(chatInput);

      await user.keyboard(',');
      expect(await screen.findByRole('heading', {name: '設定'})).toBeTruthy();
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('heading', {name: '設定'})).toBeNull();
      });

      await user.keyboard('?');
      expect(await screen.findByRole('heading', {name: 'キーボード操作'})).toBeTruthy();
    } finally {
      Object.defineProperty(window, 'matchMedia', {configurable: true, value: origMatchMedia});
    }
  });

  it('shows the previous usage cache immediately and updates to fresh values without showing Updating', async () => {
    window.localStorage.setItem(
      'orca-bot-chat:usage-cache:v2',
      JSON.stringify({
        providers: [
          {
            id: 'opencode-go',
            name: 'OpenCode Go',
            source: 'orca',
            hostName: 'Local',
            configured: true,
            error: null,
            plan: 'Go',
            windows: [{id: '5h', label: '5時間枠', usedPercent: 25, resetsAt: null}],
            creditsRemainingUsd: null,
            creditsLimitUsd: null,
            todayUsd: 4.2,
            yesterdayUsd: 3.0,
          },
        ],
        dailyUsage: {
          todayUsd: 4.2,
          yesterdayUsd: 3.0,
          total28dUsd: 12.5,
          days: [{date: '2026-12-26', totalUsd: 4.2, byProvider: {'OpenCode Go': 4.2}}],
        },
      }),
    );

    let resolveUsage!: (res: Response) => void;
    vi.spyOn(window, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return Promise.resolve(
          new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
            status: 200,
            headers: {'content-type': 'application/json'},
          }),
        );
      }
      if (url.includes('/api/usage')) {
        return new Promise<Response>((resolve) => {
          resolveUsage = resolve;
        });
      }
      return Promise.resolve(
        new Response(JSON.stringify({ok: true}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        }),
      );
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    await user.click(screen.getByRole('button', {name: /利用量/}));
    expect(screen.getByRole('article', {name: 'OpenCode Go'})).toBeTruthy();
    expect(screen.getByText(/25%/)).toBeTruthy();
    expect(screen.getAllByText('$4.20').length).toBeGreaterThan(0);
    expect(screen.queryByText('更新中')).toBeNull();
    expect(document.querySelector('.top-bar-actions .icon-spin')).toBeNull();

    act(() => {
      resolveUsage(
        new Response(
          JSON.stringify({
            ok: true,
            indexing: false,
            dailyUsage: {
              todayUsd: 9.8,
              yesterdayUsd: 3.0,
              total28dUsd: 18.1,
              days: [{date: '2026-12-26', totalUsd: 9.8, byProvider: {'OpenCode Go': 9.8}}],
            },
            providers: [
              {
                id: 'opencode-go',
                name: 'OpenCode Go',
                source: 'orca',
                hostName: 'Local',
                configured: true,
                error: null,
                plan: 'Go',
                windows: [{id: '5h', label: '5時間枠', usedPercent: 62, resetsAt: null}],
                creditsRemainingUsd: null,
                creditsLimitUsd: null,
                todayUsd: 9.8,
                yesterdayUsd: 3.0,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        ),
      );
    });

    expect(await screen.findByText(/62%/)).toBeTruthy();
    expect(screen.getAllByText('$9.80').length).toBeGreaterThan(0);
    await waitFor(() => {
      expect(screen.queryByText('更新中')).toBeNull();
    });
    expect(window.localStorage.getItem('orca-bot-chat:usage-cache:v2')).toContain('"usedPercent":62');
  });

  it('Enter on the focused include-in-total switch does not toggle the card 7-day breakdown', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/usage')) {
        return jsonRes({
          ok: true,
          indexing: false,
          dailyUsage: {
            todayUsd: 10,
            yesterdayUsd: 0,
            total28dUsd: 10,
            days: [{date: '2026-12-26', totalUsd: 10, byProvider: {Claude: 10}}],
          },
          providers: [
            {
              id: 'claude-work-laptop',
              name: 'Claude',
              source: 'orca',
              hostName: 'work-laptop',
              configured: true,
              error: null,
              plan: null,
              windows: [{id: '5h', label: '5時間枠', usedPercent: 10, resetsAt: null}],
              creditsRemainingUsd: null,
              creditsLimitUsd: null,
              todayUsd: 10,
              yesterdayUsd: 0,
            },
          ],
        });
      }
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /利用量/}));
    const card = await screen.findByRole('article', {name: 'Claude'});
    const toggle = within(card).getByRole('switch', {name: '集計に含める'}) as HTMLInputElement;
    toggle.focus();
    await user.keyboard('{Enter}');
    expect(within(card).getByRole('button').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('直近7日の消費推移')).toBeNull();
  });

  it('long-press closes a sub-thread via confirmation, and voice input puts transcription in the input', async () => {
    const {fireEvent} = await import('@testing-library/react');
    const closedEndpoints: string[] = [];

    class FakeSpeechRecognition {
      lang = 'ja-JP';
      interimResults = false;
      continuous = false;
      onresult: ((ev: unknown) => void) | null = null;
      onerror: ((ev: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(() => {
          this.onresult?.({
            results: [[{transcript: '音声テスト入力です'}]],
          });
        }, 10);
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    const winAny = window as unknown as {webkitSpeechRecognition?: unknown};
    const origSR = winAny.webkitSpeechRecognition;
    winAny.webkitSpeechRecognition = FakeSpeechRecognition;

    try {
      vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes('/api/inbox')) {
          return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
            status: 200,
            headers: {'content-type': 'application/json'},
          });
        }
        if (url.includes('/api/chats/sess-sub-del/close') && init?.method === 'POST') {
          closedEndpoints.push(url);
          return new Response(JSON.stringify({ok: true}), {
            status: 200,
            headers: {'content-type': 'application/json'},
          });
        }
        if (url.includes('/api/chats/sess-home-1')) {
          return new Response(
            JSON.stringify({
              ok: true,
              sessionId: 'sess-home-1',
              fence: 1,
              working: false,
              entries: [
                {
                  id: 'a-rich',
                  kind: 'message',
                  role: 'assistant',
                  text: [
                    '| 時間枠 | タスク | 状態 |',
                    '|---|---|---|',
                    '| 18:00 | [App.tsx](file:///home/user/project/src/app/App.tsx) と [確認URL](https://example.com/check) | **完了** (`52件`) |',
                    '',
                    '![貼り付け確認](./api/chats/sess-home-1/attachment?host=local&token=tok1)',
                  ].join('\n'),
                  visuals: [],
                },
              ],
            }),
            {status: 200, headers: {'content-type': 'application/json'}},
          );
        }
        if (url.includes('/api/chats')) {
          return new Response(
            JSON.stringify({
              ok: true,
              offlineHosts: [],
              groups: [
                {
                  groupKey: 'local::bot-atlas',
                  botId: 'Atlas',
                  orcaBotId: 'bot-atlas',
                  hostId: 'local',
                  hostName: 'local',
                  bot: {
                    id: 'Atlas',
                    orcaBotId: 'bot-atlas',
                    name: 'Atlas',
                    role: 'サンプル',
                    monogram: 'At',
                    toneClass: 'bot-tone-slate',
                  },
                  homeChat: {
                    sessionId: 'sess-home-1',
                    title: 'Home',
                    isHome: true,
                    live: 'idle',
                    unread: false,
                    preview: 'メインの会話',
                    updatedAtMs: Date.now() - 120_000,
                    updatedLabel: '2分前',
                  },
                  subChats: [
                    {
                      sessionId: 'sess-sub-del',
                      title: '不要になった検証スレッド',
                      isHome: false,
                      live: 'idle',
                      unread: false,
                      preview: '確認完了',
                      updatedAtMs: Date.now() - 60_000,
                      updatedLabel: '1分前',
                    },
                  ],
                  unreadCount: 0,
                  latestAtMs: Date.now() - 60_000,
                },
              ],
            }),
            {status: 200, headers: {'content-type': 'application/json'}},
          );
        }
        return new Response(JSON.stringify({ok: true}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      });

      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');

      await user.click(screen.getByRole('button', {name: /チャット/}));
      const subRow = (await screen.findByText('不要になった検証スレッド')).closest('button')!;

      fireEvent.pointerDown(subRow, {pointerId: 71, clientX: 120, clientY: 180});
      await new Promise((r) => setTimeout(r, 540));
      fireEvent.pointerUp(subRow, {pointerId: 71, clientX: 120, clientY: 180});

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText(/不要になった検証スレッド/)).toBeTruthy();
      await user.click(within(dialog).getByRole('button', {name: 'スレッドを閉じる'}));

      await waitFor(() => {
        expect(closedEndpoints).toHaveLength(1);
        expect(screen.queryByText('不要になった検証スレッド')).toBeNull();
      });

      await user.click(screen.getByText('メインの会話'));
      const table = await screen.findByRole('table');
      expect(within(table).getByRole('columnheader', {name: '時間枠'})).toBeTruthy();
      expect(within(table).getByText('App.tsx')).toBeTruthy();
      expect(within(table).queryByText(/file:\/\/\//)).toBeNull();
      const extLink = within(table).getByRole('link', {name: '確認URL'});
      expect(extLink.getAttribute('href')).toBe('https://example.com/check');
      expect(within(table).getByText('完了').tagName).toBe('STRONG');
      expect(within(table).getByText('52件').tagName).toBe('CODE');
      expect(screen.getByAltText('貼り付け確認')).toBeTruthy();

      const micBtn = await screen.findByRole('button', {name: '音声で入力'});
      await user.click(micBtn);
      await new Promise((r) => setTimeout(r, 40));
      const stopBtn = await screen.findByRole('button', {name: '録音を完了して文字にする'});
      await user.click(stopBtn);

      const chatInput = screen.getByLabelText('ボットへメッセージを送る');
      await waitFor(() => {
        expect(chatInput.textContent).toContain('音声テスト入力です');
      });
    } finally {
      winAny.webkitSpeechRecognition = origSR;
    }
  });

  it('switches bot order between Recent, Most used, and Fixed in Settings and saves it', async () => {
    window.localStorage.setItem(
      'orca-bot-chat:bot-use-counts:v1',
      JSON.stringify({Orion: 15, Atlas: 2, Nova: 1}),
    );

    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats')) {
        return new Response(
          JSON.stringify({
            ok: true,
            offlineHosts: [],
            groups: [
              {
                groupKey: 'local::bot-Nova',
                botId: 'Nova',
                orcaBotId: 'bot-Nova',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Nova',
                  orcaBotId: 'bot-Nova',
                  name: 'Nova',
                  role: 'マーケ',
                  monogram: 'No',
                  toneClass: 'bot-tone-amber',
                },
                homeChat: {
                  sessionId: 'sess-Nova',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: true,
                  preview: 'Nova新着メッセージ',
                  updatedAtMs: 3000,
                  updatedLabel: '1分前',
                },
                subChats: [],
                unreadCount: 1,
                latestAtMs: 3000,
              },
              {
                groupKey: 'local::bot-orion',
                botId: 'Orion',
                orcaBotId: 'bot-orion',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Orion',
                  orcaBotId: 'bot-orion',
                  name: 'Orion',
                  role: '開発環境',
                  monogram: 'Or',
                  toneClass: 'bot-tone-teal',
                },
                homeChat: {
                  sessionId: 'sess-orion',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: false,
                  preview: 'Orionの会話',
                  updatedAtMs: 2000,
                  updatedLabel: '5分前',
                },
                subChats: [
                  {
                    sessionId: 'sess-orion-sub1',
                    title: 'サブスレッドA',
                    isHome: false,
                    live: 'idle',
                    unread: false,
                    preview: 'サブA',
                    updatedAtMs: 1900,
                    updatedLabel: '6分前',
                  },
                  {
                    sessionId: 'sess-orion-sub2',
                    title: 'サブスレッドB',
                    isHome: false,
                    live: 'idle',
                    unread: false,
                    preview: 'サブB',
                    updatedAtMs: 1800,
                    updatedLabel: '7分前',
                  },
                ],
                unreadCount: 0,
                latestAtMs: 2000,
              },
              {
                groupKey: 'local::bot-atlas',
                botId: 'Atlas',
                orcaBotId: 'bot-atlas',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Atlas',
                  orcaBotId: 'bot-atlas',
                  name: 'Atlas',
                  role: 'サンプル',
                  monogram: 'At',
                  toneClass: 'bot-tone-slate',
                },
                homeChat: {
                  sessionId: 'sess-atlas',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: false,
                  preview: 'Atlasの会話',
                  updatedAtMs: 1000,
                  updatedLabel: '10分前',
                },
                subChats: [],
                unreadCount: 0,
                latestAtMs: 1000,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const groupOrder = () =>
      Array.from(document.querySelectorAll('.bot-chat-group')).map((el) =>
        el.getAttribute('aria-label'),
      );

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    await user.click(screen.getByRole('button', {name: /チャット/}));
    await screen.findByText('Nova新着メッセージ');
    expect(groupOrder()).toEqual(['Nova', 'Orion', 'Atlas']);
    expect(screen.queryByRole('button', {name: /ボットの並び順を切り替え/})).toBeNull();

    await user.click(screen.getByRole('button', {name: '設定'}));
    const sortGroup = await screen.findByRole('radiogroup', {name: 'ボットの並び順'});
    await user.click(within(sortGroup).getByRole('radio', {name: 'よく使う順'}));
    await waitFor(() => {
      expect(groupOrder()).toEqual(['Orion', 'Atlas', 'Nova']);
    });

    await user.click(within(sortGroup).getByRole('radio', {name: '固定順'}));
    await waitFor(() => {
      expect(groupOrder()).toEqual(['Atlas', 'Nova', 'Orion']);
    });
    expect(window.localStorage.getItem('orca-bot-chat:chat-sort')).toBe('fixed');

    expect(screen.getByText('サブスレッドA')).toBeTruthy();
    expect(screen.getByText('サブスレッドB')).toBeTruthy();

    const subLimitGroup = await screen.findByRole('radiogroup', {name: 'サブチャット表示数'});
    await user.click(within(subLimitGroup).getByRole('radio', {name: '1件'}));
    expect(window.localStorage.getItem('orca-bot-chat:subchat-limit')).toBe('1');
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.getByText('サブスレッドA')).toBeTruthy();
      expect(screen.queryByText('サブスレッドB')).toBeNull();
      expect(screen.getByText('他 1 件のサブチャットを表示')).toBeTruthy();
    });
  });

  it('opens Settings and shortcuts with a fixed header and vertically scrollable content', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    await user.click(screen.getByRole('button', {name: '設定'}));
    const settingsDialog = await screen.findByRole('dialog');
    expect(within(settingsDialog).getByText('固定順のボットの並び')).toBeTruthy();
    expect(settingsDialog.querySelector('.astryx-layout')?.getAttribute('data-height')).toBe(
      'fill',
    );
    expect(settingsDialog.querySelector('.astryx-layout-content')).not.toBeNull();

    await user.click(
      within(settingsDialog).getByRole('button', {name: 'ショートカット一覧（?）'}),
    );
    await waitFor(() => {
      expect(screen.queryByRole('heading', {name: '設定'})).toBeNull();
    });
    const shortcutsDialog = await screen.findByRole('dialog');
    expect(within(shortcutsDialog).getByRole('heading', {name: 'キーボード操作'})).toBeTruthy();
    expect(shortcutsDialog.querySelector('.astryx-layout')?.getAttribute('data-height')).toBe(
      'fill',
    );
    expect(within(shortcutsDialog).getByText('キーボード操作一覧を開く')).toBeTruthy();
  });

  it('shows the app version at the bottom of Settings', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      return jsonRes({ok: true});
    });
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
      version: string;
    };
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: '設定'}));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(new RegExp(pkg.version.replace(/\./g, '\\.'))),
    ).toBeTruthy();
  });

  it('creates a monogram and color from the name for bots without a profile', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({
          ok: true,
          mode: 'live',
          bots: {
            Atlas: {id: 'Atlas', orcaBotId: 'bot-atlas', name: 'Atlas', hostId: 'local', hostName: 'local'},
          },
          items: [
            {
              uid: 'fallback-1',
              number: 1,
              botId: 'Atlas',
              orcaBotId: 'bot-atlas',
              project: '確認',
              title: '確認',
              questionId: 'q-1',
              question: '確認事項',
              summary: '要約',
              fullContext: '背景',
              options: [{label: '進める'}],
              links: [],
              updatedAtMinutesAgo: 1,
              updatedLabel: '1分前',
              unread: false,
              status: 'needs_you',
            },
          ],
        });
      }
      return jsonRes({ok: true});
    });
    render(<App />);
    await screen.findByText('確認事項');
    const avatar = document.querySelector('.bot-filter-bar .bot-avatar');
    expect(avatar?.classList.contains('bot-tone-teal')).toBe(true);
    expect(avatar?.textContent).toBe('At');
  });

  it('reordering fixed bot order in Settings updates chat list and filter immediately and saves', async () => {
    window.localStorage.setItem('orca-bot-chat:chat-sort', 'fixed');
    const chatGroups = [
      sampleChatGroup('Atlas', 3000),
      sampleChatGroup('Nova', 2000),
      sampleChatGroup('Scout', 1000),
    ];

    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({ok: true, mode: 'live', bots: SAMPLE_BOTS, items: sampleInboxItems});
      }
      if (url.includes('/api/chats')) {
        return jsonRes({ok: true, offlineHosts: [], groups: chatGroups});
      }
      return jsonRes({ok: true});
    });

    const tabValues = (root: ParentNode) =>
      Array.from(root.querySelectorAll<HTMLElement>('.bot-filter-bar [data-tab-value]')).map(
        (el) => el.dataset.tabValue,
      );
    const groupOrder = () =>
      Array.from(document.querySelectorAll('.bot-chat-group')).map((el) =>
        el.getAttribute('aria-label'),
      );

    const user = userEvent.setup();
    const {unmount} = render(<App />);
    await screen.findByText('Atlasの確認');
    const inboxPane = document.querySelector('.app-tab-pane:not(.app-tab-pane-hidden)')!;
    expect(tabValues(inboxPane)).toEqual(['all', 'Atlas', 'Nova', 'Scout']);

    await user.click(screen.getByRole('button', {name: /チャット/}));
    await screen.findByText('Atlasの会話');
    expect(groupOrder()).toEqual(['Atlas', 'Nova', 'Scout']);
    const chatsPane = document.querySelector('.app-tab-pane:not(.app-tab-pane-hidden)')!;
    expect(tabValues(chatsPane)).toEqual([
      'all',
      'local::bot-atlas',
      'local::bot-nova',
      'local::bot-scout',
    ]);

    await user.click(screen.getByRole('button', {name: '設定'}));
    const dialog = await screen.findByRole('dialog');
    const sortGroup = await within(dialog).findByRole('radiogroup', {name: 'ボットの並び順'});
    expect(
      within(sortGroup).getByRole('radio', {name: '固定順'}).getAttribute('aria-checked'),
    ).toBe('true');
    expect(
      Array.from(dialog.querySelectorAll<HTMLElement>('[data-bot-order-row]')).map((row) =>
        row.getAttribute('data-bot-order-row'),
      ),
    ).toEqual(['Atlas', 'Nova', 'Scout']);

    await user.click(within(dialog).getByRole('button', {name: 'Nova を上へ移動'}));
    const expectedOrder = ['Nova', 'Atlas', 'Scout'];
    await waitFor(() => {
      expect(window.localStorage.getItem(BOT_ORDER_KEY)).toBe(JSON.stringify(expectedOrder));
    });
    await waitFor(() => expect(groupOrder()).toEqual(['Nova', 'Atlas', 'Scout']));
    expect(tabValues(chatsPane)).toEqual([
      'all',
      'local::bot-nova',
      'local::bot-atlas',
      'local::bot-scout',
    ]);
    const hiddenInboxPane = document.querySelector('.app-tab-pane-hidden')!;
    expect(tabValues(hiddenInboxPane)).toEqual(['all', 'Nova', 'Atlas', 'Scout']);

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getByRole('button', {name: /対応待ち/}));
    const visibleInboxPane = document.querySelector('.app-tab-pane:not(.app-tab-pane-hidden)')!;
    expect(tabValues(visibleInboxPane)).toEqual(['all', 'Nova', 'Atlas', 'Scout']);

    unmount();
    render(<App />);
    await screen.findByText('Atlasの確認');
    const reloadedInbox = document.querySelector('.app-tab-pane:not(.app-tab-pane-hidden)')!;
    expect(tabValues(reloadedInbox)).toEqual(['all', 'Nova', 'Atlas', 'Scout']);
  });

  it('reorders bots in Settings with the drag handle too', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({ok: true, mode: 'live', bots: SAMPLE_BOTS, items: sampleInboxItems});
      }
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('Atlasの確認');
    await user.click(screen.getByRole('button', {name: '設定'}));
    const dialog = await screen.findByRole('dialog');
    const list = dialog.querySelector<HTMLElement>('.bot-order-list')!;
    expect(list).not.toBeNull();
    expect(
      Array.from(list.querySelectorAll<HTMLElement>('[data-bot-order-row]')).map((row) =>
        row.getAttribute('data-bot-order-row'),
      ),
    ).toEqual(['Atlas', 'Nova', 'Scout']);

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const row = this.matches('[data-bot-order-row]')
        ? this
        : (this.closest('[data-bot-order-row]') as HTMLElement | null);
      if (row) {
        const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-bot-order-row]'));
        const index = rows.indexOf(row);
        const top = index * 40;
        return {
          top,
          bottom: top + 40,
          left: 0,
          right: 200,
          width: 200,
          height: 40,
          x: 0,
          y: top,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        width: 0,
        height: 0,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    });

    const handle = within(dialog).getByRole('button', {name: 'Atlas をドラッグして並び替え'});
    fireEvent.pointerDown(handle, {pointerId: 7, button: 0, clientY: 290});
    fireEvent.pointerMove(window, {pointerId: 7, clientY: 330});
    fireEvent.pointerMove(window, {pointerId: 7, clientY: 390});
    fireEvent.pointerUp(window, {pointerId: 7, clientY: 390});

    const expectedOrder = ['Nova', 'Scout', 'Atlas'];
    await waitFor(() => {
      expect(
        Array.from(dialog.querySelectorAll<HTMLElement>('[data-bot-order-row]')).map((row) =>
          row.getAttribute('data-bot-order-row'),
        ),
      ).toEqual(expectedOrder);
    });
    expect(window.localStorage.getItem(BOT_ORDER_KEY)).toBe(JSON.stringify(expectedOrder));
  });

  it('breaks ties in Recent and Most used by the configured bot order', async () => {
    window.localStorage.setItem('orca-bot-chat:chat-sort', 'recent');
    window.localStorage.setItem(BOT_ORDER_KEY, JSON.stringify(['Scout', 'Nova', 'Atlas']));
    const chatGroups = [
      sampleChatGroup('Atlas', 1000),
      sampleChatGroup('Nova', 1000),
      sampleChatGroup('Scout', 1000),
    ];

    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/chats')) {
        return jsonRes({ok: true, offlineHosts: [], groups: chatGroups});
      }
      return jsonRes({ok: true});
    });

    const groupOrder = () =>
      Array.from(document.querySelectorAll('.bot-chat-group')).map((el) =>
        el.getAttribute('aria-label'),
      );
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await screen.findByText('Atlasの会話');
    await waitFor(() => expect(groupOrder()).toEqual(['Scout', 'Nova', 'Atlas']));

    await user.click(screen.getByRole('button', {name: '設定'}));
    const dialog = await screen.findByRole('dialog');
    const sortGroup = await within(dialog).findByRole('radiogroup', {name: 'ボットの並び順'});
    await user.click(within(sortGroup).getByRole('radio', {name: 'よく使う順'}));
    await waitFor(() => expect(groupOrder()).toEqual(['Scout', 'Nova', 'Atlas']));
  });

  it('changing sort and bot order keeps the open chat, bot filter, and unread NEW divider', async () => {
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('min-width: 768px'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    try {
      const groups = [
        sampleChatGroup('Atlas', 3000),
        sampleChatGroup('Nova', 2000, [
          {
            sessionId: 'sess-nova-unread',
            title: '未読の会話',
            isHome: false,
            live: 'idle',
            unread: false,
            preview: '新着のプレビュー',
            updatedAtMs: 900,
            updatedLabel: '12分前',
          },
        ]),
        sampleChatGroup('Scout', 1000),
      ];
      vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
        if (url.includes('/seen') && init?.method === 'POST') return jsonRes({ok: true});
        if (url.includes('/api/chats/sess-nova-unread')) {
          return jsonRes({
            ok: true,
            sessionId: 'sess-nova-unread',
            fence: 3,
            working: false,
            firstUnreadEntryId: 'entry-new',
            entries: [
              {
                id: 'entry-old',
                kind: 'message',
                role: 'assistant',
                text: '既読の返答',
                visuals: [],
              },
              {
                id: 'entry-new',
                kind: 'message',
                role: 'assistant',
                text: '未読の返答',
                visuals: [],
              },
            ],
          });
        }
        if (url.includes('/api/chats/')) {
          return jsonRes({
            ok: true,
            sessionId: 'other-home',
            fence: 1,
            working: false,
            firstUnreadEntryId: null,
            entries: [
              {
                id: 'home-entry',
                kind: 'message',
                role: 'assistant',
                text: 'ホームの返答',
                visuals: [],
              },
            ],
          });
        }
        if (url.includes('/api/chats')) {
          return jsonRes({ok: true, offlineHosts: [], groups});
        }
        return jsonRes({ok: true});
      });

      const user = userEvent.setup();
      render(<App />);
      await screen.findAllByText('この内容で進めてよいですか？');
      await user.click(screen.getByRole('button', {name: /チャット/}));
      await screen.findByText('ホームの返答');
      const pane = document.querySelector<HTMLElement>('.app-tab-pane:not(.app-tab-pane-hidden)')!;
      const novaTab = pane.querySelector<HTMLElement>('[data-tab-value="local::bot-nova"]');
      expect(novaTab).not.toBeNull();
      await user.click(novaTab!);
      await waitFor(() => {
        expect(
          pane.querySelector('[data-tab-value="local::bot-nova"]')?.getAttribute('aria-selected'),
        ).toBe('true');
      });
      await user.click(await screen.findByText('未読の会話'));
      expect(await screen.findByText('未読の返答')).toBeTruthy();
      const stream = document.querySelector<HTMLElement>('.chat-stream');
      expect(stream).not.toBeNull();
      const divider = stream!.querySelector<HTMLElement>('[data-unread-divider="true"]');
      expect(divider).not.toBeNull();

      await user.click(screen.getByRole('button', {name: '設定'}));
      const dialog = await screen.findByRole('dialog');
      const sortGroup = await within(dialog).findByRole('radiogroup', {name: 'ボットの並び順'});
      await user.click(within(sortGroup).getByRole('radio', {name: '固定順'}));
      await user.click(within(dialog).getByRole('button', {name: 'Nova を上へ移動'}));

      await waitFor(() => {
        expect(
          pane.querySelector('[data-tab-value="local::bot-nova"]')?.getAttribute('aria-selected'),
        ).toBe('true');
      });
      expect(document.querySelector('.chat-stream')).toBe(stream);
      expect(within(pane).getByText('未読の返答')).toBeTruthy();
      expect(within(pane).getByText('既読の返答')).toBeTruthy();
      expect(document.querySelectorAll('[data-unread-divider="true"]').length).toBe(1);
      expect(stream!.querySelector('[data-unread-divider="true"]')).toBe(divider);
      expect(divider!.textContent).toContain('NEW');

      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(document.querySelector('.chat-stream')).toBe(stream);
      expect(within(pane).getByText('未読の返答')).toBeTruthy();
      expect(
        pane.querySelector('[data-tab-value="local::bot-nova"]')?.getAttribute('aria-selected'),
      ).toBe('true');
      expect(document.querySelectorAll('[data-unread-divider="true"]').length).toBe(1);
    } finally {
      Object.defineProperty(window, 'matchMedia', {configurable: true, value: origMatchMedia});
    }
  });

  it('accepts pasted images from mobile keyboards (DOM img in contentEditable, clipboardData.items) and retries a failed bot icon', async () => {
    const {fireEvent} = await import('@testing-library/react');
    const sentBodies: Array<Record<string, unknown>> = [];

    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(
          JSON.stringify({
            ...SAMPLE_LIVE_PAYLOAD,
            bots: {
              ...SAMPLE_LIVE_PAYLOAD.bots,
              Atlas: {
                ...SAMPLE_LIVE_PAYLOAD.bots.Atlas,
                avatarUrl: './api/bots/Atlas/avatar?rev=3',
              },
            },
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.split('?')[0].endsWith('/api/chats')) {
        return new Response(
          JSON.stringify({
            ok: true,
            offlineHosts: [],
            groups: [
              {
                groupKey: 'local::bot-atlas',
                botId: 'Atlas',
                orcaBotId: 'bot-atlas',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Atlas',
                  orcaBotId: 'bot-atlas',
                  name: 'Atlas',
                  role: 'サンプル',
                  monogram: 'At',
                  toneClass: 'bot-tone-slate',
                  avatarUrl: './api/bots/Atlas/avatar?rev=3',
                },
                homeChat: {
                  sessionId: 'sess-atlas-home',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: false,
                  preview: 'テスト会話',
                  updatedAtMs: 1000,
                  updatedLabel: '1分前',
                },
                subChats: [],
                unreadCount: 0,
                latestAtMs: 1000,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/api/chats/sess-atlas-home/send') && init?.method === 'POST') {
        sentBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return new Response(JSON.stringify({ok: true, operationId: 'op-ime-img'}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/chats/sess-atlas-home')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionId: 'sess-atlas-home',
            fence: 1,
            working: false,
            entries: [],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    const firstAvatarImg = document.querySelector('img.bot-avatar-img') as HTMLImageElement | null;
    expect(firstAvatarImg).not.toBeNull();
    fireEvent.error(firstAvatarImg!);
    await waitFor(
      () => {
        const retriedImg = document.querySelector(
          'img.bot-avatar-img[src*="retry=1"]',
        ) as HTMLImageElement | null;
        expect(retriedImg).not.toBeNull();
      },
      {timeout: 2500},
    );

    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('テスト会話'));

    const composer = await screen.findByLabelText('ボットへメッセージを送る');
    expect(composer.getAttribute('contenteditable')).toBe('true');

    const tinyPngB64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const insertedImg = document.createElement('img');
    insertedImg.setAttribute('src', `data:image/png;base64,${tinyPngB64}`);
    composer.appendChild(insertedImg);
    fireEvent.input(composer);

    await waitFor(() => {
      expect(composer.querySelector('img')).toBeNull();
      expect(screen.getByRole('list', {name: '添付予定のファイル'})).toBeTruthy();
    });

    const itemFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'gboard-clip.png', {
      type: 'image/png',
    });
    fireEvent.paste(composer, {
      clipboardData: {
        files: [],
        items: [
          {
            kind: 'file',
            type: 'image/png',
            getAsFile: () => itemFile,
          },
        ],
        getData: () => '',
      },
    });

    await waitFor(() => {
      const strip = screen.getByRole('list', {name: '添付予定のファイル'});
      expect(within(strip).getAllByRole('listitem')).toHaveLength(2);
    });

    await user.click(screen.getByRole('button', {name: 'メッセージを送信'}));
    await waitFor(() => expect(sentBodies).toHaveLength(1));
    const atts = sentBodies[0]?.attachments as Array<{mimeType: string; contentBase64: string}>;
    expect(atts).toHaveLength(2);
    expect(atts[0]?.mimeType).toBe('image/png');
    expect(atts[1]?.mimeType).toBe('image/png');
  });

  it('shows queued messages in chat, expands thought/tool/diff steps, and marks the opened chat seen', async () => {
    const seenCalls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/chats/sess-flow-1/seen') && init?.method === 'POST') {
        seenCalls.push(url);
        return new Response(JSON.stringify({ok: true}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify(SAMPLE_LIVE_PAYLOAD), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.split('?')[0].endsWith('/api/chats')) {
        return new Response(
          JSON.stringify({
            ok: true,
            offlineHosts: [],
            groups: [
              {
                groupKey: 'local::bot-atlas',
                botId: 'Atlas',
                orcaBotId: 'bot-atlas',
                hostId: 'local',
                hostName: 'local',
                bot: SAMPLE_LIVE_PAYLOAD.bots.Atlas,
                homeChat: {
                  sessionId: 'sess-flow-1',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: true,
                  preview: '処理フロー確認',
                  updatedAtMs: 1000,
                  updatedLabel: 'たった今',
                },
                subChats: [],
                unreadCount: 1,
                latestAtMs: 1000,
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      if (url.includes('/api/chats/sess-flow-1')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sessionId: 'sess-flow-1',
            fence: 5,
            working: true,
            entries: [
              {
                id: 'u1',
                kind: 'message',
                role: 'user',
                text: '原因を調べて修正して',
                visuals: [],
              },
              {
                id: 'act-1',
                kind: 'activity',
                count: 3,
                tools: ['read_file'],
                steps: [
                  {kind: 'thought', label: '思考', detail: 'ログと設定ファイルを確認します。'},
                  {kind: 'tool', label: 'read_file', detail: 'orcaRpc.mjs'},
                  {kind: 'diff', label: 'diff', detail: 'ChatsView.tsx'},
                ],
              },
              {
                id: 'queued-q1',
                kind: 'message',
                role: 'user',
                queued: true,
                text: '終わったらテストも回して',
                visuals: [],
              },
            ],
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      }
      return new Response(JSON.stringify({ok: true}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('処理フロー確認'));

    expect(await screen.findByText('終わったらテストも回して')).toBeTruthy();
    expect(screen.getByText('送信待ち')).toBeTruthy();

    const stepToggle = screen.getByRole('button', {name: /作業ステップ 3件/});
    expect(stepToggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('ログと設定ファイルを確認します。')).toBeNull();

    await user.click(stepToggle);
    expect(stepToggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('ログと設定ファイルを確認します。')).toBeTruthy();
    expect(screen.getByText('orcaRpc.mjs')).toBeTruthy();
    expect(screen.getByText('ChatsView.tsx')).toBeTruthy();
    await waitFor(() => {
      expect(seenCalls).toHaveLength(1);
    });
  });

  const setupQueuedSendChatMock = ({
    canSend,
    respondQueuedSend,
  }: {
    canSend: boolean;
    respondQueuedSend: () => Response;
  }) => {
    const state = {
      queued: [
        {messageId: 'qm-1', text: '日焼け止めも入れて'},
        {messageId: 'qm-2', text: '帰りのバスの時刻もメモして'},
      ],
      sent: [] as Array<{messageId: string; text: string}>,
      queuedSendCalls: [] as Array<Record<string, unknown>>,
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const path = url.split('?')[0];
      if (path.endsWith('/api/chats/sess-queued/queued-message-send') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        state.queuedSendCalls.push(body);
        const response = respondQueuedSend();
        if (response.ok) {
          const index = state.queued.findIndex((message) => message.messageId === body.messageId);
          if (index >= 0) {
            const [moved] = state.queued.splice(index, 1);
            state.sent.push(moved);
          }
        }
        return response;
      }
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/seen') && init?.method === 'POST') return jsonRes({ok: true});
      if (path.endsWith('/api/chats')) {
        return jsonRes({
          ok: true,
          offlineHosts: [],
          groups: [
            {
              groupKey: 'local::bot-atlas',
              botId: 'Atlas',
              orcaBotId: 'bot-atlas',
              hostId: 'local',
              hostName: 'local',
              bot: SAMPLE_LIVE_PAYLOAD.bots.Atlas,
              homeChat: {
                sessionId: 'sess-queued',
                title: 'Home',
                isHome: true,
                live: 'replying',
                unread: false,
                preview: '送信待ちの確認',
                updatedAtMs: 1000,
                updatedLabel: 'たった今',
              },
              subChats: [],
              unreadCount: 0,
              latestAtMs: 1000,
            },
          ],
        });
      }
      if (path.endsWith('/api/chats/sess-queued')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-queued',
          fence: 5,
          working: true,
          queuedMessageSendSupported: canSend,
          entries: [
            {id: 'u1', kind: 'message', role: 'user', text: '原因を調べて修正して', visuals: []},
            ...state.sent.map((message) => ({
              id: `sent-${message.messageId}`,
              kind: 'message',
              role: 'user',
              text: message.text,
              visuals: [],
            })),
            ...state.queued.map((message) => ({
              id: `queued-${message.messageId}`,
              kind: 'message',
              role: 'user',
              queued: true,
              queuedMessageId: message.messageId,
              text: message.text,
              visuals: [],
            })),
          ],
        });
      }
      return jsonRes({ok: true});
    });
    return state;
  };

  it('shows Send now on each queued bubble and sends only the pressed one, clearing its queued badge', async () => {
    const state = setupQueuedSendChatMock({
      canSend: true,
      respondQueuedSend: () => jsonRes({ok: true}),
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('送信待ちの確認'));

    expect(await screen.findByText('日焼け止めも入れて')).toBeTruthy();
    expect(screen.getByText('帰りのバスの時刻もメモして')).toBeTruthy();
    expect(screen.getAllByText('送信待ち')).toHaveLength(2);
    expect(screen.getByRole('button', {name: 'いま送る: 日焼け止めも入れて'})).toBeTruthy();

    await user.click(screen.getByRole('button', {name: 'いま送る: 帰りのバスの時刻もメモして'}));

    await waitFor(() => {
      expect(state.queuedSendCalls).toEqual([
        {
          hostId: 'local',
          orcaBotId: 'bot-atlas',
          messageId: 'qm-2',
          expectedRuntimeFence: 5,
        },
      ]);
    });
    await waitFor(() => {
      expect(screen.getAllByText('送信待ち')).toHaveLength(1);
    });
    expect(screen.queryByRole('button', {name: 'いま送る: 帰りのバスの時刻もメモして'})).toBeNull();
    expect(screen.getByRole('button', {name: 'いま送る: 日焼け止めも入れて'})).toBeTruthy();
    expect(screen.getByText('帰りのバスの時刻もメモして')).toBeTruthy();
  });

  it('shows the reason when Send now fails and keeps the queued badge and button', async () => {
    const state = setupQueuedSendChatMock({
      canSend: true,
      respondQueuedSend: () =>
        new Response(
          JSON.stringify({ok: false, error: 'This queued message was already sent.'}),
          {status: 502, headers: {'content-type': 'application/json'}},
        ),
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('送信待ちの確認'));
    await user.click(await screen.findByRole('button', {name: 'いま送る: 日焼け止めも入れて'}));

    const errorText = await screen.findByText(
      '送れませんでした: This queued message was already sent.',
    );
    expect(errorText.closest('[role="alert"]')).toBeTruthy();
    expect(state.queuedSendCalls).toHaveLength(1);
    expect(screen.getAllByText('送信待ち')).toHaveLength(2);
    expect(screen.getByRole('button', {name: 'いま送る: 日焼け止めも入れて'})).toBeTruthy();
    expect(screen.getByText('日焼け止めも入れて')).toBeTruthy();
  });

  it('hides Send now when Orca does not support sending queued messages and shows only the queued badge', async () => {
    setupQueuedSendChatMock({canSend: false, respondQueuedSend: () => jsonRes({ok: true})});
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('送信待ちの確認'));

    expect(await screen.findByText('日焼け止めも入れて')).toBeTruthy();
    expect(screen.getAllByText('送信待ち')).toHaveLength(2);
    expect(screen.queryByRole('button', {name: /いま送る/})).toBeNull();
  });

  const makeChatHistoryFetchMock = () => {
    const seenCalls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/seen') && init?.method === 'POST') {
        seenCalls.push(url);
        return jsonRes({ok: true});
      }
      if (url.includes('/api/chats/sess-orion-home')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-orion-home',
          fence: 1,
          working: false,
          entries: [
            {id: 'home-a', kind: 'message', role: 'assistant', text: 'ホームの返答', visuals: []},
          ],
        });
      }
      if (url.includes('/api/chats/sess-orion-sub')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-orion-sub',
          fence: 2,
          working: false,
          entries: [
            {id: 'sub-a', kind: 'message', role: 'assistant', text: 'サブの返答', visuals: []},
          ],
        });
      }
      if (url.includes('/api/chats')) {
        return jsonRes({
          ok: true,
          offlineHosts: [],
          groups: [
            {
              groupKey: 'local::bot-orion',
              botId: 'Orion',
              orcaBotId: 'bot-orion',
              hostId: 'local',
              hostName: 'local',
              bot: {
                id: 'Orion',
                orcaBotId: 'bot-orion',
                name: 'Orion',
                role: '開発環境',
                monogram: 'Or',
                toneClass: 'bot-tone-teal',
              },
              homeChat: {
                sessionId: 'sess-orion-home',
                title: 'Home',
                isHome: true,
                live: 'idle',
                unread: false,
                preview: 'ホームのプレビュー',
                updatedAtMs: Date.now() - 300_000,
                updatedLabel: '5分前',
              },
              subChats: [
                {
                  sessionId: 'sess-orion-sub',
                  title: 'サブ会話',
                  isHome: false,
                  live: 'idle',
                  unread: false,
                  preview: 'サブのプレビュー',
                  updatedAtMs: Date.now() - 60_000,
                  updatedLabel: '1分前',
                },
              ],
              unreadCount: 0,
              latestAtMs: Date.now() - 60_000,
            },
          ],
        });
      }
      return jsonRes({ok: true});
    });
    return {seenCalls};
  };

  it('mobile chat detail returns to list on OS back, closes confirm dialog first, and in-app back adds no history', async () => {
    const BASE = {testBase: 'chat-history'};
    window.history.pushState(BASE, '', '/?lang=ja');
    makeChatHistoryFetchMock();
    const goSpy = vi.spyOn(window.history, 'go');
    const backSpy = vi.spyOn(window.history, 'back');
    const {fireEvent} = await import('@testing-library/react');

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    const baseLength = window.history.length;

    await user.click(await screen.findByText('ホームのプレビュー'));
    await screen.findByRole('log', {name: '会話の履歴'});
    await waitFor(() => expect(window.history.length).toBe(baseLength + 1));
    expect(window.history.state).not.toEqual(BASE);

    goSpy.mockClear();
    backSpy.mockClear();
    act(() => {
      window.history.back();
    });
    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    await waitFor(() => expect(screen.queryByRole('log', {name: '会話の履歴'})).toBeNull());
    expect(goSpy).not.toHaveBeenCalled();
    expect(backSpy).toHaveBeenCalledTimes(1);

    await user.click(await screen.findByText('ホームのプレビュー'));
    await screen.findByRole('log', {name: '会話の履歴'});
    await waitFor(() => expect(window.history.length).toBe(baseLength + 1));

    const subTab = await screen.findByRole('tab', {name: 'サブ会話'});
    fireEvent.pointerDown(subTab, {pointerId: 91, clientX: 120, clientY: 100});
    await new Promise((r) => setTimeout(r, 540));
    fireEvent.pointerUp(subTab, {pointerId: 91, clientX: 120, clientY: 100});
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('スレッドを閉じますか？')).toBeTruthy();
    await waitFor(() => expect(window.history.length).toBe(baseLength + 2));

    goSpy.mockClear();
    backSpy.mockClear();
    act(() => {
      window.history.back();
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('log', {name: '会話の履歴'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).not.toEqual(BASE));
    expect(goSpy).not.toHaveBeenCalled();
    expect(backSpy).toHaveBeenCalledTimes(1);

    goSpy.mockClear();
    backSpy.mockClear();
    act(() => {
      window.history.back();
    });
    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    await waitFor(() => expect(screen.queryByRole('log', {name: '会話の履歴'})).toBeNull());
    expect(goSpy).not.toHaveBeenCalled();
    expect(backSpy).toHaveBeenCalledTimes(1);

    await user.click(await screen.findByText('ホームのプレビュー'));
    await screen.findByRole('log', {name: '会話の履歴'});
    await waitFor(() => expect(window.history.length).toBe(baseLength + 1));
    goSpy.mockClear();
    backSpy.mockClear();
    await user.click(screen.getByRole('button', {name: '一覧へ戻る'}));
    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    expect(goSpy.mock.calls.length + backSpy.mock.calls.length).toBe(1);
  });

  it('closing mobile chat detail via swipe, Esc, or footer tap backtracks one history entry; thread switches add none', async () => {
    const BASE = {testBase: 'chat-history-2'};
    window.history.pushState(BASE, '', '/?lang=ja');
    makeChatHistoryFetchMock();
    const goSpy = vi.spyOn(window.history, 'go');
    const backSpy = vi.spyOn(window.history, 'back');
    const {fireEvent} = await import('@testing-library/react');

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    const baseLength = window.history.length;

    await user.click(await screen.findByText('ホームのプレビュー'));
    const historyLog = await screen.findByRole('log', {name: '会話の履歴'});
    await waitFor(() => expect(window.history.length).toBe(baseLength + 1));
    fireEvent.pointerDown(historyLog, {pointerId: 101, clientX: 16, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 101, clientX: 170, clientY: 264});
    fireEvent.pointerUp(historyLog, {pointerId: 101, clientX: 170, clientY: 264});
    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    await waitFor(() => expect(screen.queryByRole('log', {name: '会話の履歴'})).toBeNull());

    await user.click(await screen.findByText('ホームのプレビュー'));
    await screen.findByRole('log', {name: '会話の履歴'});
    await waitFor(() => expect(window.history.state).not.toEqual(BASE));
    fireEvent.keyDown(window, {key: 'Escape'});
    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    await waitFor(() => expect(screen.queryByRole('log', {name: '会話の履歴'})).toBeNull());

    await user.click(await screen.findByText('ホームのプレビュー'));
    await screen.findByRole('log', {name: '会話の履歴'});
    await waitFor(() => expect(window.history.state).not.toEqual(BASE));
    await user.click(screen.getByRole('button', {name: 'チャット'}));
    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    await waitFor(() => expect(screen.queryByRole('log', {name: '会話の履歴'})).toBeNull());

    await user.click(await screen.findByText('ホームのプレビュー'));
    await screen.findByRole('log', {name: '会話の履歴'});
    await waitFor(() => expect(window.history.length).toBe(baseLength + 1));
    await user.click(screen.getByRole('tab', {name: 'サブ会話'}));
    await screen.findByText('サブの返答');
    await waitFor(() => {
      expect(window.history.length).toBe(baseLength + 1);
      const layerKeys = window.history.state?.__orcaOverlay?.layers?.map(
        (layer: {key?: string}) => layer.key,
      );
      expect(layerKeys).toHaveLength(1);
      expect(layerKeys?.[0]).toMatch(/^[0-9a-f]{16}$/);
      expect(JSON.stringify(window.history.state)).not.toContain('sess-orion-sub');
    });

    goSpy.mockClear();
    backSpy.mockClear();
    act(() => {
      window.history.back();
    });
    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    expect(goSpy).not.toHaveBeenCalled();
    expect(backSpy).toHaveBeenCalledTimes(1);
    expect(goSpy).not.toHaveBeenCalled();
  });

  it('mobile Needs You detail and quick sheet return to list on OS back and in-app back adds no history', async () => {
    const BASE = {testBase: 'inbox-history'};
    window.history.pushState(BASE, '', '/?lang=ja');
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      return jsonRes({ok: true});
    });
    const goSpy = vi.spyOn(window.history, 'go');
    const backSpy = vi.spyOn(window.history, 'back');
    const user = userEvent.setup();

    const first = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await screen.findByRole('button', {name: /進める/});
    await waitFor(() => expect(window.history.state).not.toEqual(BASE));

    goSpy.mockClear();
    backSpy.mockClear();
    act(() => {
      window.history.back();
    });
    expect(await screen.findByRole('heading', {name: '対応待ち'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    await waitFor(() => expect(screen.queryByRole('button', {name: /進める/})).toBeNull());
    expect(goSpy).not.toHaveBeenCalled();
    expect(backSpy).toHaveBeenCalledTimes(1);

    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await screen.findByRole('button', {name: /進める/});
    await waitFor(() => expect(window.history.state).not.toEqual(BASE));
    goSpy.mockClear();
    backSpy.mockClear();
    await user.click(screen.getByRole('button', {name: '一覧へ戻る'}));
    expect(await screen.findByRole('heading', {name: '対応待ち'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    expect(goSpy.mock.calls.length + backSpy.mock.calls.length).toBe(1);

    first.unmount();
    localStorage.setItem('orca-bot-chat:open-style', 'sheet');
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await screen.findByRole('dialog');
    await waitFor(() => expect(window.history.state).not.toEqual(BASE));
    goSpy.mockClear();
    backSpy.mockClear();
    act(() => {
      window.history.back();
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByRole('heading', {name: '対応待ち'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    expect(goSpy).not.toHaveBeenCalled();
    expect(backSpy).toHaveBeenCalledTimes(1);
  });

  it('iPad landscape and PC split do not push mobile-back history when selecting items or threads', async () => {
    const BASE = {testBase: 'split-history'};
    window.history.pushState(BASE, '', '/?lang=ja');
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('min-width: 768px'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    makeChatHistoryFetchMock();
    try {
      const user = userEvent.setup();
      const baseLength = window.history.length;
      render(<App />);
      await screen.findByRole('button', {name: /進める/});
      expect(window.history.state).toEqual(BASE);
      expect(window.history.length).toBe(baseLength);

      await user.click(screen.getByText('ログインをお願いできますか？'));
      await screen.findByRole('button', {name: /ログイン完了/});
      expect(window.history.state).toEqual(BASE);
      expect(window.history.length).toBe(baseLength);

      await user.click(screen.getByRole('button', {name: /チャット/}));
      await user.click(await screen.findByText('サブのプレビュー'));
      await screen.findByText('サブの返答');
      expect(window.history.state).toEqual(BASE);
      expect(window.history.length).toBe(baseLength);
    } finally {
      Object.defineProperty(window, 'matchMedia', {configurable: true, value: origMatchMedia});
    }
  });

  it('unread thread sends mark-seen after GET, shows NEW divider at first unread and scrolls there, clears on send/switch', async () => {
    const scrollCalls: Array<{el: Element; arg: unknown}> = [];
    const proto = Element.prototype as unknown as {scrollIntoView?: (arg?: unknown) => void};
    const originalScrollIntoView = proto.scrollIntoView;
    proto.scrollIntoView = function (this: Element, arg?: unknown) {
      scrollCalls.push({el: this, arg});
    };
    try {
      const order: string[] = [];
      const seenCalls: string[] = [];
      const getUrls: string[] = [];
      let getCount = 0;
      let getResolved = false;
      let resolveFirstGet: (() => void) | null = null;
      const baseThreadEntries = [
        {id: 'u1', kind: 'message', role: 'user', text: '最初の質問', visuals: []},
        {id: 'act-1', kind: 'activity', count: 1, tools: ['read_file']},
        {id: 'prev-a', kind: 'message', role: 'assistant', text: '前回の返答', visuals: []},
        {id: 'u2', kind: 'message', role: 'user', text: '追加の質問', visuals: []},
        {id: 'act-2', kind: 'activity', count: 1, tools: ['bash']},
        {id: 'a2', kind: 'message', role: 'assistant', text: '新しい返答', visuals: []},
        {id: 'a3', kind: 'message', role: 'assistant', text: '続きの返答', visuals: []},
      ];
      vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
        if (url.includes('/seen') && init?.method === 'POST') {
          seenCalls.push(url);
          order.push(getResolved ? 'seen-after-resolve' : 'seen-before-resolve');
          return jsonRes({ok: true});
        }
        if (url.includes('/api/chats/sess-unread-1/send') && init?.method === 'POST') {
          return jsonRes({ok: true, operationId: 'op-1'});
        }
        if (url.includes('/api/chats/sess-unread-1')) {
          getCount += 1;
          getUrls.push(url);
          order.push(`get-start-${getCount}`);
          if (getCount === 1) {
            return new Promise<Response>((resolve) => {
              resolveFirstGet = () => {
                getResolved = true;
                order.push('get-resolved-1');
                resolve(
                  jsonRes({
                    ok: true,
                    sessionId: 'sess-unread-1',
                    fence: 1,
                    working: false,
                    firstUnreadEntryId: 'a2',
                    entries: baseThreadEntries,
                  }),
                );
              };
            });
          }
          if (getCount === 2) {
            return jsonRes({
              ok: true,
              sessionId: 'sess-unread-1',
              fence: 2,
              working: false,
              firstUnreadEntryId: null,
              entries: [
                ...baseThreadEntries,
                {id: 'a4', kind: 'message', role: 'assistant', text: '更新で増えた返答', visuals: []},
              ],
            });
          }
          return jsonRes({
            ok: true,
            sessionId: 'sess-unread-1',
            fence: 3,
            working: false,
            firstUnreadEntryId: null,
            entries: [
              ...baseThreadEntries,
              {id: 'a4', kind: 'message', role: 'assistant', text: '更新で増えた返答', visuals: []},
              {id: 'a5', kind: 'message', role: 'assistant', text: '送信後の返信', visuals: []},
            ],
          });
        }
        if (url.includes('/api/chats/sess-read-1')) {
          getUrls.push(url);
          return jsonRes({
            ok: true,
            sessionId: 'sess-read-1',
            fence: 4,
            working: false,
            firstUnreadEntryId: null,
            entries: [
              {id: 'read-a', kind: 'message', role: 'assistant', text: '既読スレッドの返答', visuals: []},
            ],
          });
        }
        if (url.includes('/api/chats')) {
          return jsonRes({
            ok: true,
            offlineHosts: [],
            groups: [
              {
                groupKey: 'local::bot-atlas',
                botId: 'Atlas',
                orcaBotId: 'bot-atlas',
                hostId: 'local',
                hostName: 'local',
                bot: SAMPLE_LIVE_PAYLOAD.bots.Atlas,
                homeChat: {
                  sessionId: 'sess-unread-1',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: true,
                  preview: '未読スレッドの確認',
                  updatedAtMs: 1000,
                  updatedLabel: 'たった今',
                },
                subChats: [
                  {
                    sessionId: 'sess-read-1',
                    title: '既読サブ',
                    isHome: false,
                    live: 'idle',
                    unread: false,
                    preview: '既読サブの確認',
                    updatedAtMs: 900,
                    updatedLabel: 'たった今',
                  },
                ],
                unreadCount: 1,
                latestAtMs: 1000,
              },
            ],
          });
        }
        return jsonRes({ok: true});
      });

      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByRole('button', {name: /チャット/}));
      await user.click(await screen.findByText('未読スレッドの確認'));

      await waitFor(() => expect(getCount).toBe(1));
      expect(getUrls[0]).toContain('unread=1');
      await new Promise((r) => setTimeout(r, 0));
      expect(seenCalls).toHaveLength(0);

      act(() => resolveFirstGet?.());
      await waitFor(() => expect(seenCalls).toHaveLength(1));
      expect(seenCalls[0]).toContain('/api/chats/sess-unread-1/seen');
      expect(order.indexOf('get-resolved-1')).toBeLessThan(order.indexOf('seen-after-resolve'));
      expect(order).not.toContain('seen-before-resolve');

      const divider = await waitFor(() => {
        const el = document.querySelector<HTMLElement>('[data-unread-divider="true"]');
        expect(el).toBeTruthy();
        return el!;
      });
      expect(divider.textContent).toContain('NEW');
      expect(divider.nextElementSibling?.textContent).toContain('新しい返答');
      await waitFor(() => {
        expect(
          scrollCalls.some(
            (c) => c.el === divider && (c.arg as {block?: string} | undefined)?.block === 'start',
          ),
        ).toBe(true);
      });
      expect(
        scrollCalls.some((c) => (c.arg as {block?: string} | undefined)?.block === 'end'),
      ).toBe(false);
      expect(document.querySelector('[data-unread-divider="true"]')).toBeTruthy();

      scrollCalls.length = 0;
      await user.click(screen.getByRole('button', {name: '会話を更新'}));
      await waitFor(() => expect(getCount).toBe(2));
      expect(await screen.findByText('更新で増えた返答')).toBeTruthy();
      expect(document.querySelector('[data-unread-divider="true"]')).toBeTruthy();
      expect(
        document.querySelector('[data-unread-divider="true"]')?.nextElementSibling?.textContent,
      ).toContain('新しい返答');
      expect(scrollCalls).toHaveLength(0);

      const composer = screen.getByLabelText('ボットへメッセージを送る');
      await user.type(composer, '次の指示です');
      scrollCalls.length = 0;
      await user.click(screen.getByRole('button', {name: 'メッセージを送信'}));
      await waitFor(() => {
        expect(
          scrollCalls.some((c) => (c.arg as {block?: string} | undefined)?.block === 'end'),
        ).toBe(true);
      });
      expect(document.querySelector('[data-unread-divider="true"]')).toBeNull();

      const scrollCountAfterSend = scrollCalls.length;
      await waitFor(() => expect(getCount).toBe(3), {timeout: 2500});
      expect(await screen.findByText('送信後の返信')).toBeTruthy();
      expect(scrollCalls).toHaveLength(scrollCountAfterSend);
      expect(document.querySelector('[data-unread-divider="true"]')).toBeNull();

      scrollCalls.length = 0;
      await user.click(screen.getByRole('tab', {name: '既読サブ'}));
      expect(await screen.findByText('既読スレッドの返答')).toBeTruthy();
      expect(document.querySelector('[data-unread-divider="true"]')).toBeNull();
      await waitFor(() => {
        expect(
          scrollCalls.some(
            (c) =>
              (c.arg as {block?: string} | undefined)?.block === 'end' &&
              c.el.parentElement?.classList.contains('chat-stream') === true &&
              c.el === c.el.parentElement?.lastElementChild,
          ),
        ).toBe(true);
      });
    } finally {
      if (originalScrollIntoView) proto.scrollIntoView = originalScrollIntoView;
      else delete proto.scrollIntoView;
    }
  });

  it('hides footer tabs when the mobile keyboard shrinks the viewport and restores them when height returns', async () => {
    const listeners = new Map<string, Set<() => void>>();
    const mockVv = {
      height: 740,
      width: 360,
      offsetTop: 0,
      scale: 1,
      addEventListener: (type: string, cb: () => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(cb);
      },
      removeEventListener: (type: string, cb: () => void) => {
        listeners.get(type)?.delete(cb);
      },
    };
    const origInnerHeight = window.innerHeight;
    const origVv = window.visualViewport;
    Object.defineProperty(window, 'innerHeight', {configurable: true, value: 740});
    Object.defineProperty(window, 'visualViewport', {configurable: true, value: mockVv});
    const {fireEvent} = await import('@testing-library/react');
    const resize = () => {
      act(() => {
        listeners.get('resize')?.forEach((fn) => fn());
      });
    };

    try {
      makeChatHistoryFetchMock();
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByRole('button', {name: /チャット/}));
      await user.click(await screen.findByText('ホームのプレビュー'));
      await screen.findByRole('log', {name: '会話の履歴'});
      const composer = screen.getByLabelText('ボットへメッセージを送る');
      expect(screen.getByRole('navigation', {name: 'メイン画面切替'})).toBeTruthy();

      act(() => {
        composer.focus();
      });
      act(() => {
        Object.defineProperty(window, 'innerHeight', {configurable: true, value: 600});
        mockVv.height = 600;
      });
      resize();
      expect(document.documentElement.dataset.keyboardOpen).toBe('true');
      expect(document.documentElement.style.getPropertyValue('--app-vvh')).toBe('600px');
      expect(screen.queryByRole('navigation', {name: 'メイン画面切替'})).toBeNull();

      act(() => {
        composer.blur();
        fireEvent.focusOut(composer);
      });
      expect(document.documentElement.dataset.keyboardOpen).toBe('true');
      expect(screen.queryByRole('navigation', {name: 'メイン画面切替'})).toBeNull();

      act(() => {
        Object.defineProperty(window, 'innerHeight', {configurable: true, value: 740});
        mockVv.height = 740;
      });
      resize();
      expect(document.documentElement.dataset.keyboardOpen).toBeUndefined();
      expect(document.documentElement.style.getPropertyValue('--app-vvh')).toBe('740px');
      expect(screen.getByRole('navigation', {name: 'メイン画面切替'})).toBeTruthy();
    } finally {
      Object.defineProperty(window, 'innerHeight', {configurable: true, value: origInnerHeight});
      Object.defineProperty(window, 'visualViewport', {configurable: true, value: origVv});
    }
  });

  it('reload with a stale history overlay clears layers without navigating back extra', async () => {
    const BASE = {testBase: 'stale-overlay'};
    window.history.pushState(BASE, '', '/?lang=ja');
    window.history.pushState(
      {__orcaOverlay: {layers: [{id: 'old-room', key: 'sess-old'}]}},
      '',
      '/?lang=ja',
    );
    window.history.pushState(
      {
        __orcaOverlay: {
          layers: [
            {id: 'old-room', key: 'sess-old'},
            {id: 'old-dialog', key: 'close-subchat'},
          ],
        },
      },
      '',
      '/?lang=ja',
    );
    const lengthBefore = window.history.length;
    const goSpy = vi.spyOn(window.history, 'go');

    vi.resetModules();
    await import('../components/patterns/historyOverlay');

    expect(goSpy).not.toHaveBeenCalled();
    expect(window.history.length).toBe(lengthBefore);
    expect(window.history.state?.__orcaOverlay).toBeUndefined();
    expect(JSON.stringify(window.history.state)).not.toContain('sess-old');
  });

  it('Android standalone PWA opens allowlisted links without package, others with com.android.chrome intent, and keeps DOM attributes', async () => {
    const origMatchMedia = window.matchMedia;
    stubStandaloneMatchMedia(true);
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    );
    const githubUrl = 'https://github.com/acme/repo/pull/7';
    const tsnetUrl = 'https://work-laptop.example.ts.net:8890/doc';
    const generalUrl = 'https://example.com/guide';
    const payload = {
      ...SAMPLE_LIVE_PAYLOAD,
      items: [
        {
          uid: 'live-intent',
          number: 601,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          project: 'リンク確認',
          title: '外部リンク',
          questionId: 'e601',
          question: `外部リンク確認 ${githubUrl} と ${tsnetUrl} と ${generalUrl} です`,
          summary: '要約',
          fullContext: '背景',
          options: [{label: '確認しました'}],
          links: [],
          updatedAtMinutesAgo: 1,
          updatedLabel: '1分前',
          unread: false,
          status: 'needs_you',
        },
      ],
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) return jsonRes(payload);
      return jsonRes({ok: true});
    });
    try {
      const user = userEvent.setup();
      render(<App />);
      await user.click(await screen.findByText(/外部リンク確認/));
      const githubLink = await screen.findByRole('link', {name: githubUrl});
      const tsnetLink = screen.getByRole('link', {name: tsnetUrl});
      const generalLink = screen.getByRole('link', {name: generalUrl});
      expectExternalAnchor(githubLink, githubUrl);
      expectExternalAnchor(tsnetLink, tsnetUrl);
      expectExternalAnchor(generalLink, generalUrl);

      const capture = captureLinkClicks();
      try {
        await user.click(githubLink);
        const intentClick = capture.clicks.find((c) => c.href.startsWith('intent://'));
        expect(intentClick?.href).toBe(
          'intent://github.com/acme/repo/pull/7#Intent;scheme=https;' +
            'action=android.intent.action.VIEW;' +
            'category=android.intent.category.BROWSABLE;' +
            'B.create_new_tab=true;' +
            `S.browser_fallback_url=${encodeURIComponent(githubUrl)};end`,
        );
        expect(intentClick?.href).not.toContain('package=');
        expect(capture.clicks.find((c) => c.href === githubUrl)?.prevented).toBe(true);
        expect(githubLink.getAttribute('href')).toBe(githubUrl);

        capture.clicks.length = 0;
        await user.click(tsnetLink);
        expect(capture.clicks.find((c) => c.href.startsWith('intent://'))?.href).toBe(
          'intent://work-laptop.example.ts.net:8890/doc#Intent;scheme=https;' +
            'action=android.intent.action.VIEW;' +
            'category=android.intent.category.BROWSABLE;' +
            'package=com.android.chrome;' +
            'B.create_new_tab=true;' +
            `S.browser_fallback_url=${encodeURIComponent(tsnetUrl)};end`,
        );
        expect(capture.clicks.find((c) => c.href === tsnetUrl)?.prevented).toBe(true);
        expect(tsnetLink.getAttribute('href')).toBe(tsnetUrl);

        capture.clicks.length = 0;
        await user.click(generalLink);
        expect(capture.clicks.find((c) => c.href.startsWith('intent://'))?.href).toBe(
          'intent://example.com/guide#Intent;scheme=https;' +
            'action=android.intent.action.VIEW;' +
            'category=android.intent.category.BROWSABLE;' +
            'package=com.android.chrome;' +
            'B.create_new_tab=true;' +
            `S.browser_fallback_url=${encodeURIComponent(generalUrl)};end`,
        );
        expect(capture.clicks.find((c) => c.href === generalUrl)?.prevented).toBe(true);
        expect(generalLink.getAttribute('href')).toBe(generalUrl);
      } finally {
        capture.stop();
      }
    } finally {
      Object.defineProperty(window, 'matchMedia', {configurable: true, value: origMatchMedia});
    }
  });

  it('keeps GitHub links as normal target=_blank links outside Android standalone', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    );
    const githubUrl = 'https://github.com/acme/repo/pull/8';
    const payload = {
      ...SAMPLE_LIVE_PAYLOAD,
      items: [
        {
          uid: 'live-default',
          number: 602,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          project: 'リンク確認',
          title: '通常リンク',
          questionId: 'e602',
          question: `通常リンク確認 ${githubUrl} です`,
          summary: '要約',
          fullContext: '背景',
          options: [{label: '確認しました'}],
          links: [],
          updatedAtMinutesAgo: 1,
          updatedLabel: '1分前',
          unread: false,
          status: 'needs_you',
        },
      ],
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) return jsonRes(payload);
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByText(/通常リンク確認/));
    const link = await screen.findByRole('link', {name: githubUrl});
    expectExternalAnchor(link, githubUrl);

    const capture = captureLinkClicks();
    try {
      await user.click(link);
      expect(capture.clicks.some((c) => c.href.startsWith('intent://'))).toBe(false);
      expect(capture.clicks.find((c) => c.href === githubUrl)?.prevented).toBe(false);
    } finally {
      capture.stop();
    }
  });

  it('same-origin chat links open Needs You items with ?uid=, / does not open twice, and /api/ stays a normal link', async () => {
    const origin = window.location.origin;
    const uidUrl = `${origin}/?uid=live-569`;
    const topUrl = `${origin}/`;
    const apiUrl = `${origin}/api/inbox`;
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/chats/sess-origin-home')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-origin-home',
          fence: 10,
          working: false,
          entries: [
            {
              id: 'bot-origin-1',
              kind: 'message',
              role: 'assistant',
              text: `通知 ${uidUrl} と [トップ](${topUrl}) と [API](${apiUrl}) です`,
              visuals: [],
            },
          ],
        });
      }
      if (url.includes('/api/chats')) {
        return jsonRes({
          ok: true,
          offlineHosts: [],
          groups: [
            {
              groupKey: 'local::bot-atlas',
              botId: 'Atlas',
              orcaBotId: 'bot-atlas',
              hostId: 'local',
              hostName: 'local',
              bot: SAMPLE_LIVE_PAYLOAD.bots.Atlas,
              homeChat: {
                sessionId: 'sess-origin-home',
                title: 'Home',
                isHome: true,
                live: 'idle',
                unread: false,
                preview: '同一オリジンのリンク確認',
                updatedAtMs: Date.now() - 60_000,
                updatedLabel: '1分前',
              },
              subChats: [],
              unreadCount: 0,
              latestAtMs: Date.now() - 60_000,
            },
          ],
        });
      }
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('同一オリジンのリンク確認'));
    const uidLink = await screen.findByRole('link', {name: uidUrl});
    expectExternalAnchor(uidLink, uidUrl);

    const capture = captureLinkClicks();
    try {
      await user.click(uidLink);
      expect(capture.clicks.find((c) => c.href === uidUrl)?.prevented).toBe(true);
      expect(capture.clicks.some((c) => c.href.startsWith('intent://'))).toBe(false);
      expect(await screen.findByRole('button', {name: /ログイン完了/})).toBeTruthy();
      expect(screen.getByRole('heading', {name: '対応待ち'})).toBeTruthy();
      expect(openSpy).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', {name: /チャット/}));
      const topLink = await screen.findByRole('link', {name: 'トップ'});
      expectExternalAnchor(topLink, topUrl);
      capture.clicks.length = 0;
      await user.click(topLink);
      expect(capture.clicks.find((c) => c.href === topUrl)?.prevented).toBe(true);
      expect(capture.clicks.some((c) => c.href.startsWith('intent://'))).toBe(false);
      expect(window.location.pathname).toBe('/');
      expect(screen.getByRole('link', {name: 'トップ'})).toBeTruthy();
      expect(openSpy).not.toHaveBeenCalled();

      const apiLink = screen.getByRole('link', {name: 'API'});
      capture.clicks.length = 0;
      await user.click(apiLink);
      expect(capture.clicks.find((c) => c.href === apiUrl)?.prevented).toBe(false);
    } finally {
      capture.stop();
    }
  });

  it('renders URLs and Markdown links in Needs You summary, question, multi-question, context, and answer as external links', async () => {
    const payload = {
      ...SAMPLE_LIVE_PAYLOAD,
      items: [
        {
          uid: 'live-text',
          number: 611,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          project: '本文',
          title: '本文リンク',
          questionId: 'e611',
          question:
            '[ログイン](https://github.com/acme/repo/issues/1) と https://example.com/guide は可能？',
          summary: '要約 https://linear.app/acme/issue/TXT-1 を確認',
          fullContext:
            '背景はこちら\nhttps://youtu.be/dQw4w9WgXcQ\n[設計書](https://docs.google.com/document/d/abc)',
          options: [{label: '進める'}],
          links: [],
          updatedAtMinutesAgo: 1,
          updatedLabel: '1分前',
          unread: false,
          status: 'needs_you',
        },
        {
          uid: 'live-multi',
          number: 612,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          project: '本文',
          title: '複数質問',
          questionId: 'e612',
          question: '複数質問の確認',
          summary: '複数確認',
          fullContext: '複数背景',
          decisions: [
            {question: 'A案は https://notion.so/a でよい？', options: [{label: 'Aで'}]},
            {question: 'B案は https://slack.com/b でよい？', options: [{label: 'Bで'}]},
          ],
          options: [],
          links: [],
          updatedAtMinutesAgo: 2,
          updatedLabel: '2分前',
          unread: false,
          status: 'needs_you',
        },
        {
          uid: 'live-answered',
          number: 613,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          project: '本文',
          title: '返答済み',
          questionId: 'e613',
          question: '返答済みの確認',
          summary: '回答要約',
          fullContext: '回答背景',
          options: [{label: '了解'}],
          links: [],
          updatedAtMinutesAgo: 3,
          updatedLabel: '3分前',
          unread: false,
          status: 'answered',
          answerText:
            '回答は https://example.com/done と [PR](https://github.com/acme/repo/pull/9) です',
          answeredAtLabel: '1分前',
        },
      ],
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) return jsonRes(payload);
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByText(/は可能？/));

    const summaryLink = await screen.findByRole('link', {
      name: 'https://linear.app/acme/issue/TXT-1',
    });
    const loginLink = screen.getByRole('link', {name: 'ログイン'});
    const guideLink = screen.getByRole('link', {name: 'https://example.com/guide'});
    expectExternalAnchor(summaryLink, 'https://linear.app/acme/issue/TXT-1');
    expectExternalAnchor(loginLink, 'https://github.com/acme/repo/issues/1');
    expectExternalAnchor(guideLink, 'https://example.com/guide');

    await user.click(screen.getByText('詳しい手順と背景'));
    const videoLink = await screen.findByRole('link', {name: 'https://youtu.be/dQw4w9WgXcQ'});
    const docLink = screen.getByRole('link', {name: '設計書'});
    expectExternalAnchor(videoLink, 'https://youtu.be/dQw4w9WgXcQ');
    expectExternalAnchor(docLink, 'https://docs.google.com/document/d/abc');

    await user.click(screen.getByRole('button', {name: '一覧へ戻る'}));
    await user.click(await screen.findByText('複数質問の確認'));
    const notionLink = await screen.findByRole('link', {name: 'https://notion.so/a'});
    const slackLink = screen.getByRole('link', {name: 'https://slack.com/b'});
    expectExternalAnchor(notionLink, 'https://notion.so/a');
    expectExternalAnchor(slackLink, 'https://slack.com/b');

    await user.click(screen.getByRole('button', {name: '一覧へ戻る'}));
    await user.click(await screen.findByRole('tab', {name: /対応済み/}));
    await user.click(await screen.findByText('返答済みの確認'));
    const doneLink = await screen.findByRole('link', {name: 'https://example.com/done'});
    const prLink = screen.getByRole('link', {name: 'PR'});
    expectExternalAnchor(doneLink, 'https://example.com/done');
    expectExternalAnchor(prLink, 'https://github.com/acme/repo/pull/9');
    expect(doneLink.closest('.owner-answer-text')).not.toBeNull();
  });

  it('shows site icons on Needs You links, falls back to globe and site name, and stays clickable while loading', async () => {
    const slackUrl = 'https://example.slack.com/archives/C123';
    const siteUrl = 'https://www.mibuki.dev/notes/1';
    const docsUrl = 'https://docs.google.com/document/d/abc';
    const tailscaleUrl = 'https://work-laptop.example.ts.net:8443/doc';
    const ipUrl = 'http://192.0.2.10:8890/doc';
    const payload = {
      ...SAMPLE_LIVE_PAYLOAD,
      items: [
        {
          uid: 'live-link-icons',
          number: 615,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          project: 'リンク',
          title: 'アイコン確認',
          questionId: 'e615',
          question: 'リンク先を確認してください',
          summary: 'リンクの確認',
          fullContext: 'リンクの背景',
          options: [{label: '確認しました'}],
          links: [
            {label: 'Open link', url: slackUrl},
            {label: 'Open link', url: siteUrl},
            {label: '設計', url: docsUrl},
            {label: 'Open link', url: tailscaleUrl},
            {label: 'Open link', url: ipUrl},
          ],
          updatedAtMinutesAgo: 1,
          updatedLabel: '1分前',
          unread: false,
          status: 'needs_you',
        },
      ],
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) return jsonRes(payload);
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByText('リンク先を確認してください'));

    const slackLink = await screen.findByRole('link', {name: 'Slack'});
    expectExternalAnchor(slackLink, slackUrl);
    const slackSlot = slackLink.querySelector('.context-link-icon');
    expect(slackSlot).not.toBeNull();
    const slackImg = slackSlot?.querySelector('img');
    expect(slackImg?.getAttribute('src')).toBe(
      `./api/link-icon?url=${encodeURIComponent(slackUrl)}`,
    );
    expect(slackImg?.getAttribute('alt')).toBe('');
    expect(slackSlot?.querySelector('svg')).toBeNull();

    const siteLink = screen.getByRole('link', {name: 'mibuki.dev'});
    expectExternalAnchor(siteLink, siteUrl);
    expect(siteLink.querySelector('.context-link-icon img')?.getAttribute('src')).toBe(
      `./api/link-icon?url=${encodeURIComponent(siteUrl)}`,
    );

    const docsLink = screen.getByRole('link', {name: '設計'});
    expectExternalAnchor(docsLink, docsUrl);
    expect(docsLink.querySelector('.context-link-icon img')?.getAttribute('src')).toBe(
      `./api/link-icon?url=${encodeURIComponent(docsUrl)}`,
    );

    const tailscaleLink = screen.getByRole('link', {name: 'work-laptop.example.ts.net'});
    expectExternalAnchor(tailscaleLink, tailscaleUrl);
    expect(tailscaleLink.querySelector('img')).toBeNull();
    expect(tailscaleLink.querySelector('.context-link-icon svg')).not.toBeNull();

    const ipLink = screen.getByRole('link', {name: '192.0.2.10'});
    expectExternalAnchor(ipLink, ipUrl);
    expect(ipLink.querySelector('img')).toBeNull();
    expect(ipLink.querySelector('.context-link-icon svg')).not.toBeNull();

    const capture = captureLinkClicks();
    try {
      await user.click(slackLink);
      expect(capture.clicks.find((click) => click.href === slackUrl)?.prevented).toBe(false);

      fireEvent.error(slackImg!);
      expect(slackLink.querySelector('img')).toBeNull();
      expect(slackLink.querySelector('.context-link-icon svg')).not.toBeNull();
      expect(screen.getByRole('link', {name: 'Slack'})).toBe(slackLink);

      capture.clicks.length = 0;
      await user.click(slackLink);
      expect(capture.clicks.find((click) => click.href === slackUrl)?.prevented).toBe(false);
    } finally {
      capture.stop();
    }
  });

  it('shows Needs You attached images in an in-app preview instead of Custom Tab and closes on back, backdrop tap, or close', async () => {
    const BASE = {testBase: 'inbox-image-preview'};
    window.history.pushState(BASE, '', '/?lang=ja');
    const imageUrl = './api/items/live-image/images/0';
    const payload = {
      ...SAMPLE_LIVE_PAYLOAD,
      items: [
        {
          uid: 'live-image',
          number: 621,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          project: '画像',
          title: '画像確認',
          questionId: 'e621',
          question: '画像プレビューの確認',
          summary: '画像の要約',
          fullContext: '画像の背景',
          options: [{label: '確認しました'}],
          links: [],
          images: [{name: 'shot.png', url: imageUrl}],
          updatedAtMinutesAgo: 1,
          updatedLabel: '1分前',
          unread: false,
          status: 'needs_you',
        },
      ],
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) return jsonRes(payload);
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByText('画像プレビューの確認'));
    const thumb = await screen.findByRole('button', {name: 'shot.png'});
    expect(thumb.closest('a')).toBeNull();
    expect(screen.queryByRole('link', {name: 'shot.png'})).toBeNull();
    expect(within(thumb).getByRole('img', {name: 'shot.png'}).getAttribute('src')).toBe(imageUrl);
    await waitFor(() => expect(overlayLayerCount(window.history.state)).toBe(1));

    await user.click(thumb);
    let dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('img', {name: 'shot.png'}).getAttribute('src')).toBe(imageUrl);
    await waitFor(() => expect(overlayLayerCount(window.history.state)).toBe(2));

    act(() => {
      window.history.back();
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', {name: /確認しました/})).toBeTruthy();
    await waitFor(() => expect(overlayLayerCount(window.history.state)).toBe(1));

    await user.click(thumb);
    dialog = await screen.findByRole('dialog');
    fireEvent.pointerDown(dialog);
    fireEvent.pointerUp(dialog);
    fireEvent.click(dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(overlayLayerCount(window.history.state)).toBe(1));

    await user.click(thumb);
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(overlayLayerCount(window.history.state)).toBe(1));
  });

  it('shows Needs You attached files as cards: PDF opens in a new tab, other files download, and missing or unavailable files stay unclickable', async () => {
    const BASE = {testBase: 'inbox-file-cards'};
    window.history.pushState(BASE, '', '/?lang=ja');
    const payload = {
      ...SAMPLE_LIVE_PAYLOAD,
      items: [
        {
          uid: 'live-files',
          number: 622,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          project: '添付',
          title: '添付ファイル確認',
          questionId: 'e622',
          question: '添付ファイルを確認してください',
          summary: '添付の要約',
          fullContext: '添付の背景',
          options: [{label: '確認しました'}],
          links: [],
          images: [],
          files: [
            {name: 'report.pdf', size: 2048, url: './api/items/live-files/files/0'},
            {name: 'notes.csv', size: 1536, url: './api/items/live-files/files/1'},
            {name: 'page.html', size: 512, url: './api/items/live-files/files/2'},
            {name: 'gone.pdf', missing: true},
            {name: 'remote.pdf', unavailable: true},
          ],
          updatedAtMinutesAgo: 1,
          updatedLabel: '1分前',
          unread: false,
          status: 'needs_you',
        },
      ],
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) return jsonRes(payload);
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByText('添付ファイル確認'));

    const pdfLink = await screen.findByRole('link', {name: /report\.pdf/});
    expect(pdfLink.getAttribute('href')).toBe('./api/items/live-files/files/0');
    expect(pdfLink.getAttribute('target')).toBe('_blank');
    expect(pdfLink.getAttribute('rel')).toContain('noopener');
    expect(pdfLink.hasAttribute('download')).toBe(false);
    expect(screen.getByText('2 KB')).toBeTruthy();

    const csvLink = screen.getByRole('link', {name: /notes\.csv/});
    expect(csvLink.getAttribute('href')).toBe('./api/items/live-files/files/1');
    expect(csvLink.getAttribute('download')).toBe('notes.csv');
    expect(csvLink.getAttribute('target')).toBeNull();
    expect(within(csvLink).getByText('1.5 KB')).toBeTruthy();

    const htmlLink = screen.getByRole('link', {name: /page\.html/});
    expect(htmlLink.getAttribute('download')).toBe('page.html');
    expect(within(htmlLink).getByText('512 B')).toBeTruthy();

    const goneCard = screen.getByText('gone.pdf').closest('.attachment-file-card') as HTMLElement;
    expect(goneCard).toBeTruthy();
    expect(goneCard.tagName).not.toBe('A');
    expect(goneCard.tagName).not.toBe('BUTTON');
    expect(goneCard.getAttribute('href')).toBeNull();
    expect(within(goneCard).getByText('見つかりません')).toBeTruthy();
    expect(screen.queryByRole('link', {name: /gone\.pdf/})).toBeNull();

    const remoteCard = screen.getByText('remote.pdf').closest('.attachment-file-card') as HTMLElement;
    expect(remoteCard).toBeTruthy();
    expect(remoteCard.tagName).not.toBe('A');
    expect(within(remoteCard).getByText('この端末では開けません')).toBeTruthy();
    expect(screen.queryByRole('link', {name: /remote\.pdf/})).toBeNull();
  });

  it('switching top tabs during a slow mobile GET does not remount the room and keeps bottom/unread positions', async () => {
    const scrollCalls: Array<{el: Element; arg: unknown}> = [];
    const proto = Element.prototype as unknown as {scrollIntoView?: (arg?: unknown) => void};
    const originalScrollIntoView = proto.scrollIntoView;
    proto.scrollIntoView = function (this: Element, arg?: unknown) {
      scrollCalls.push({el: this, arg});
    };
    const originalScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList?.contains('chat-stream') ? 1400 : 0;
      },
    });
    const delayed = (ms: number, body: unknown) =>
      new Promise<Response>((resolve) => setTimeout(() => resolve(jsonRes(body)), ms));
    try {
      vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
        if (url.includes('/seen') && init?.method === 'POST') return jsonRes({ok: true});
        if (url.includes('/api/chats/sess-scroll-a')) {
          return delayed(280, {
            ok: true,
            sessionId: 'sess-scroll-a',
            fence: 1,
            working: false,
            firstUnreadEntryId: null,
            entries: [
              {id: 'a-u', kind: 'message', role: 'user', text: 'Aの質問', visuals: []},
              {id: 'a-1', kind: 'message', role: 'assistant', text: 'Aの返答', visuals: []},
            ],
          });
        }
        if (url.includes('/api/chats/sess-scroll-b')) {
          return delayed(300, {
            ok: true,
            sessionId: 'sess-scroll-b',
            fence: 2,
            working: false,
            firstUnreadEntryId: null,
            entries: [
              {id: 'b-u', kind: 'message', role: 'user', text: 'Bの質問', visuals: []},
              {id: 'b-1', kind: 'message', role: 'assistant', text: 'Bの返答', visuals: []},
            ],
          });
        }
        if (url.includes('/api/chats/sess-scroll-c')) {
          return delayed(300, {
            ok: true,
            sessionId: 'sess-scroll-c',
            fence: 3,
            working: false,
            firstUnreadEntryId: 'c-new',
            entries: [
              {id: 'c-u', kind: 'message', role: 'user', text: 'Cの質問', visuals: []},
              {id: 'c-read', kind: 'message', role: 'assistant', text: 'Cの既読返答', visuals: []},
              {id: 'c-new', kind: 'message', role: 'assistant', text: 'Cの新着返答', visuals: []},
            ],
          });
        }
        if (url.includes('/api/chats')) {
          return jsonRes({
            ok: true,
            offlineHosts: [],
            groups: [
              {
                groupKey: 'local::bot-orion',
                botId: 'Orion',
                orcaBotId: 'bot-orion',
                hostId: 'local',
                hostName: 'local',
                bot: {
                  id: 'Orion',
                  orcaBotId: 'bot-orion',
                  name: 'Orion',
                  role: '開発環境',
                  monogram: 'Or',
                  toneClass: 'bot-tone-teal',
                },
                homeChat: {
                  sessionId: 'sess-scroll-a',
                  title: 'Home',
                  isHome: true,
                  live: 'idle',
                  unread: false,
                  preview: 'ホームAの会話',
                  updatedAtMs: 1000,
                  updatedLabel: 'たった今',
                },
                subChats: [
                  {
                    sessionId: 'sess-scroll-b',
                    title: 'サブB',
                    isHome: false,
                    live: 'idle',
                    unread: false,
                    preview: 'Bのプレビュー',
                    updatedAtMs: 900,
                    updatedLabel: 'たった今',
                  },
                  {
                    sessionId: 'sess-scroll-c',
                    title: 'サブC',
                    isHome: false,
                    live: 'idle',
                    unread: true,
                    preview: 'Cのプレビュー',
                    updatedAtMs: 800,
                    updatedLabel: 'たった今',
                  },
                ],
                unreadCount: 1,
                latestAtMs: 1000,
              },
            ],
          });
        }
        return jsonRes({ok: true});
      });

      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByRole('button', {name: /チャット/}));
      await user.click(await screen.findByText('ホームAの会話'));
      expect(await screen.findByText('Aの返答')).toBeTruthy();
      const initialStream = document.querySelector<HTMLElement>('.chat-stream');
      expect(initialStream).not.toBeNull();
      await waitFor(() => expect(initialStream!.scrollTop).toBe(1400));

      initialStream!.scrollTop = 0;
      await user.click(screen.getByRole('tab', {name: 'サブB'}));
      expect(await screen.findByText('Bの返答')).toBeTruthy();
      await waitFor(() => {
        const stream = document.querySelector<HTMLElement>('.chat-stream');
        expect(stream).toBe(initialStream);
        expect(stream?.scrollTop).toBe(1400);
      });
      expect(document.querySelectorAll('.chat-stream')).toHaveLength(1);

      initialStream!.scrollTop = 0;
      scrollCalls.length = 0;
      await user.click(screen.getByRole('tab', {name: 'サブC'}));
      expect(await screen.findByText('Cの新着返答')).toBeTruthy();
      const divider = await waitFor(() => {
        const el = document.querySelector<HTMLElement>('.chat-stream [data-unread-divider="true"]');
        expect(el).toBeTruthy();
        return el!;
      });
      await waitFor(() => {
        expect(
          scrollCalls.some(
            (c) => c.el === divider && (c.arg as {block?: string} | undefined)?.block === 'start',
          ),
        ).toBe(true);
      });
      expect(
        scrollCalls.some((c) => (c.arg as {block?: string} | undefined)?.block === 'end'),
      ).toBe(false);
    } finally {
      if (originalScrollIntoView) proto.scrollIntoView = originalScrollIntoView;
      else delete proto.scrollIntoView;
      if (originalScrollHeight) {
        Object.defineProperty(HTMLElement.prototype, 'scrollHeight', originalScrollHeight);
      } else {
        delete (HTMLElement.prototype as unknown as {scrollHeight?: unknown}).scrollHeight;
      }
    }
  });

  it('mobile chat detail returns to list from any sub-thread tab via left-edge right swipe or OS back', async () => {
    const BASE = {testBase: 'chat-swipe-edge'};
    window.history.pushState(BASE, '', '/?lang=ja');
    makeChatSwipeFetchMock();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('Atlasの会話'));
    const historyLog = await screen.findByRole('log', {name: '会話の履歴'});
    await screen.findByText('メインの返答');
    await user.click(screen.getByRole('tab', {name: 'サブ1'}));
    await screen.findByText('サブ1の返答');

    fireEvent.pointerDown(historyLog, {pointerId: 501, clientX: 20, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 501, clientX: 150, clientY: 263});
    fireEvent.pointerUp(historyLog, {pointerId: 501, clientX: 150, clientY: 263});
    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    await waitFor(() => expect(screen.queryByRole('log', {name: '会話の履歴'})).toBeNull());

    await user.click(await screen.findByText('Atlasの会話'));
    await screen.findByRole('log', {name: '会話の履歴'});
    await user.click(await screen.findByRole('tab', {name: 'サブ2'}));
    await screen.findByText('サブ2の新着返答');
    act(() => {
      window.history.back();
    });
    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => expect(window.history.state).toEqual(BASE));
    await waitFor(() => expect(screen.queryByRole('log', {name: '会話の履歴'})).toBeNull());
  });

  it('dragging inside mobile chat switches to adjacent top threads, decays at the edge, and does not close to list', async () => {
    makeChatSwipeFetchMock();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('Atlasの会話'));
    const historyLog = await screen.findByRole('log', {name: '会話の履歴'});
    await screen.findByText('メインの返答');
    await waitFor(() => expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull());
    const slide = () => document.querySelector<HTMLElement>('.chat-room-swipe-slide')!;
    const slideOffset = () => {
      const match = slide().style.transform.match(/translate3d\((-?[\d.]+)px/);
      return match ? Number(match[1]) : NaN;
    };

    fireEvent.pointerDown(historyLog, {pointerId: 511, clientX: 100, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 511, clientX: 240, clientY: 262});
    expect(slideOffset()).toBeGreaterThan(0);
    expect(slideOffset()).toBeLessThanOrEqual(40);
    fireEvent.pointerUp(historyLog, {pointerId: 511, clientX: 240, clientY: 262});
    expect(screen.getByRole('tab', {name: 'メイン'}).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('log', {name: '会話の履歴'})).toBeTruthy();
    expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull();

    fireEvent.pointerDown(historyLog, {pointerId: 512, clientX: 280, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 512, clientX: 150, clientY: 262});
    expect(slideOffset()).toBeLessThan(-40);
    fireEvent.pointerUp(historyLog, {pointerId: 512, clientX: 150, clientY: 262});
    await waitFor(() => {
      expect(screen.getByRole('tab', {name: 'サブ1'}).getAttribute('aria-selected')).toBe('true');
    });
    expect(await screen.findByText('サブ1の返答')).toBeTruthy();
    expect(document.querySelector<HTMLElement>('.chat-stream')).toBe(historyLog);

    fireEvent.pointerDown(historyLog, {pointerId: 513, clientX: 280, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 513, clientX: 150, clientY: 262});
    fireEvent.pointerUp(historyLog, {pointerId: 513, clientX: 150, clientY: 262});
    await waitFor(() => {
      expect(screen.getByRole('tab', {name: 'サブ2'}).getAttribute('aria-selected')).toBe('true');
    });
    expect(await screen.findByText('サブ2の新着返答')).toBeTruthy();
    expect(document.querySelector<HTMLElement>('.chat-stream')).toBe(historyLog);

    fireEvent.pointerDown(historyLog, {pointerId: 514, clientX: 280, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 514, clientX: 120, clientY: 262});
    expect(slideOffset()).toBeLessThan(0);
    expect(Math.abs(slideOffset())).toBeLessThanOrEqual(40);
    fireEvent.pointerUp(historyLog, {pointerId: 514, clientX: 120, clientY: 262});
    expect(screen.getByRole('tab', {name: 'サブ2'}).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('log', {name: '会話の履歴'})).toBeTruthy();
    expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull();

    fireEvent.pointerDown(historyLog, {pointerId: 515, clientX: 100, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 515, clientX: 240, clientY: 262});
    fireEvent.pointerUp(historyLog, {pointerId: 515, clientX: 240, clientY: 262});
    await waitFor(() => {
      expect(screen.getByRole('tab', {name: 'サブ1'}).getAttribute('aria-selected')).toBe('true');
    });
    expect(await screen.findByText('サブ1の返答')).toBeTruthy();
  });

  it('diagonal movement during vertical scroll in mobile chat does not switch tabs', async () => {
    makeChatSwipeFetchMock();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('Atlasの会話'));
    const historyLog = await screen.findByRole('log', {name: '会話の履歴'});
    await screen.findByText('メインの返答');
    await waitFor(() => expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull());

    fireEvent.pointerDown(historyLog, {pointerId: 521, clientX: 200, clientY: 200});
    fireEvent.pointerMove(historyLog, {pointerId: 521, clientX: 208, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 521, clientX: 60, clientY: 270});
    fireEvent.pointerUp(historyLog, {pointerId: 521, clientX: 60, clientY: 270});
    expect(screen.getByRole('tab', {name: 'メイン'}).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('log', {name: '会話の履歴'})).toBeTruthy();
    expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull();

    fireEvent.pointerDown(historyLog, {pointerId: 522, clientX: 260, clientY: 200});
    fireEvent.pointerMove(historyLog, {pointerId: 522, clientX: 170, clientY: 275});
    fireEvent.pointerUp(historyLog, {pointerId: 522, clientX: 170, clientY: 275});
    expect(screen.getByRole('tab', {name: 'メイン'}).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('log', {name: '会話の履歴'})).toBeTruthy();
    expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull();
  });

  it('switching tabs by inner swipe marks seen at bottom and unread at the NEW divider', async () => {
    const scrollCalls: Array<{el: Element; arg: unknown}> = [];
    const proto = Element.prototype as unknown as {scrollIntoView?: (arg?: unknown) => void};
    const originalScrollIntoView = proto.scrollIntoView;
    proto.scrollIntoView = function (this: Element, arg?: unknown) {
      scrollCalls.push({el: this, arg});
    };
    const originalScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList?.contains('chat-stream') ? 1400 : 0;
      },
    });
    try {
      const {fetchedUrls} = makeChatSwipeFetchMock();
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByRole('button', {name: /チャット/}));
      await user.click(await screen.findByText('Atlasの会話'));
      const stream = await screen.findByRole('log', {name: '会話の履歴'});
      await screen.findByText('メインの返答');
      await waitFor(() => expect(stream.scrollTop).toBe(1400));

      const swipeLeft = (pointerId: number) => {
        fireEvent.pointerDown(stream, {pointerId, clientX: 280, clientY: 260});
        fireEvent.pointerMove(stream, {pointerId, clientX: 150, clientY: 262});
        fireEvent.pointerUp(stream, {pointerId, clientX: 150, clientY: 262});
      };

      stream.scrollTop = 0;
      swipeLeft(601);
      await waitFor(() => {
        expect(screen.getByRole('tab', {name: 'サブ1'}).getAttribute('aria-selected')).toBe('true');
      });
      expect(await screen.findByText('サブ1の返答')).toBeTruthy();
      await waitFor(() => {
        expect(document.querySelector<HTMLElement>('.chat-stream')).toBe(stream);
        expect(stream.scrollTop).toBe(1400);
      });

      stream.scrollTop = 0;
      scrollCalls.length = 0;
      swipeLeft(602);
      await waitFor(() => {
        expect(screen.getByRole('tab', {name: 'サブ2'}).getAttribute('aria-selected')).toBe('true');
      });
      expect(await screen.findByText('サブ2の新着返答')).toBeTruthy();
      expect(
        fetchedUrls.some((u) => u.includes('sess-atlas-sub-2') && u.includes('unread=1')),
      ).toBe(true);
      const divider = await waitFor(() => {
        const el = document.querySelector<HTMLElement>('.chat-stream [data-unread-divider="true"]');
        expect(el).toBeTruthy();
        return el!;
      });
      await waitFor(() => {
        expect(
          scrollCalls.some(
            (c) =>
              c.el === divider &&
              c.arg !== null &&
              typeof c.arg === 'object' &&
              'block' in c.arg &&
              c.arg.block === 'start',
          ),
        ).toBe(true);
      });
      expect(
        scrollCalls.some(
          (c) =>
            c.arg !== null &&
            typeof c.arg === 'object' &&
            'block' in c.arg &&
            c.arg.block === 'end',
        ),
      ).toBe(false);
    } finally {
      if (originalScrollIntoView) proto.scrollIntoView = originalScrollIntoView;
      else delete proto.scrollIntoView;
      if (originalScrollHeight) {
        Object.defineProperty(HTMLElement.prototype, 'scrollHeight', originalScrollHeight);
      } else {
        delete (HTMLElement.prototype as unknown as {scrollHeight?: unknown}).scrollHeight;
      }
    }
  });

  it('does not trigger horizontal swipe on tables, code blocks, top tab bar, attachment strip, or input', async () => {
    makeChatSwipeFetchMock();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('Atlasの会話'));
    await screen.findByRole('log', {name: '会話の履歴'});
    await screen.findByText('メインの返答');
    await waitFor(() => expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull());

    const tableWrap = document.querySelector<HTMLElement>('.orca-md-table-wrap');
    const codeBlock = document.querySelector<HTMLElement>('.orca-md-pre');
    expect(tableWrap).toBeTruthy();
    expect(codeBlock).toBeTruthy();
    const tabBar = screen.getByRole('tablist', {name: '開いているスレッド切替'});
    const input = screen.getByLabelText('ボットへメッセージを送る');
    await user.upload(screen.getByLabelText('画像やファイルを添付'), [
      new File(['memo'], 'notes.txt', {type: 'text/plain'}),
    ]);
    const attachmentStrip = document.querySelector<HTMLElement>('.chat-attachment-strip');
    expect(attachmentStrip).toBeTruthy();

    const targets = [tableWrap!, codeBlock!, tabBar, attachmentStrip!, input];
    targets.forEach((target, idx) => {
      const pointerId = 530 + idx;
      fireEvent.pointerDown(target, {pointerId, clientX: 280, clientY: 260});
      fireEvent.pointerMove(target, {pointerId, clientX: 120, clientY: 262});
      fireEvent.pointerUp(target, {pointerId, clientX: 120, clientY: 262});
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 260));
    });
    expect(screen.getByRole('tab', {name: 'メイン'}).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('log', {name: '会話の履歴'})).toBeTruthy();
    expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull();
  });

  it('dragging over chat bubbles switches sub-threads, but other message bubbles or vertical drags do not', async () => {
    makeChatSwipeFetchMock({withVisual: true});
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('Atlasの会話'));
    await screen.findByText('メインの返答');
    const iframe = (await screen.findByTitle('進捗ビジュアル')) as HTMLIFrameElement;
    const frameId = new URL(iframe.getAttribute('src') ?? '', 'http://localhost/').searchParams.get(
      'id',
    );
    expect(frameId).toBeTruthy();
    const rectSpy = vi.spyOn(iframe, 'getBoundingClientRect').mockReturnValue({
      left: 16,
      top: 120,
      right: 344,
      bottom: 520,
      width: 328,
      height: 400,
      x: 16,
      y: 120,
      toJSON: () => ({}),
    } as DOMRect);
    const post = (payload: Record<string, unknown>) => {
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', {data: {__orcaVisualPointer: payload}}),
        );
      });
    };

    post({id: 'vis-unknown', phase: 'down', pointerId: 91, x: 200, y: 50, sx: 216, sy: 170});
    post({id: 'vis-unknown', phase: 'move', pointerId: 91, x: 90, y: 52, sx: 106, sy: 172});
    post({id: 'vis-unknown', phase: 'up', pointerId: 91, x: 90, y: 52, sx: 106, sy: 172});
    expect(screen.getByRole('tab', {name: 'メイン'}).getAttribute('aria-selected')).toBe('true');

    post({id: frameId!, phase: 'down', pointerId: 7, x: 200, y: 50, sx: 216, sy: 170});
    post({id: frameId!, phase: 'move', pointerId: 7, x: 205, y: 150, sx: 221, sy: 270});
    post({id: frameId!, phase: 'up', pointerId: 7, x: 205, y: 150, sx: 221, sy: 270});
    expect(screen.getByRole('tab', {name: 'メイン'}).getAttribute('aria-selected')).toBe('true');

    post({id: frameId!, phase: 'down', pointerId: 7, x: 200, y: 50, sx: 216, sy: 170});
    post({id: frameId!, phase: 'move', pointerId: 7, x: 90, y: 52, sx: 106, sy: 172});
    post({id: frameId!, phase: 'up', pointerId: 7, x: 90, y: 52, sx: 106, sy: 172});
    await waitFor(() => {
      expect(screen.getByRole('tab', {name: 'サブ1'}).getAttribute('aria-selected')).toBe('true');
    });
    expect(await screen.findByText('サブ1の返答')).toBeTruthy();
    rectSpy.mockRestore();
  });

  it('switching tabs by inner swipe scrolls the active chip into view in the top tab bar', async () => {
    const scrollCalls: Array<{el: Element; arg: unknown}> = [];
    const proto = Element.prototype as unknown as {scrollIntoView?: (arg?: unknown) => void};
    const originalScrollIntoView = proto.scrollIntoView;
    proto.scrollIntoView = function (this: Element, arg?: unknown) {
      scrollCalls.push({el: this, arg});
    };
    try {
      makeChatSwipeFetchMock();
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByRole('button', {name: /チャット/}));
      await user.click(await screen.findByText('Atlasの会話'));
      const historyLog = await screen.findByRole('log', {name: '会話の履歴'});
      await screen.findByText('メインの返答');
      await waitFor(() => expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull());

      scrollCalls.length = 0;
      fireEvent.pointerDown(historyLog, {pointerId: 611, clientX: 280, clientY: 260});
      fireEvent.pointerMove(historyLog, {pointerId: 611, clientX: 150, clientY: 262});
      fireEvent.pointerUp(historyLog, {pointerId: 611, clientX: 150, clientY: 262});
      await waitFor(() => {
        expect(screen.getByRole('tab', {name: 'サブ1'}).getAttribute('aria-selected')).toBe('true');
      });
      const activeChip = screen.getByRole('tab', {name: 'サブ1'});
      await waitFor(() => {
        expect(
          scrollCalls.some(
            (c) =>
              c.el === activeChip &&
              c.arg !== null &&
              typeof c.arg === 'object' &&
              'block' in c.arg &&
              c.arg.block === 'nearest' &&
              'inline' in c.arg &&
              c.arg.inline === 'nearest',
          ),
        ).toBe(true);
      });
    } finally {
      if (originalScrollIntoView) proto.scrollIntoView = originalScrollIntoView;
      else delete proto.scrollIntoView;
    }
  });

  it('a bot without sub-threads returns to list on inner right swipe and not on left swipe', async () => {
    makeChatSwipeFetchMock();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('Novaの会話'));
    const historyLog = await screen.findByRole('log', {name: '会話の履歴'});
    await screen.findByText('Novaの返答');
    await waitFor(() => expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull());

    fireEvent.pointerDown(historyLog, {pointerId: 541, clientX: 280, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 541, clientX: 140, clientY: 262});
    fireEvent.pointerUp(historyLog, {pointerId: 541, clientX: 140, clientY: 262});
    expect(screen.getByRole('log', {name: '会話の履歴'})).toBeTruthy();
    expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull();

    fireEvent.pointerDown(historyLog, {pointerId: 542, clientX: 100, clientY: 260});
    fireEvent.pointerMove(historyLog, {pointerId: 542, clientX: 250, clientY: 262});
    fireEvent.pointerUp(historyLog, {pointerId: 542, clientX: 250, clientY: 262});
    expect(await screen.findByRole('heading', {name: 'チャット'})).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('log', {name: '会話の履歴'})).toBeNull());
  });

  it('optimistic unread clear on open removes unread from Local cache but does not save work-laptop chats to localStorage', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/seen') && init?.method === 'POST') return jsonRes({ok: true});
      if (url.includes('/api/chats/sess-cache-local')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-cache-local',
          fence: 1,
          working: false,
          firstUnreadEntryId: null,
          entries: [
            {id: 'g1', kind: 'message', role: 'assistant', text: 'ローカル返答', visuals: []},
          ],
        });
      }
      if (url.includes('/api/chats')) {
        return jsonRes({
          ok: true,
          offlineHosts: [],
          groups: [
            {
              groupKey: 'local::bot-orion',
              botId: 'Orion',
              orcaBotId: 'bot-orion',
              hostId: 'local',
              hostName: 'local',
              bot: {
                id: 'Orion',
                orcaBotId: 'bot-orion',
                name: 'Orion',
                role: '開発環境',
                monogram: 'Or',
                toneClass: 'bot-tone-teal',
              },
              homeChat: {
                sessionId: 'sess-cache-local',
                title: 'Home',
                isHome: true,
                live: 'idle',
                unread: true,
                preview: 'ローカル未読',
                updatedAtMs: 1000,
                updatedLabel: 'たった今',
              },
              subChats: [],
              unreadCount: 1,
              latestAtMs: 1000,
            },
            {
              groupKey: 'work-laptop::bot-atlas',
              botId: 'Atlas',
              orcaBotId: 'bot-atlas',
              hostId: 'work-laptop',
              hostName: 'work-laptop',
              bot: {
                id: 'Atlas',
                orcaBotId: 'bot-atlas',
                name: 'Atlas',
                role: 'サンプル',
                monogram: 'At',
                toneClass: 'bot-tone-slate',
              },
              homeChat: {
                sessionId: 'sess-cache-remote',
                title: 'Home',
                isHome: true,
                live: 'idle',
                unread: true,
                preview: 'work-laptop未読',
                updatedAtMs: 900,
                updatedLabel: 'たった今',
              },
              subChats: [],
              unreadCount: 1,
              latestAtMs: 900,
            },
          ],
        });
      }
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /チャット/}));
    await user.click(await screen.findByText('ローカル未読'));
    await screen.findByText('ローカル返答');
    await waitFor(() => {
      const raw = window.localStorage.getItem('orca-bot-chat:chats-cache:v1');
      expect(raw).toBeTruthy();
      const parsed = JSON.parse(raw!) as {localGroups: Array<{homeChat: {unread: boolean}}>};
      expect(parsed.localGroups).toHaveLength(1);
      expect(parsed.localGroups[0]?.homeChat.unread).toBe(false);
      expect(raw).not.toContain('work-laptop');
      expect(raw).not.toContain('sess-cache-remote');
    });
  });

  it('closes answered OS notifications on refresh, open, answer, and defer', async () => {
    const sw = installServiceWorkerNotifications({
      notifications: [
        {tag: 'orca-bot-chat-live-529', data: {hostId: 'local', botId: 'Nova'}},
        {tag: 'orca-bot-chat-live-569', data: {hostId: 'local', botId: 'Atlas'}},
        {tag: 'orca-bot-chat-old-999'},
        {tag: 'orca-bot-chat-test'},
      ],
    });
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({
          ...SAMPLE_LIVE_PAYLOAD,
          bots: {
            ...SAMPLE_LIVE_PAYLOAD.bots,
            Nova: {...SAMPLE_LIVE_PAYLOAD.bots.Nova, hostId: 'local'},
            Atlas: {...SAMPLE_LIVE_PAYLOAD.bots.Atlas, hostId: 'local'},
          },
        });
      }
      return jsonRes({ok: true, eventId: 'e1'});
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    const byTag = (tag: string) => sw.notifications.find((entry) => entry.tag === tag)!;
    await waitFor(() => expect(byTag('orca-bot-chat-old-999').close).toHaveBeenCalled());
    expect(byTag('orca-bot-chat-live-529').close).not.toHaveBeenCalled();
    expect(byTag('orca-bot-chat-live-569').close).not.toHaveBeenCalled();
    expect(byTag('orca-bot-chat-test').close).not.toHaveBeenCalled();

    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await waitFor(() => expect(byTag('orca-bot-chat-live-529').close).toHaveBeenCalledTimes(1));

    byTag('orca-bot-chat-live-529').closed = false;
    await settle();
    await user.click(await screen.findByRole('button', {name: /進める/}));
    await waitFor(() => expect(byTag('orca-bot-chat-live-529').close).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText('この内容で進めてよいですか？')).toBeNull());

    await user.click(screen.getByText('ログインをお願いできますか？'));
    await waitFor(() => expect(byTag('orca-bot-chat-live-569').close).toHaveBeenCalledTimes(1));

    byTag('orca-bot-chat-live-569').closed = false;
    await settle();
    await user.click(await screen.findByRole('button', {name: 'あとで'}));
    await waitFor(() => expect(byTag('orca-bot-chat-live-569').close).toHaveBeenCalledTimes(2));
  });

  it('notification clearing on refresh closes only notifications of hosts and bots that succeeded', async () => {
    const sw = installServiceWorkerNotifications({
      notifications: [
        {tag: 'orca-bot-chat-old-Nova', data: {hostId: 'local', botId: 'Nova'}},
        {tag: 'orca-bot-chat-old-atlas', data: {hostId: 'local', botId: 'Atlas'}},
        {tag: 'orca-bot-chat-old-legacy'},
      ],
    });
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) {
        return jsonRes({
          ...SAMPLE_LIVE_PAYLOAD,
          bots: {
            ...SAMPLE_LIVE_PAYLOAD.bots,
            Nova: {...SAMPLE_LIVE_PAYLOAD.bots.Nova, hostId: 'local'},
            Atlas: {...SAMPLE_LIVE_PAYLOAD.bots.Atlas, hostId: 'local'},
          },
          items: SAMPLE_LIVE_PAYLOAD.items.filter((item) => item.botId !== 'Nova'),
          failedBots: ['Nova'],
          offlineHosts: [],
        });
      }
      return jsonRes({ok: true});
    });

    render(<App />);
    await screen.findByText('ログインをお願いできますか？');

    const byTag = (tag: string) => sw.notifications.find((entry) => entry.tag === tag)!;
    await waitFor(() => expect(byTag('orca-bot-chat-old-atlas').close).toHaveBeenCalled());
    expect(byTag('orca-bot-chat-old-Nova').close).not.toHaveBeenCalled();
    expect(byTag('orca-bot-chat-old-legacy').close).not.toHaveBeenCalled();
  });

  it('does not scan notifications without waiting on serviceWorker.ready when no service worker is registered', async () => {
    let readyRead = false;
    const getNotifications = vi.fn(async () => []);
    const serviceWorker = {
      getRegistration: vi.fn(async () => undefined),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    Object.defineProperty(serviceWorker, 'ready', {
      configurable: true,
      get() {
        readyRead = true;
        return new Promise(() => {});
      },
    });
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: {permission: 'default', requestPermission: vi.fn(async () => 'default')},
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: serviceWorker,
    });
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      return jsonRes({ok: true});
    });

    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await waitFor(() => expect(serviceWorker.getRegistration).toHaveBeenCalled());
    expect(readyRead).toBe(false);
    expect(getNotifications).not.toHaveBeenCalled();
  });

  it('refetches the list on a refresh message from the Service Worker', async () => {
    const sw = installServiceWorkerNotifications({notifications: []});
    let inboxCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) {
        inboxCalls += 1;
        return jsonRes(SAMPLE_LIVE_PAYLOAD);
      }
      return jsonRes({ok: true});
    });

    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    const before = inboxCalls;

    act(() => {
      sw.dispatchMessage({type: 'orca-bot-chat:refresh'});
    });
    await waitFor(() => expect(inboxCalls).toBeGreaterThan(before));
  });

  it('chat frames resize on matching frameId height messages and restore remembered heights after reopen', async () => {
    const bot = {
      id: 'Atlas',
      orcaBotId: 'bot-atlas',
      name: 'Atlas',
      role: '見本',
      monogram: 'At',
      toneClass: 'bot-tone-slate',
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({
          ok: true,
          mode: 'live',
          bots: {Atlas: bot},
          items: [],
          failedBots: [],
          offlineHosts: [],
        });
      }
      if (url.includes('/api/chats/sess-visual-34/seen')) return jsonRes({ok: true});
      if (url.includes('/api/chats/sess-visual-34')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-visual-34',
          fence: 'f1',
          working: false,
          firstUnreadEntryId: null,
          entries: [
            {id: 'v1', kind: 'message', role: 'user', text: '見本を見せて', visuals: []},
            {
              id: 'v2',
              kind: 'message',
              role: 'assistant',
              text: '見本です。',
              visuals: [{file: 'sample.html', title: '見本の枠'}],
            },
          ],
        });
      }
      if (url.includes('/api/chats')) {
        return jsonRes({
          ok: true,
          offlineHosts: [],
          groups: [
            {
              groupKey: 'local::Atlas',
              botId: 'Atlas',
              orcaBotId: 'bot-atlas',
              hostId: 'local',
              hostName: 'work-laptop',
              bot,
              homeChat: {
                sessionId: 'sess-visual-34',
                title: 'Home',
                isHome: true,
                live: 'idle',
                unread: false,
                preview: '見本スレッド',
                updatedAtMs: 1000,
                updatedLabel: 'たった今',
              },
              subChats: [],
              unreadCount: 0,
              latestAtMs: 1000,
            },
          ],
        });
      }
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    const openVisualThread = async () => {
      await screen.findByRole('navigation', {name: 'メイン画面切替'});
      await user.click(screen.getByRole('button', {name: /^チャット$/}));
      const previews = await screen.findAllByText('見本スレッド');
      await user.click(previews[0]!);
      return (await screen.findByTitle('見本の枠')) as HTMLIFrameElement;
    };

    const first = render(<App />);
    const iframe = await openVisualThread();
    expect(iframe.style.height).toBe('156px');
    const frameId = new URL(iframe.getAttribute('src')!, window.location.href).searchParams.get('id')!;
    const sendHeight = (height: number, id = frameId) => {
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', {data: {__orcaVisualId: id, height}}),
        );
      });
    };

    sendHeight(900, 'other-frame');
    expect(iframe.style.height).toBe('156px');
    sendHeight(300);
    expect(iframe.style.height).toBe('300px');
    sendHeight(1500);
    expect(iframe.style.height).toBe('1500px');
    sendHeight(2000);
    expect(iframe.style.height).toBe('2000px');
    sendHeight(300);
    expect(iframe.style.height).toBe('300px');
    sendHeight(1700);
    expect(iframe.style.height).toBe('1700px');

    first.unmount();
    render(<App />);
    const reopened = await openVisualThread();
    expect(reopened.style.height).toBe('1700px');
  });

  it('height messages after user scroll in an unread thread do not pull back to NEW and keep bottom at bottom', async () => {
    const bot = {
      id: 'Atlas',
      orcaBotId: 'bot-atlas',
      name: 'Atlas',
      role: '見本',
      monogram: 'At',
      toneClass: 'bot-tone-slate',
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({
          ok: true,
          mode: 'live',
          bots: {Atlas: bot},
          items: [],
          failedBots: [],
          offlineHosts: [],
        });
      }
      if (url.includes('/api/chats/sess-unread-visual-34/seen')) return jsonRes({ok: true});
      if (url.includes('/api/chats/sess-unread-visual-34')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-unread-visual-34',
          fence: 'f1',
          working: false,
          firstUnreadEntryId: 'u2',
          entries: [
            {id: 'u1', kind: 'message', role: 'user', text: '前の質問', visuals: []},
            {
              id: 'u2',
              kind: 'message',
              role: 'assistant',
              text: '未読の返答',
              visuals: [{file: 'unread.html', title: '未読の枠'}],
            },
          ],
        });
      }
      if (url.includes('/api/chats')) {
        return jsonRes({
          ok: true,
          offlineHosts: [],
          groups: [
            {
              groupKey: 'local::Atlas',
              botId: 'Atlas',
              orcaBotId: 'bot-atlas',
              hostId: 'local',
              hostName: 'work-laptop',
              bot,
              homeChat: {
                sessionId: 'sess-unread-visual-34',
                title: 'Home',
                isHome: true,
                live: 'idle',
                unread: true,
                preview: '未読の見本',
                updatedAtMs: 1000,
                updatedLabel: 'たった今',
              },
              subChats: [],
              unreadCount: 1,
              latestAtMs: 1000,
            },
          ],
        });
      }
      return jsonRes({ok: true});
    });
    const scrollCalls: Element[] = [];
    const proto = Element.prototype as unknown as {scrollIntoView?: (arg?: unknown) => void};
    const originalScrollIntoView = proto.scrollIntoView;
    proto.scrollIntoView = function (this: Element) {
      scrollCalls.push(this);
    };
    const user = userEvent.setup();
    const openThread = async () => {
      await screen.findByRole('navigation', {name: 'メイン画面切替'});
      await user.click(screen.getByRole('button', {name: /^チャット$/}));
      const previews = await screen.findAllByText('未読の見本');
      await user.click(previews[0]!);
      return (await screen.findByTitle('未読の枠')) as HTMLIFrameElement;
    };
    const sendHeight = (iframe: HTMLIFrameElement, height: number) => {
      const frameId = new URL(iframe.getAttribute('src')!, window.location.href).searchParams.get('id')!;
      act(() => {
        window.dispatchEvent(new MessageEvent('message', {data: {__orcaVisualId: frameId, height}}));
      });
    };
    try {
      const first = render(<App />);
      const iframe1 = await openThread();
      await waitFor(() => expect(document.querySelector('[data-unread-divider="true"]')).toBeTruthy());
      const stream1 = document.querySelector<HTMLElement>('.chat-stream')!;
      Object.defineProperty(stream1, 'scrollHeight', {configurable: true, value: 2000});
      Object.defineProperty(stream1, 'clientHeight', {configurable: true, value: 500});
      Object.defineProperty(stream1, 'scrollTop', {configurable: true, writable: true, value: 100});
      scrollCalls.length = 0;
      fireEvent.scroll(stream1);
      sendHeight(iframe1, 900);
      expect(iframe1.style.height).toBe('900px');
      expect(scrollCalls).toHaveLength(0);
      expect(stream1.scrollTop).toBe(100);

      first.unmount();
      localStorage.clear();
      render(<App />);
      const iframe2 = await openThread();
      await waitFor(() => expect(document.querySelector('[data-unread-divider="true"]')).toBeTruthy());
      const stream2 = document.querySelector<HTMLElement>('.chat-stream')!;
      const divider2 = document.querySelector<HTMLElement>('[data-unread-divider="true"]')!;
      const dividerRect = divider2.getBoundingClientRect();
      divider2.getBoundingClientRect = () => ({...dividerRect, top: -100}) as DOMRect;
      Object.defineProperty(stream2, 'scrollHeight', {configurable: true, value: 2000});
      Object.defineProperty(stream2, 'clientHeight', {configurable: true, value: 500});
      Object.defineProperty(stream2, 'scrollTop', {configurable: true, writable: true, value: 1500});
      sendHeight(iframe2, 900);
      expect(iframe2.style.height).toBe('900px');
      expect(stream2.scrollTop).toBe(2000);
    } finally {
      if (originalScrollIntoView) proto.scrollIntoView = originalScrollIntoView;
      else delete proto.scrollIntoView;
    }
  });

  it('notice board uses only theme variables and does not reuse the owner bubble color', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/app/styles.css'), 'utf8');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selector]) =>
      /\.(undo-snackbar|undo-action-btn|undo-dismiss-btn)(?![\w-])/.test(selector),
    );
    expect(rules.length).toBeGreaterThanOrEqual(3);
    for (const [, selector, body] of rules) {
      expect(body, selector.trim()).not.toMatch(/--inbox-owner-/);
      expect(body, selector.trim()).not.toMatch(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/i);
      expect(body, selector.trim()).not.toMatch(/\b(?:white|black)\b/i);
    }
    const snackbar = rules.find(([, selector]) => /\.undo-snackbar(?![\w-])/.test(selector))![2];
    expect(snackbar).toMatch(/background-color:\s*var\(--inbox-surface\)/);
    expect(snackbar).toMatch(/color:\s*var\(--inbox-text-primary\)/);
    const undo = rules.find(([, selector]) => /\.undo-action-btn(?![\w-])/.test(selector))![2];
    expect(undo).toMatch(/color:\s*var\(--inbox-accent\)/);
  });

  describe('Conversation position memory and reload', () => {
    type KeepEntry = {id: string; kind: string; role: string; text: string; visuals: []};
    type KeepFixture = {sessionId: string; entries: KeepEntry[]; group: Record<string, unknown>};
    type KeepFixtureOptions = {
      sessionId: string;
      hostId?: string;
      hostName?: string;
      preview?: string;
      replyCount?: number;
      marker?: string;
    };
    const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
    const makeKeepFixture = ({
      sessionId,
      hostId = 'local',
      hostName = 'local',
      preview = '会話を残す',
      replyCount = 6,
      marker = '',
    }: KeepFixtureOptions): KeepFixture => {
      const bot = SAMPLE_BOTS.Atlas;
      const entries: KeepEntry[] = Array.from({length: replyCount}, (_, index) => {
        const n = index + 1;
        return [
          {id: `${sessionId}-u${n}`, kind: 'message', role: 'user', text: `質問 ${n}`, visuals: []},
          {
            id: `${sessionId}-a${n}`,
            kind: 'message',
            role: 'assistant',
            text: `返事 ${n} 本文${n === 3 && marker ? ` ${marker}` : ''}`,
            visuals: [],
          },
        ];
      }).flat() as KeepEntry[];
      const group = {
        groupKey: `${hostId}::bot-atlas`,
        botId: 'Atlas',
        orcaBotId: bot.orcaBotId,
        hostId,
        hostName,
        bot,
        homeChat: {
          sessionId,
          title: 'Home',
          isHome: true,
          live: 'idle',
          unread: false,
          preview,
          updatedAtMs: 1000,
          updatedLabel: 'たった今',
        },
        subChats: [],
        unreadCount: 0,
        latestAtMs: 1000,
      };
      return {sessionId, entries, group};
    };
    const mockKeepChatFetch = (
      fixture: KeepFixture,
      getEntries: () => KeepEntry[],
      options: {
        failThread?: () => boolean;
        onThreadGet?: () => void;
        waitThread?: () => Promise<void> | null;
      } = {},
    ) => {
      vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
        if (url.includes('/seen') && init?.method === 'POST') return jsonRes({ok: true});
        if (url.includes(`/api/chats/${fixture.sessionId}`)) {
          options.onThreadGet?.();
          const gate = options.waitThread?.();
          if (gate) await gate;
          if (options.failThread?.()) {
            return new Response(JSON.stringify({ok: false, error: '見本の通信エラー'}), {
              status: 502,
              headers: {'content-type': 'application/json'},
            });
          }
          return jsonRes({
            ok: true,
            sessionId: fixture.sessionId,
            fence: 'f1',
            working: false,
            firstUnreadEntryId: null,
            entries: getEntries(),
          });
        }
        if (url.includes('/api/chats')) {
          return jsonRes({ok: true, offlineHosts: [], groups: [fixture.group]});
        }
        return jsonRes({ok: true});
      });
    };
    const chatStream = () => document.querySelector<HTMLElement>('.chat-stream')!;
    const firstVisibleRow = () => {
      const stream = chatStream();
      return Array.from(stream.querySelectorAll<HTMLElement>('.chat-msg-row'))
        .map((el) => ({
          text: (el.textContent ?? '').trim(),
          top: el.getBoundingClientRect().top,
        }))
        .find((row) => row.top >= -1 && row.top < 500);
    };

    it('returning from another tab starts at the read reply and px, and stored notes contain only ids and px', async () => {
      const geo = installChatGeometry();
      try {
        const fixture = makeKeepFixture({
          sessionId: 'sess-keep-1',
          replyCount: 6,
          marker: '端末に残さない本文',
        });
        mockKeepChatFetch(fixture, () => fixture.entries);
        const user = userEvent.setup();
        render(<App />);
        await screen.findByText('この内容で進めてよいですか？');
        await user.click(screen.getByRole('button', {name: /^チャット$/}));
        await screen.findByText('会話を残す');
        await user.click(screen.getByText('会話を残す'));
        await screen.findByText(/返事 3 本文/);
        const stream = chatStream();
        stream.scrollTop = 430;
        fireEvent.scroll(stream);
        const before = firstVisibleRow()!;
        expect(before.text).toContain('返事 3 本文');

        await waitFor(() => {
          const raw = window.localStorage.getItem('orca-bot-chat:view-state:v1') ?? '';
          const parsed = JSON.parse(raw) as {
            chats?: {positions?: Record<string, {entry: string; px: number}>};
          };
          expect(Object.keys(parsed.chats?.positions ?? {})).toHaveLength(1);
        });
        const rawStored = window.localStorage.getItem('orca-bot-chat:view-state:v1')!;
        const stored = JSON.parse(rawStored) as {
          chats?: {positions?: Record<string, {entry: string; px: number}>};
        };
        const positionKeys = Object.keys(stored.chats?.positions ?? {});
        expect(positionKeys).toHaveLength(1);
        expect(positionKeys[0]).toMatch(/^[0-9a-f]{16}$/);
        const storedPosition = stored.chats!.positions![positionKeys[0]!]!;
        expect(Object.keys(storedPosition).sort()).toEqual(['entry', 'px']);
        expect(storedPosition.entry).toMatch(/^[0-9a-f]{16}$/);
        expect(storedPosition.px).toBe(before.top);
        expect(rawStored).not.toContain('sess-keep-1');
        expect(rawStored).not.toContain('sess-keep-1-a3');
        expect(rawStored).not.toContain('端末に残さない本文');
        expect(rawStored).not.toContain('会話を残す');

        await user.click(screen.getByRole('button', {name: /対応待ち/}));
        await user.click(screen.getByRole('button', {name: /^チャット$/}));
        expect(await screen.findByText(/返事 3 本文/)).toBeTruthy();
        const afterStream = chatStream();
        expect(afterStream.scrollTop).toBe(430);
        const after = firstVisibleRow()!;
        expect(after.text).toBe(before.text);
        expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(8);
      } finally {
        geo.restore();
      }
    });

    it('a failed reload keeps the conversation and appends new replies at the read position after recovery', async () => {
      const geo = installChatGeometry();
      try {
        const fixture = makeKeepFixture({sessionId: 'sess-refresh-2', replyCount: 4});
        const entries = [...fixture.entries];
        let failThread = false;
        mockKeepChatFetch(fixture, () => entries, {failThread: () => failThread});
        const user = userEvent.setup();
        render(<App />);
        await screen.findByText('この内容で進めてよいですか？');
        await user.click(screen.getByRole('button', {name: /^チャット$/}));
        await screen.findByText('会話を残す');
        await user.click(screen.getByText('会話を残す'));
        await screen.findByText(/返事 2 本文/);
        const stream = chatStream();
        stream.scrollTop = 260;
        fireEvent.scroll(stream);
        const before = firstVisibleRow()!;
        expect(before.text).toContain('返事 2 本文');

        failThread = true;
        await user.click(screen.getByRole('button', {name: '会話を更新'}));
        expect(await screen.findByText('見本の通信エラー')).toBeTruthy();
        expect(screen.getByText(/返事 2 本文/)).toBeTruthy();
        expect(screen.queryByRole('button', {name: 'もう一度読み込む'})).toBeNull();

        failThread = false;
        entries.push({
          id: 'sess-refresh-2-a5',
          kind: 'message',
          role: 'assistant',
          text: '返事 5 本文 追加の返事',
          visuals: [],
        });
        await user.click(screen.getByRole('button', {name: '会話を更新'}));
        expect(await screen.findByText(/返事 5 本文/)).toBeTruthy();
        expect(chatStream().scrollTop).toBe(260);
        const after = firstVisibleRow()!;
        expect(after.text).toBe(before.text);
        expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(8);
      } finally {
        geo.restore();
      }
    });

    it('follows new replies only at the bottom and does not move while reading midway', async () => {
      const geo = installChatGeometry();
      try {
        const fixture = makeKeepFixture({sessionId: 'sess-follow-3', replyCount: 4});
        const entries = [...fixture.entries];
        mockKeepChatFetch(fixture, () => entries);
        const user = userEvent.setup();
        render(<App />);
        await screen.findByText('この内容で進めてよいですか？');
        await user.click(screen.getByRole('button', {name: /^チャット$/}));
        await screen.findByText('会話を残す');
        await user.click(screen.getByText('会話を残す'));
        await screen.findByText(/返事 4 本文/);
        const stream = chatStream();
        expect(stream.scrollTop).toBe(500);
        expect(stream.scrollHeight - stream.scrollTop - stream.clientHeight).toBe(0);

        entries.push({
          id: 'sess-follow-3-a5',
          kind: 'message',
          role: 'assistant',
          text: '返事 5 本文 新しい返事',
          visuals: [],
        });
        await user.click(screen.getByRole('button', {name: '会話を更新'}));
        expect(await screen.findByText(/返事 5 本文/)).toBeTruthy();
        expect(stream.scrollTop).toBe(600);
        expect(stream.scrollHeight - stream.scrollTop - stream.clientHeight).toBe(0);

        stream.scrollTop = 240;
        fireEvent.scroll(stream);
        const before = firstVisibleRow()!;
        entries.push({
          id: 'sess-follow-3-a6',
          kind: 'message',
          role: 'assistant',
          text: '返事 6 本文 また新しい返事',
          visuals: [],
        });
        await user.click(screen.getByRole('button', {name: '会話を更新'}));
        expect(await screen.findByText(/返事 6 本文/)).toBeTruthy();
        expect(stream.scrollTop).toBe(240);
        const after = firstVisibleRow()!;
        expect(after.text).toBe(before.text);
        expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(8);
      } finally {
        geo.restore();
      }
    });

    it('stores only hashed markers for a remote-host chat position and restores it', async () => {
      const geo = installChatGeometry();
      try {
        const fixture = makeKeepFixture({
          sessionId: 'sess-office-4',
          hostId: 'work-laptop',
          hostName: 'work-laptop',
          replyCount: 6,
        });
        mockKeepChatFetch(fixture, () => fixture.entries);
        const user = userEvent.setup();
        render(<App />);
        await screen.findByText('この内容で進めてよいですか？');
        await user.click(screen.getByRole('button', {name: /^チャット$/}));
        await screen.findByText('会話を残す');
        await user.click(screen.getByText('会話を残す'));
        await screen.findByText(/返事 3 本文/);
        const stream = chatStream();
        stream.scrollTop = 430;
        fireEvent.scroll(stream);
        await pause(250);
        const before = firstVisibleRow()!;

        const storedRaw = window.localStorage.getItem('orca-bot-chat:view-state:v1') ?? '';
        expect(storedRaw).toBeTruthy();
        expect(storedRaw).not.toContain('sess-office-4');
        expect(storedRaw).not.toContain('sess-office-4-a3');
        expect(storedRaw).not.toContain('work-laptop');
        const storedState = JSON.parse(storedRaw) as {
          chats?: {
            open?: string;
            positions?: Record<string, {entry: string; px: number}>;
          };
        };
        expect(storedState.chats?.open).toMatch(/^[0-9a-f]{16}$/);
        expect(Object.keys(storedState.chats?.positions ?? {})).toHaveLength(1);
        expect(Object.keys(storedState.chats?.positions ?? {})[0]).toMatch(/^[0-9a-f]{16}$/);

        await user.click(screen.getByRole('button', {name: /対応待ち/}));
        await user.click(screen.getByRole('button', {name: /^チャット$/}));
        expect(await screen.findByText(/返事 3 本文/)).toBeTruthy();
        expect(chatStream().scrollTop).toBe(430);
        const after = firstVisibleRow()!;
        expect(after.text).toBe(before.text);
        expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(8);
      } finally {
        geo.restore();
      }
    });

    it('re-selecting the open chat keeps the read reply and px', async () => {
      const geo = installChatGeometry();
      try {
        const base = makeKeepFixture({sessionId: 'sess-same-6', replyCount: 6});
        const fixture: KeepFixture = {
          ...base,
          group: {
            ...base.group,
            subChats: [
              {
                sessionId: 'sess-other',
                title: '別の会話',
                isHome: false,
                live: 'idle',
                unread: false,
                preview: '別の会話',
                updatedAtMs: 900,
                updatedLabel: '1分前',
              },
            ],
          },
        };
        let threadGets = 0;
        let holdNext = false;
        let releaseThread: (() => void) | null = null;
        mockKeepChatFetch(fixture, () => fixture.entries, {
          onThreadGet: () => {
            threadGets += 1;
          },
          waitThread: () => {
            if (!holdNext) return null;
            holdNext = false;
            return new Promise<void>((resolve) => {
              releaseThread = resolve;
            });
          },
        });
        const user = userEvent.setup();
        render(<App />);
        await screen.findByText('この内容で進めてよいですか？');
        await user.click(screen.getByRole('button', {name: /^チャット$/}));
        await screen.findByText('会話を残す');
        await user.click(screen.getByText('会話を残す'));
        await screen.findByText(/返事 3 本文/);
        const stream = chatStream();
        stream.scrollTop = 430;
        fireEvent.scroll(stream);
        const before = firstVisibleRow()!;
        await waitFor(() =>
          expect(window.localStorage.getItem('orca-bot-chat:view-state:v1')).toBeTruthy(),
        );
        const getsBefore = threadGets;
        const activeChip = document.querySelector<HTMLButtonElement>(
          '.chat-open-tab-chip[aria-selected="true"]',
        );
        expect(activeChip).not.toBeNull();
        holdNext = true;
        await user.click(activeChip!);
        await waitFor(() => expect(threadGets).toBe(getsBefore + 1));
        expect(screen.getByText(/返事 3 本文/)).toBeTruthy();
        expect(document.querySelector('.skeleton-list')).toBeNull();
        await user.click(screen.getByRole('button', {name: '会話を更新'}));
        await pause(30);
        expect(threadGets).toBe(getsBefore + 1);
        await act(async () => {
          releaseThread?.();
          await Promise.resolve();
        });
        await waitFor(() => expect(screen.getByText(/返事 3 本文/)).toBeTruthy());
        expect(chatStream().scrollTop).toBe(430);
        const after = firstVisibleRow()!;
        expect(after.text).toBe(before.text);
        expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(8);
        await pause(200);
        const storedRaw = window.localStorage.getItem('orca-bot-chat:view-state:v1')!;
        const stored = JSON.parse(storedRaw) as {
          chats?: {positions?: Record<string, {entry: string; px: number}>};
        };
        const positions = stored.chats?.positions ?? {};
        const keys = Object.keys(positions);
        expect(keys).toHaveLength(1);
        expect(keys[0]).toMatch(/^[0-9a-f]{16}$/);
        expect(positions[keys[0]!]!.px).toBe(before.top);
        expect(storedRaw).not.toContain('sess-same-6');
        expect(storedRaw).not.toContain('sess-same-6-a3');
      } finally {
        geo.restore();
      }
    });

    it('reloading the app starts at the same open conversation and position', async () => {
      const geo = installChatGeometry();
      try {
        const fixture = makeKeepFixture({sessionId: 'sess-reload-5', replyCount: 6});
        mockKeepChatFetch(fixture, () => fixture.entries);
        const user = userEvent.setup();
        const first = render(<App />);
        await screen.findByText('この内容で進めてよいですか？');
        await user.click(screen.getByRole('button', {name: /^チャット$/}));
        await screen.findByText('会話を残す');
        await user.click(screen.getByText('会話を残す'));
        await screen.findByText(/返事 3 本文/);
        const stream = chatStream();
        stream.scrollTop = 430;
        fireEvent.scroll(stream);
        const before = firstVisibleRow()!;
        await pause(250);
        first.unmount();

        render(<App />);
        expect(await screen.findByText(/返事 3 本文/)).toBeTruthy();
        expect(screen.getByRole('button', {name: /^チャット$/}).getAttribute('aria-current')).toBe(
          'page',
        );
        expect(chatStream().scrollTop).toBe(430);
        const after = firstVisibleRow()!;
        expect(after.text).toBe(before.text);
        expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(8);
      } finally {
        geo.restore();
      }
    });
  });

  it('shows failure and retry when a chat frame fails to load and reloads height on retry', async () => {
    const bot = {
      id: 'Atlas',
      orcaBotId: 'bot-atlas',
      name: 'Atlas',
      role: '見本',
      monogram: 'At',
      toneClass: 'bot-tone-slate',
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({
          ok: true,
          mode: 'live',
          bots: {Atlas: bot},
          items: [],
          failedBots: [],
          offlineHosts: [],
        });
      }
      if (url.includes('/api/chats/sess-visual-broken/seen')) return jsonRes({ok: true});
      if (url.includes('/api/chats/sess-visual-broken')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-visual-broken',
          fence: 'f1',
          working: false,
          firstUnreadEntryId: null,
          entries: [
            {
              id: 'v2',
              kind: 'message',
              role: 'assistant',
              text: '見本です。',
              visuals: [{file: 'sample.html', title: '見本の枠'}],
            },
          ],
        });
      }
      if (url.includes('/api/chats')) {
        return jsonRes({
          ok: true,
          offlineHosts: [],
          groups: [
            {
              groupKey: 'local::Atlas',
              botId: 'Atlas',
              orcaBotId: 'bot-atlas',
              hostId: 'local',
              hostName: 'work-laptop',
              bot,
              homeChat: {
                sessionId: 'sess-visual-broken',
                title: 'Home',
                isHome: true,
                live: 'idle',
                unread: false,
                preview: '見本スレッド',
                updatedAtMs: 1000,
                updatedLabel: 'たった今',
              },
              subChats: [],
              unreadCount: 0,
              latestAtMs: 1000,
            },
          ],
        });
      }
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('navigation', {name: 'メイン画面切替'});
    await user.click(screen.getByRole('button', {name: /^チャット$/}));
    await user.click((await screen.findAllByText('見本スレッド'))[0]!);

    const iframe = (await screen.findByTitle('見本の枠')) as HTMLIFrameElement;
    const originalSrc = iframe.getAttribute('src');
    fireEvent.load(iframe);
    await waitFor(
      () => expect(screen.getByText('表示データを読み込めませんでした')).toBeTruthy(),
      {timeout: 2500},
    );

    await user.click(screen.getByRole('button', {name: '再試行'}));
    const retried = (await screen.findByTitle('見本の枠')) as HTMLIFrameElement;
    expect(retried.getAttribute('src')).not.toBe(originalSrc);
    expect(screen.queryByText('表示データを読み込めませんでした')).toBeNull();

    const frameId = new URL(retried.getAttribute('src')!, window.location.href).searchParams.get('id')!;
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {data: {__orcaVisualId: frameId, height: 260}}),
      );
    });
    await waitFor(() => expect(retried.style.height).toBe('260px'));
  });

  it('retries a failed Needs You attached image automatically', async () => {
    const imageUrl = './api/items/live-image/images/0';
    const payload = {
      ...SAMPLE_LIVE_PAYLOAD,
      items: [
        {
          uid: 'live-image',
          number: 621,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          project: '画像',
          title: '画像確認',
          questionId: 'e621',
          question: '画像プレビューの確認',
          summary: '画像の要約',
          fullContext: '画像の背景',
          options: [{label: '確認しました'}],
          links: [],
          images: [{name: 'shot.png', url: imageUrl}],
          updatedAtMinutesAgo: 1,
          updatedLabel: '1分前',
          unread: false,
          status: 'needs_you',
        },
      ],
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/api/inbox')) return jsonRes(payload);
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByText('画像プレビューの確認'));
    const thumb = await screen.findByRole('button', {name: 'shot.png'});
    const image = within(thumb).getByRole('img', {name: 'shot.png'});
    expect(image.getAttribute('src')).toBe(imageUrl);

    fireEvent.error(image);
    await waitFor(
      () =>
        expect(screen.getByRole('img', {name: 'shot.png'}).getAttribute('src')).toBe(
          `${imageUrl}?retry=1`,
        ),
      {timeout: 1600},
    );
  });

  it('retries a failed chat image automatically', async () => {
    const bot = {
      id: 'Atlas',
      orcaBotId: 'bot-atlas',
      name: 'Atlas',
      role: '見本',
      monogram: 'At',
      toneClass: 'bot-tone-slate',
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({
          ok: true,
          mode: 'live',
          bots: {Atlas: bot},
          items: [],
          failedBots: [],
          offlineHosts: [],
        });
      }
      if (url.includes('/api/chats/sess-chat-image/seen')) return jsonRes({ok: true});
      if (url.includes('/api/chats/sess-chat-image')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-chat-image',
          fence: 'f1',
          working: false,
          firstUnreadEntryId: null,
          entries: [
            {
              id: 'a1',
              kind: 'message',
              role: 'assistant',
              text: '画像です',
              visuals: [],
              images: [{url: '/media/slow.svg', alt: '見本画像'}],
            },
          ],
        });
      }
      if (url.includes('/api/chats')) {
        return jsonRes({
          ok: true,
          offlineHosts: [],
          groups: [
            {
              groupKey: 'local::Atlas',
              botId: 'Atlas',
              orcaBotId: 'bot-atlas',
              hostId: 'local',
              hostName: 'work-laptop',
              bot,
              homeChat: {
                sessionId: 'sess-chat-image',
                title: 'Home',
                isHome: true,
                live: 'idle',
                unread: false,
                preview: '画像スレッド',
                updatedAtMs: 1000,
                updatedLabel: 'たった今',
              },
              subChats: [],
              unreadCount: 0,
              latestAtMs: 1000,
            },
          ],
        });
      }
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('navigation', {name: 'メイン画面切替'});
    await user.click(screen.getByRole('button', {name: /^チャット$/}));
    await user.click((await screen.findAllByText('画像スレッド'))[0]!);
    const image = await screen.findByAltText('見本画像');
    fireEvent.error(image);
    await waitFor(
      () =>
        expect(screen.getByAltText('見本画像').getAttribute('src')).toBe(
          '/media/slow.svg?retry=1',
        ),
      {timeout: 1600},
    );
  });

  it('reports that a chat message could not be sent when sending fails', async () => {
    const bot = {
      id: 'Atlas',
      orcaBotId: 'bot-atlas',
      name: 'Atlas',
      role: '見本',
      monogram: 'At',
      toneClass: 'bot-tone-slate',
    };
    let sendCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({
          ok: true,
          mode: 'live',
          bots: {Atlas: bot},
          items: [],
          failedBots: [],
          offlineHosts: [],
        });
      }
      if (url.includes('/api/chats/sess-send-fail/seen')) return jsonRes({ok: true});
      if (url.includes('/api/chats/sess-send-fail/send') && init?.method === 'POST') {
        sendCalls += 1;
        if (sendCalls === 1) {
          return new Response('injected failure', {
            status: 503,
            headers: {'content-type': 'text/plain'},
          });
        }
        throw new TypeError('Failed to fetch');
      }
      if (url.includes('/api/chats/sess-send-fail')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-send-fail',
          fence: 'f1',
          working: false,
          firstUnreadEntryId: null,
          entries: [],
        });
      }
      if (url.includes('/api/chats')) {
        return jsonRes({
          ok: true,
          offlineHosts: [],
          groups: [
            {
              groupKey: 'local::Atlas',
              botId: 'Atlas',
              orcaBotId: 'bot-atlas',
              hostId: 'local',
              hostName: 'work-laptop',
              bot,
              homeChat: {
                sessionId: 'sess-send-fail',
                title: 'Home',
                isHome: true,
                live: 'idle',
                unread: false,
                preview: '送信テスト',
                updatedAtMs: 1000,
                updatedLabel: 'たった今',
              },
              subChats: [],
              unreadCount: 0,
              latestAtMs: 1000,
            },
          ],
        });
      }
      return jsonRes({ok: true});
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('navigation', {name: 'メイン画面切替'});
    await user.click(screen.getByRole('button', {name: /^チャット$/}));
    await user.click((await screen.findAllByText('送信テスト'))[0]!);

    const composer = await screen.findByLabelText('ボットへメッセージを送る');
    await user.type(composer, '進めて');
    await user.click(screen.getByRole('button', {name: 'メッセージを送信'}));

    expect(await screen.findByText('送れませんでした: 通信エラー')).toBeTruthy();
    expect(screen.queryByText('読み込めませんでした')).toBeNull();
    expect(screen.getByText('進めて')).toBeTruthy();
    expect(screen.getByLabelText('ボットへメッセージを送る').textContent).not.toContain('進めて');

    await user.click(screen.getByRole('button', {name: 'もう一度送る'}));
    await waitFor(() => expect(sendCalls).toBe(2));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByText('送れませんでした: 通信エラー')).toBeTruthy();
    expect(screen.getAllByText('進めて')).toHaveLength(1);
    expect(screen.queryByText(/Failed to fetch/)).toBeNull();
  });

  it('a notification direct URL message while on Chats switches to Needs You and opens the item', async () => {
    const sw = installServiceWorkerNotifications({notifications: []});
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/chats')) return jsonRes({ok: true, offlineHosts: [], groups: []});
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');

    const chatsTab = screen.getByRole('button', {name: /^チャット$/});
    await user.click(chatsTab);
    await waitFor(() => expect(chatsTab.getAttribute('aria-current')).toBe('page'));

    act(() => {
      sw.dispatchMessage({
        type: 'orca-bot-chat:navigate',
        url: `${window.location.origin}/?uid=live-569`,
      });
    });

    await waitFor(() =>
      expect(screen.getByRole('button', {name: /対応待ち/}).getAttribute('aria-current')).toBe(
        'page',
      ),
    );
    expect(await screen.findByText('ログインをお願いできますか？')).toBeTruthy();
  });

  it('retries automatically and opens the item when the first list fetch from a notification link fails', async () => {
    window.history.replaceState({}, '', '/?lang=ja&uid=live-569');
    let inboxCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        inboxCalls += 1;
        if (inboxCalls === 1) {
          return new Response('injected failure', {
            status: 503,
            headers: {'content-type': 'text/plain'},
          });
        }
        return jsonRes(SAMPLE_LIVE_PAYLOAD);
      }
      return jsonRes({ok: true});
    });

    render(<App />);
    expect(
      await screen.findByText('ログインをお願いできますか？', {}, {timeout: 3000}),
    ).toBeTruthy();
    expect(inboxCalls).toBe(2);
    expect(screen.queryByText('読み込めませんでした')).toBeNull();
  });
});

function installChatGeometry(): {restore: () => void} {
  const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
  const ownScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
  const ownClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
  const ownScrollTop = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTop');
  const baseScrollHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight')?.get;
  const baseClientHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')?.get;
  const baseScrollTop = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
  const baseGetRect = Object.getOwnPropertyDescriptor(Element.prototype, 'getBoundingClientRect');
  const scrollPositions = new WeakMap<HTMLElement, number>();
  const isStream = (el: Element) => Boolean(el.classList?.contains('chat-stream'));
  const rowsOf = (stream: Element) =>
    Array.from(stream.querySelectorAll<HTMLElement>('.chat-msg-row'));
  const contentHeight = (stream: Element) => 200 + rowsOf(stream).length * 100;
  const maxScroll = (stream: Element) => Math.max(0, contentHeight(stream) - 500);
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
    configurable: true,
    get(this: HTMLElement) {
      if (isStream(this)) return contentHeight(this);
      return baseScrollHeight ? baseScrollHeight.call(this) : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get(this: HTMLElement) {
      if (isStream(this)) return 500;
      return baseClientHeight ? baseClientHeight.call(this) : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
    configurable: true,
    get(this: HTMLElement) {
      if (isStream(this)) return scrollPositions.get(this) ?? 0;
      return baseScrollTop?.get ? baseScrollTop.get.call(this) : 0;
    },
    set(this: HTMLElement, value: number) {
      if (isStream(this)) {
        const next = Number(value) || 0;
        scrollPositions.set(this, Math.min(maxScroll(this), Math.max(0, next)));
        return;
      }
      baseScrollTop?.set?.call(this, value);
    },
  });
  const makeRect = (top: number, height: number, width = 360): DOMRect =>
    ({
      x: 0,
      y: top,
      top,
      left: 0,
      right: width,
      bottom: top + height,
      width,
      height,
      toJSON: () => ({}),
    }) as DOMRect;
  Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    value(this: HTMLElement) {
      if (isStream(this)) return makeRect(0, 500);
      if (this.classList?.contains('chat-msg-row')) {
        const stream = this.closest<HTMLElement>('.chat-stream');
        if (stream) {
          const index = rowsOf(stream).indexOf(this);
          const top = 10 + index * 100 - (scrollPositions.get(stream) ?? 0);
          return makeRect(top, 90);
        }
      }
      return makeRect(0, 0, 0);
    },
  });
  return {
    restore() {
      const restoreOwn = (
        target: Record<string, unknown>,
        name: string,
        descriptor: PropertyDescriptor | undefined,
      ) => {
        if (descriptor) Object.defineProperty(target, name, descriptor);
        else delete target[name];
      };
      restoreOwn(proto, 'scrollHeight', ownScrollHeight);
      restoreOwn(proto, 'clientHeight', ownClientHeight);
      restoreOwn(proto, 'scrollTop', ownScrollTop);
      delete proto.getBoundingClientRect;
      if (baseGetRect?.value) {
        Object.defineProperty(Element.prototype, 'getBoundingClientRect', baseGetRect);
      }
    },
  };
}

function installServiceWorkerNotifications({
  notifications,
}: {
  notifications: Array<{tag: string; data?: Record<string, unknown>}>;
}) {
  const entries = notifications.map((entry) => {
    const record = {
      ...entry,
      closed: false,
      close: vi.fn(() => {
        record.closed = true;
      }),
    };
    return record;
  });
  const messageListeners = new Set<(event: MessageEvent) => void>();
  const registration = {
    getNotifications: vi.fn(async (filter?: {tag?: string}) =>
      entries.filter((entry) => !entry.closed && (!filter?.tag || entry.tag === filter.tag)),
    ),
    pushManager: {
      getSubscription: vi.fn(async () => null),
      subscribe: vi.fn(),
    },
  };
  const serviceWorker = {
    register: vi.fn(async () => registration),
    ready: Promise.resolve(registration),
    addEventListener: vi.fn((type: string, listener: (event: MessageEvent) => void) => {
      if (type === 'message') messageListeners.add(listener);
    }),
    removeEventListener: vi.fn((type: string, listener: (event: MessageEvent) => void) => {
      if (type === 'message') messageListeners.delete(listener);
    }),
  };
  Object.defineProperty(window, 'Notification', {
    configurable: true,
    value: {permission: 'default', requestPermission: vi.fn(async () => 'default')},
  });
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: serviceWorker,
  });
  return {
    notifications: entries,
    registration,
    serviceWorker,
    dispatchMessage: (data: unknown) => {
      for (const listener of messageListeners) {
        listener({data} as MessageEvent);
      }
    },
  };
}

describe('#84 chat send identity and compositions', () => {
  const bot = {
    id: 'Atlas',
    orcaBotId: 'bot-atlas',
    name: 'Atlas',
    role: '見本',
    monogram: 'At',
    toneClass: 'bot-tone-slate',
  };

  function installChatFetch(
    sessionId: string,
    {
      onSend,
      onThread,
    }: {
      onSend: (body: Record<string, unknown>) => Response | Promise<Response>;
      onThread?: () => Record<string, unknown>;
    },
  ) {
    let threadCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return jsonRes({
          ok: true,
          mode: 'live',
          bots: {Atlas: bot},
          items: [],
          failedBots: [],
          offlineHosts: [],
        });
      }
      if (url.includes(`/api/chats/${sessionId}/seen`)) return jsonRes({ok: true});
      if (url.includes(`/api/chats/${sessionId}/send`) && init?.method === 'POST') {
        const body = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        return onSend(body);
      }
      if (url.includes(`/api/chats/${sessionId}`)) {
        threadCalls += 1;
        return jsonRes(
          onThread?.() ?? {
            ok: true,
            sessionId,
            fence: 'f1',
            working: false,
            firstUnreadEntryId: null,
            entries: [],
            submissions: [],
          },
        );
      }
      if (url.includes('/api/chats')) {
        return jsonRes({
          ok: true,
          offlineHosts: [],
          groups: [
            {
              groupKey: 'local::Atlas',
              botId: 'Atlas',
              orcaBotId: 'bot-atlas',
              hostId: 'local',
              hostName: 'work-laptop',
              bot,
              homeChat: {
                sessionId,
                title: 'Home',
                isHome: true,
                live: 'idle',
                unread: false,
                preview: '送信テスト',
                updatedAtMs: 1000,
                updatedLabel: 'たった今',
              },
              subChats: [],
              unreadCount: 0,
              latestAtMs: 1000,
            },
          ],
        });
      }
      return jsonRes({ok: true});
    });
    return {threadCalls: () => threadCalls};
  }

  async function openChat(user: {
    click: (element: Element) => Promise<void>;
    type: (element: Element, text: string) => Promise<void>;
  }) {
    render(<App />);
    await screen.findByRole('navigation', {name: 'メイン画面切替'});
    await user.click(screen.getByRole('button', {name: /^チャット$/}));
    await user.click((await screen.findAllByText('送信テスト'))[0]!);
    return screen.findByLabelText('ボットへメッセージを送る');
  }

  it('clears the chat input during composition on send and discards the committed sent text', async () => {
    const sentBodies: Array<Record<string, unknown>> = [];
    installChatFetch('sess-compose', {
      onSend: (body) => {
        sentBodies.push(body);
        return jsonRes({ok: true, operationId: `op-${sentBodies.length}`});
      },
    });
    const user = userEvent.setup();
    const composer = await openChat(user);
    fireEvent.compositionStart(composer);
    composer.textContent = '変換中の文';
    fireEvent.input(composer);
    const sendButton = screen.getByRole('button', {name: 'メッセージを送信'}) as HTMLButtonElement;
    expect(sendButton.disabled).toBe(false);
    await user.click(sendButton);
    await waitFor(() => expect(sentBodies).toHaveLength(1));
    expect(sentBodies[0]?.text).toBe('変換中の文');
    expect(composer.textContent).toBe('');

    composer.textContent = '変換中の文';
    fireEvent.compositionEnd(composer);
    expect(composer.textContent).toBe('');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sentBodies).toHaveLength(1);
    expect((screen.getByRole('button', {name: 'メッセージを送信'}) as HTMLButtonElement).disabled).toBe(
      true,
    );

    composer.textContent = '次の文';
    fireEvent.input(composer);
    expect(composer.textContent).toBe('次の文');
    await user.click(screen.getByRole('button', {name: 'メッセージを送信'}));
    await waitFor(() => expect(sentBodies).toHaveLength(2));
    expect(sentBodies[1]?.text).toBe('次の文');
  });

  it('reuses a clientOperationId on resend and changes it after edits or after success', async () => {
    const sentBodies: Array<Record<string, unknown>> = [];
    let sendCalls = 0;
    installChatFetch('sess-id', {
      onSend: (body) => {
        sentBodies.push(body);
        sendCalls += 1;
        if (sendCalls === 1) {
          return new Response('injected failure', {
            status: 503,
            headers: {'content-type': 'text/plain'},
          });
        }
        return jsonRes({ok: true, operationId: `op-${sendCalls}`});
      },
    });
    const user = userEvent.setup();
    const composer = await openChat(user);
    await user.type(composer, '進めて');
    await user.click(screen.getByRole('button', {name: 'メッセージを送信'}));
    expect(await screen.findByText('送れませんでした: 通信エラー')).toBeTruthy();
    expect(composer.textContent).toBe('');

    await user.click(screen.getByRole('button', {name: 'もう一度送る'}));
    await waitFor(() => expect(sentBodies).toHaveLength(2));
    expect(String(sentBodies[0]?.clientOperationId)).toMatch(/^\d{13}-[0-9a-f]{32}$/);
    expect(sentBodies[1]?.clientOperationId).toBe(sentBodies[0]?.clientOperationId);
    await waitFor(() => expect(screen.getByText('送信待ち')).toBeTruthy());

    await user.type(composer, '進めて2');
    await user.click(screen.getByRole('button', {name: 'メッセージを送信'}));
    await waitFor(() => expect(sentBodies).toHaveLength(3));
    expect(sentBodies[2]?.clientOperationId).not.toBe(sentBodies[1]?.clientOperationId);
    await waitFor(() => expect(composer.textContent).toBe(''));

    await user.type(composer, 'はい');
    await user.click(screen.getByRole('button', {name: 'メッセージを送信'}));
    await waitFor(() => expect(sentBodies).toHaveLength(4));
    await waitFor(() => expect(composer.textContent).toBe(''));
    await user.type(composer, 'はい');
    await user.click(screen.getByRole('button', {name: 'メッセージを送信'}));
    await waitFor(() => expect(sentBodies).toHaveLength(5));
    expect(sentBodies[4]?.clientOperationId).not.toBe(sentBodies[3]?.clientOperationId);
    expect(sentBodies[4]?.text).toBe('はい');
  });

  it('treats an attachment message as sent when its operation id appears in the reloaded thread', async () => {
    const sentBodies: Array<Record<string, unknown>> = [];
    let arrivedId = '';
    let threadCalls = 0;
    installChatFetch('sess-attach', {
      onSend: (body) => {
        sentBodies.push(body);
        arrivedId = String(body.clientOperationId ?? '');
        return new Response(JSON.stringify({ok: false, error: 'Message id was already used'}), {
          status: 502,
          headers: {'content-type': 'application/json'},
        });
      },
      onThread: () => {
        threadCalls += 1;
        return {
          ok: true,
          sessionId: 'sess-attach',
          fence: 1,
          working: false,
          firstUnreadEntryId: null,
          entries:
            threadCalls > 1 && arrivedId
              ? [
                  {
                    id: `orca:${arrivedId}`,
                    kind: 'message',
                    role: 'user',
                    text: '添付送信',
                    visuals: [],
                  },
                ]
              : [],
          submissions:
            threadCalls > 1 && arrivedId
              ? [
                  {
                    clientMessageId: arrivedId,
                    dispatchState: 'accepted',
                    providerItemId: 'claude:sess-attach:p1',
                  },
                ]
              : [],
        };
      },
    });
    const user = userEvent.setup();
    const composer = await openChat(user);
    const file = new File(['memo'], 'notes.txt', {type: 'text/plain'});
    fireEvent.paste(composer, {
      clipboardData: {files: [file], items: [], getData: () => ''},
    });
    expect(await screen.findByRole('list', {name: '添付予定のファイル'})).toBeTruthy();
    await user.type(composer, '添付送信');
    await user.click(screen.getByRole('button', {name: 'メッセージを送信'}));
    await waitFor(() => expect(sentBodies).toHaveLength(1));
    expect(String(sentBodies[0]?.clientOperationId)).toMatch(/^\d{13}-[0-9a-f]{32}$/);
    await waitFor(() => expect(threadCalls).toBeGreaterThanOrEqual(2));
    expect(await screen.findByText('届いた')).toBeTruthy();
    expect(screen.queryByText('送信待ち')).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(/送れませんでした/)).toBeNull();
    expect(composer.textContent).toBe('');
    expect(sentBodies).toHaveLength(1);
  });

  it('clears the Needs You reply input during composition on send and discards the committed sent text', async () => {
    const answerBodies: Array<Record<string, unknown>> = [];
    let resolveAnswer: (response: Response) => void = () => {};
    const answerResponse = new Promise<Response>((resolve) => {
      resolveAnswer = resolve;
    });
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/mark') && init?.method === 'POST') return jsonRes({ok: true});
      if (url.includes('/answer') && init?.method === 'POST') {
        answerBodies.push(JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>);
        return answerResponse;
      }
      if (url.includes('/api/chats')) return jsonRes({ok: true, offlineHosts: [], groups: []});
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await settle();
    const composer = screen.getByLabelText('ひとこと添える・自由入力');
    fireEvent.compositionStart(composer);
    composer.textContent = '返事の下書き';
    fireEvent.input(composer);
    await user.click(screen.getByRole('button', {name: /進める/}));
    await waitFor(() => expect(answerBodies).toHaveLength(1));
    expect(answerBodies[0]?.text).toBe('進める\n返事の下書き');
    expect(composer.textContent).toBe('');

    composer.textContent = '返事の下書き';
    fireEvent.compositionEnd(composer);
    expect(composer.textContent).toBe('');
    resolveAnswer(jsonRes({ok: true, eventId: 'e1'}));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(answerBodies).toHaveLength(1);
  });
});

describe('#94 view restore across reload', () => {
  const openButton = () => screen.queryByRole('button', {name: /^進める/});
  const stageItem = {
    ...SAMPLE_LIVE_PAYLOAD.items[0],
    uid: 'item-remote-secret',
    hostId: 'work-laptop',
    hostName: 'work-laptop',
    title: '秘密の題名',
    question: 'リモートの確認',
    options: [{label: '進める', recommended: true}],
    unread: false,
  };
  const remoteGroup = {
    groupKey: 'work-laptop::bot-atlas',
    botId: 'Atlas',
    orcaBotId: SAMPLE_BOTS.Atlas.orcaBotId,
    hostId: 'work-laptop',
    hostName: 'work-laptop',
    bot: SAMPLE_BOTS.Atlas,
    homeChat: {
      sessionId: 'sess-office-secret',
      title: 'Remote title secret',
      isHome: true,
      live: 'idle',
      unread: false,
      preview: '秘密のプレビュー',
      updatedAtMs: 1000,
      updatedLabel: 'たった今',
    },
    subChats: [],
    unreadCount: 0,
    latestAtMs: 1000,
  };
  const mockInbox = (payload: unknown = SAMPLE_LIVE_PAYLOAD) => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(payload);
      if (url.includes('/mark') && init?.method === 'POST') return jsonRes({ok: true});
      if (url.includes('/answer') && init?.method === 'POST') return jsonRes({ok: true});
      if (url.includes('/api/chats/sess-office-secret')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-office-secret',
          fence: 'f1',
          working: false,
          firstUnreadEntryId: null,
          entries: [
            {
              id: 'sess-office-secret-a1',
              kind: 'message',
              role: 'assistant',
              text: 'リモートの返事',
              visuals: [],
            },
          ],
        });
      }
      if (url.includes('/seen') && init?.method === 'POST') return jsonRes({ok: true});
      if (url.includes('/api/usage')) {
        return jsonRes({
          ok: true,
          indexing: false,
          pending: false,
          dailyUsage: {todayUsd: 0, yesterdayUsd: 0, total28dUsd: 0, days: []},
          providers: [],
        });
      }
      if (url.includes('/api/chats')) {
        return jsonRes({ok: true, offlineHosts: [], groups: [remoteGroup]});
      }
      return jsonRes({ok: true});
    });
  };
  const storedValues = () =>
    Object.keys(window.localStorage)
      .map((key) => window.localStorage.getItem(key) ?? '')
      .join('\n');

  it('restores the open inbox item after reload and keeps a detail frame while loading', async () => {
    let holdNextInbox = false;
    let releaseInbox: (() => void) | null = null;
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        if (holdNextInbox) {
          holdNextInbox = false;
          await new Promise<void>((resolve) => {
            releaseInbox = resolve;
          });
        }
        return jsonRes(SAMPLE_LIVE_PAYLOAD);
      }
      if (url.includes('/mark') && init?.method === 'POST') return jsonRes({ok: true});
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    const first = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await screen.findByRole('button', {name: /^進める/}, {timeout: 5000});
    first.unmount();

    holdNextInbox = true;
    render(<App />);
    await waitFor(() => expect(releaseInbox).not.toBeNull());
    expect(screen.queryByRole('heading', {name: '対応待ち'})).toBeNull();
    expect(document.querySelector('.list-column')).toBeNull();
    expect(document.querySelector('.detail-column')).not.toBeNull();

    act(() => {
      releaseInbox?.();
    });
    expect(await screen.findByRole('button', {name: /^進める/}, {timeout: 5000})).toBeTruthy();
  });

  it('restores the selected top tab after reload', async () => {
    mockInbox();
    const user = userEvent.setup();
    const first = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /^チャット$/}));
    expect(await screen.findByRole('heading', {name: 'チャット'}, {timeout: 5000})).toBeTruthy();
    first.unmount();

    render(<App />);
    expect(await screen.findByRole('heading', {name: 'チャット'}, {timeout: 5000})).toBeTruthy();
    expect(screen.getByRole('button', {name: /^チャット$/}).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('?uid= opens that item before the restored view state', async () => {
    mockInbox();
    const user = userEvent.setup();
    const first = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await screen.findByRole('button', {name: /^進める/}, {timeout: 5000});
    first.unmount();

    window.history.replaceState({}, '', '/?lang=ja&uid=live-569');
    render(<App />);
    expect(await screen.findByRole('button', {name: /^ログイン完了/})).toBeTruthy();
    expect(screen.queryByRole('heading', {name: '対応待ち'})).toBeNull();
  });

  it('shows the list when the restored item is no longer present', async () => {
    mockInbox();
    const user = userEvent.setup();
    const first = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await screen.findByRole('button', {name: /^進める/}, {timeout: 5000});
    first.unmount();

    vi.restoreAllMocks();
    mockInbox({
      ...SAMPLE_LIVE_PAYLOAD,
      items: SAMPLE_LIVE_PAYLOAD.items.filter((item) => item.uid !== 'live-529'),
    });
    render(<App />);
    expect(await screen.findByRole('heading', {name: '対応待ち'}, {timeout: 5000})).toBeTruthy();
    expect(screen.queryByRole('button', {name: /^進める/})).toBeNull();
  });

  it('restores the thread scroll position and hashes remote identifiers in storage', async () => {
    mockInbox({...SAMPLE_LIVE_PAYLOAD, items: [stageItem]});
    const user = userEvent.setup();
    const first = render(<App />);
    await screen.findByText('リモートの確認');
    await user.click(screen.getByText('リモートの確認'));
    await screen.findByRole('button', {name: /^進める/}, {timeout: 5000});
    const messages = document.querySelector<HTMLElement>('.thread-messages')!;
    messages.scrollTop = 180;
    fireEvent.scroll(messages);
    await new Promise((resolve) => setTimeout(resolve, 180));
    first.unmount();

    expect(storedValues()).not.toContain('item-remote-secret');
    expect(storedValues()).not.toContain('work-laptop');
    expect(storedValues()).not.toContain('秘密の題名');
    expect(storedValues()).not.toContain('リモートの確認');

    render(<App />);
    expect(await screen.findByRole('button', {name: /^進める/}, {timeout: 5000})).toBeTruthy();
    expect(document.querySelector<HTMLElement>('.thread-messages')!.scrollTop).toBe(180);
  });

  it('restores a remote-host conversation with only hashed markers and scroll anchor in storage', async () => {
    mockInbox();
    const first = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    fireEvent.click(screen.getByRole('button', {name: /^チャット$/}));
    fireEvent.click(await screen.findByText('秘密のプレビュー', {}, {timeout: 5000}));
    await screen.findByText('リモートの返事', {}, {timeout: 5000});
    const stream = document.querySelector<HTMLElement>('.chat-stream')!;
    Object.defineProperty(stream, 'scrollHeight', {configurable: true, value: 1200});
    Object.defineProperty(stream, 'clientHeight', {configurable: true, value: 400});
    stream.scrollTop = 300;
    fireEvent.scroll(stream);
    first.unmount();

    const values = storedValues();
    for (const raw of [
      'sess-office-secret',
      'sess-office-secret-a1',
      'work-laptop',
      'Remote title secret',
      '秘密のプレビュー',
      'リモートの返事',
    ]) {
      expect(values).not.toContain(raw);
    }

    render(<App />);
    expect(await screen.findByText('リモートの返事', {}, {timeout: 5000})).toBeTruthy();
    expect(await screen.findByRole('log', {name: '会話の履歴'}, {timeout: 5000})).toBeTruthy();
  });

  it('writes no raw item uid into browser history state when opening on mobile', async () => {
    mockInbox();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await screen.findByRole('button', {name: /^進める/}, {timeout: 5000});
    await waitFor(() => expect(overlayLayerCount(window.history.state)).toBe(1));
    expect(JSON.stringify(window.history.state)).not.toContain('live-529');
    const keys = window.history.state?.__orcaOverlay?.layers?.map(
      (layer: {key?: string}) => layer.key,
    );
    expect(keys?.[0]).toMatch(/^[0-9a-f]{16}$/);
  });

  it('restores view state within two hours and resets to the list after more than two hours on reload', async () => {
    let now = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    mockInbox();
    const user = userEvent.setup();
    const first = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await screen.findByRole('button', {name: /^進める/}, {timeout: 5000});
    first.unmount();

    now += 119 * 60 * 1000;
    const within = render(<App />);
    expect(await screen.findByRole('button', {name: /^進める/}, {timeout: 5000})).toBeTruthy();
    within.unmount();

    now += 121 * 60 * 1000;
    render(<App />);
    expect(await screen.findByRole('heading', {name: '対応待ち'}, {timeout: 5000})).toBeTruthy();
    expect(screen.queryByRole('button', {name: /^進める/})).toBeNull();
  });

  it('resets the view when returning to the foreground after more than two hours without a draft', async () => {
    let now = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const originalVisibility = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    const setVisibility = (state: string) => {
      Object.defineProperty(document, 'visibilityState', {configurable: true, value: state});
      document.dispatchEvent(new Event('visibilitychange'));
    };
    try {
      mockInbox();
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByText('この内容で進めてよいですか？'));
      await screen.findByRole('button', {name: /^進める/}, {timeout: 5000});

      act(() => setVisibility('hidden'));
      now += 121 * 60 * 1000;
      act(() => setVisibility('visible'));

      await waitFor(() =>
        expect(screen.queryByRole('button', {name: /^進める/})).toBeNull(),
      );
      expect(await screen.findByRole('heading', {name: '対応待ち'}, {timeout: 5000})).toBeTruthy();
    } finally {
      if (originalVisibility) {
        Object.defineProperty(document, 'visibilityState', originalVisibility);
      } else {
        delete (document as unknown as Record<string, unknown>).visibilityState;
      }
    }
  });

  it('keeps the current view after more than two hours when a draft is present', async () => {
    let now = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const originalVisibility = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    const setVisibility = (state: string) => {
      Object.defineProperty(document, 'visibilityState', {configurable: true, value: state});
      document.dispatchEvent(new Event('visibilitychange'));
    };
    try {
      mockInbox();
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByText('この内容で進めてよいですか？'));
      await screen.findByRole('button', {name: /^進める/}, {timeout: 5000});
      const composer = screen.getByLabelText('ひとこと添える・自由入力');
      composer.textContent = '書きかけの返事';
      fireEvent.input(composer);
      await waitFor(() => expect(composer.textContent).toBe('書きかけの返事'));

      act(() => setVisibility('hidden'));
      now += 121 * 60 * 1000;
      act(() => setVisibility('visible'));
      await new Promise((resolve) => setTimeout(resolve, 60));

      expect(screen.getByRole('button', {name: /^進める/})).toBeTruthy();
      expect(
        screen.getByLabelText('ひとこと添える・自由入力').textContent,
      ).toBe('書きかけの返事');
    } finally {
      if (originalVisibility) {
        Object.defineProperty(document, 'visibilityState', originalVisibility);
      } else {
        delete (document as unknown as Record<string, unknown>).visibilityState;
      }
    }
  });

  it('restores the usage tab and its scroll position after reload', async () => {
    mockInbox();
    const user = userEvent.setup();
    const first = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /^利用量$/}));
    await waitFor(() =>
      expect(screen.getByRole('button', {name: /^利用量$/}).getAttribute('aria-current')).toBe(
        'page',
      ),
    );
    const scroller = document.querySelector<HTMLElement>('.usage-scroller')!;
    scroller.scrollTop = 240;
    fireEvent.scroll(scroller);
    await new Promise((resolve) => setTimeout(resolve, 180));
    first.unmount();

    render(<App />);
    await waitFor(() =>
      expect(screen.getByRole('button', {name: /^利用量$/}).getAttribute('aria-current')).toBe(
        'page',
      ),
    );
    const restoredScroller = await waitFor(() => {
      const element = document.querySelector<HTMLElement>('.usage-scroller');
      expect(element).toBeTruthy();
      return element!;
    });
    expect(restoredScroller.scrollTop).toBe(240);
  });

  it('restores the inbox list scroll position after reload', async () => {
    mockInbox();
    const first = render(<App />);
    await screen.findByRole('heading', {name: '対応待ち'}, {timeout: 5000});
    const panel = document.querySelector<HTMLElement>('.list-tab-panel')!;
    panel.scrollTop = 210;
    fireEvent.scroll(panel);
    await new Promise((resolve) => setTimeout(resolve, 180));
    first.unmount();

    render(<App />);
    await screen.findByRole('heading', {name: '対応待ち'}, {timeout: 5000});
    expect(document.querySelector<HTMLElement>('.list-tab-panel')!.scrollTop).toBe(210);
  });

  it('keeps the last visible time when a hidden page is closed', async () => {
    let now = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const originalVisibility = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    const setVisibility = (state: string) => {
      Object.defineProperty(document, 'visibilityState', {configurable: true, value: state});
      document.dispatchEvent(new Event('visibilitychange'));
    };
    try {
      mockInbox();
      const user = userEvent.setup();
      const first = render(<App />);
      await screen.findByText('この内容で進めてよいですか？');
      await user.click(screen.getByText('この内容で進めてよいですか？'));
      await screen.findByRole('button', {name: /^進める/}, {timeout: 5000});

      act(() => setVisibility('hidden'));
      now += 121 * 60 * 1000;
      window.dispatchEvent(new Event('pagehide'));
      first.unmount();

      render(<App />);
      expect(await screen.findByRole('heading', {name: '対応待ち'}, {timeout: 5000})).toBeTruthy();
      expect(screen.queryByRole('button', {name: /^進める/})).toBeNull();
    } finally {
      if (originalVisibility) {
        Object.defineProperty(document, 'visibilityState', originalVisibility);
      } else {
        delete (document as unknown as Record<string, unknown>).visibilityState;
      }
    }
  });

  it('waits for the server chat list before restoring a remote conversation over local cache', async () => {
    mockInbox();
    const user = userEvent.setup();
    const first = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /^チャット$/}));
    await user.click(await screen.findByText('秘密のプレビュー', {}, {timeout: 5000}));
    await screen.findByText('リモートの返事', {}, {timeout: 5000});
    first.unmount();

    const localGroup = {
      ...remoteGroup,
      groupKey: 'local::bot-atlas',
      hostId: 'local',
      hostName: 'local',
      homeChat: {
        ...remoteGroup.homeChat,
        sessionId: 'sess-local-cache',
        title: 'Local title',
        preview: 'ローカルの会話',
      },
    };
    window.localStorage.setItem(
      'orca-bot-chat:chats-cache:v1',
      JSON.stringify({token: 'tok-local-cache', localGroups: [localGroup]}),
    );

    let releaseChats: (() => void) | null = null;
    let holdChats = true;
    vi.restoreAllMocks();
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/chats/sess-office-secret')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-office-secret',
          fence: 'f1',
          working: false,
          firstUnreadEntryId: null,
          entries: [
            {
              id: 'sess-office-secret-a1',
              kind: 'message',
              role: 'assistant',
              text: 'リモートの返事',
              visuals: [],
            },
          ],
        });
      }
      if (url.includes('/seen') && init?.method === 'POST') return jsonRes({ok: true});
      if (url.includes('/api/chats')) {
        if (holdChats) {
          holdChats = false;
          await new Promise<void>((resolve) => {
            releaseChats = resolve;
          });
        }
        return jsonRes({ok: true, offlineHosts: [], groups: [remoteGroup]});
      }
      return jsonRes({ok: true});
    });

    render(<App />);
    await waitFor(() => expect(releaseChats).not.toBeNull());
    expect(screen.queryByText('ローカルの会話')).toBeNull();
    act(() => {
      releaseChats?.();
    });
    expect(await screen.findByText('リモートの返事', {}, {timeout: 5000})).toBeTruthy();
  });

  it('shows the chat load error instead of a stuck restore skeleton', async () => {
    mockInbox();
    const user = userEvent.setup();
    const first = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /^チャット$/}));
    await user.click(await screen.findByText('秘密のプレビュー', {}, {timeout: 5000}));
    await screen.findByText('リモートの返事', {}, {timeout: 5000});
    first.unmount();
    window.localStorage.removeItem('orca-bot-chat:chats-cache:v1');

    vi.restoreAllMocks();
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/chats')) {
        return new Response(JSON.stringify({ok: false, error: 'チャットエラー'}), {
          status: 502,
          headers: {'content-type': 'application/json'},
        });
      }
      return jsonRes({ok: true});
    });

    render(<App />);
    expect(await screen.findByText('チャット一覧を読み込めませんでした')).toBeTruthy();
    expect(screen.getByRole('button', {name: 'もう一度読み込む'})).toBeTruthy();
  });

  it('lets ?uid= win even when the stored view state is older than two hours', async () => {
    let now = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    mockInbox();
    const user = userEvent.setup();
    const first = render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByText('この内容で進めてよいですか？'));
    await screen.findByRole('button', {name: /^進める/}, {timeout: 5000});
    first.unmount();

    now += 121 * 60 * 1000;
    window.history.replaceState({}, '', '/?lang=ja&uid=live-569');
    render(<App />);
    expect(await screen.findByRole('button', {name: /^ログイン完了/})).toBeTruthy();
  });
});

describe('#1 schedule tab and view restore', () => {
  type SchedulePayload = {
    ok: true;
    mode: 'demo';
    demo: true;
    updatedAt: number;
    running: Array<{
      id: string;
      title: string;
      repo: string;
      bot: string | null;
      hostId: string;
      hostName: string;
      startedAt: number;
    }>;
    once: Array<{
      id: string;
      title: string;
      prompt: string;
      repo: string;
      bot: string | null;
      hostId: string;
      hostName: string;
      dueAt: number;
      nextRunAt: null;
      enabled: boolean;
      timezone: null;
    }>;
    recurring: never[];
    offlineHosts: string[];
    bots?: Record<
      string,
      {
        id: string;
        orcaBotId: string;
        hostId: string;
        hostName: string;
        name: string;
        role: string;
        monogram: string;
        toneClass: string;
        avatarUrl?: string;
      }
    >;
  };

  const schedulePayload = (now: number): SchedulePayload => ({
    ok: true,
    mode: 'demo',
    demo: true,
    updatedAt: now,
    running: [
      {
        id: 'run-1',
        title: '実行中の確認',
        repo: 'sample-repo',
        bot: 'Atlas',
        hostId: 'local',
        hostName: 'local',
        startedAt: now - 60_000,
      },
    ],
    once: [
      {
        id: 'auto-1',
        title: '予定の確認',
        prompt: '予約の本文です',
        repo: 'sample-repo',
        bot: 'Atlas',
        hostId: 'work-laptop',
        hostName: 'work-laptop',
        dueAt: now + 3_600_000,
        nextRunAt: null,
        enabled: true,
        timezone: null,
      },
    ],
    recurring: [],
    offlineHosts: [],
  });

  const mockScheduleFetch = (payload: SchedulePayload) => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/schedule')) return jsonRes(payload);
      return jsonRes({ok: true});
    });
  };

  it('adds a fourth footer tab, restores an open reservation within two hours with hashed markers only, and resets after two hours on reload', async () => {
    const now = Date.now();
    const payload = schedulePayload(now);
    const marker = scheduleMarker('work-laptop', 'auto-1');
    window.localStorage.setItem(
      'orca-bot-chat:view-state:v1',
      JSON.stringify({
        version: 1,
        activeTab: 'schedule',
        lastVisibleAt: now - 1000,
        schedule: {open: marker},
      }),
    );
    mockScheduleFetch(payload);
    const first = render(<App />);

    expect(await screen.findByText('予約の本文です')).toBeTruthy();
    const footer = screen.getByRole('navigation', {name: 'メイン画面切替'});
    expect(within(footer).getAllByRole('button')).toHaveLength(4);
    expect(within(footer).getByRole('button', {name: /予定/}).getAttribute('aria-current')).toBe(
      'page',
    );
    const raw = window.localStorage.getItem('orca-bot-chat:view-state:v1') ?? '';
    expect(raw).toContain(marker);
    expect(raw).not.toContain('auto-1');
    expect(raw).not.toContain('予定の確認');
    expect(raw).not.toContain('予約の本文です');
    expect(raw).not.toContain('work-laptop');
    first.unmount();

    window.localStorage.setItem(
      'orca-bot-chat:view-state:v1',
      JSON.stringify({
        version: 1,
        activeTab: 'schedule',
        lastVisibleAt: now - 3 * 60 * 60 * 1000,
        schedule: {open: marker},
      }),
    );
    vi.restoreAllMocks();
    mockScheduleFetch(payload);
    render(<App />);

    expect(await screen.findByRole('heading', {name: '対応待ち'})).toBeTruthy();
    expect(screen.queryByText('予約の本文です')).toBeNull();
    expect(
      within(screen.getByRole('navigation', {name: 'メイン画面切替'}))
        .getByRole('button', {name: /対応待ち/})
        .getAttribute('aria-current'),
    ).toBe('page');
  });

  it('keeps the schedule tab without opening a hidden reservation and returns to the first screen after two hours in the background', async () => {
    let now = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    mockScheduleFetch(schedulePayload(now));
    const originalVisibility = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    const setVisibility = (state: string) => {
      Object.defineProperty(document, 'visibilityState', {configurable: true, value: state});
      document.dispatchEvent(new Event('visibilitychange'));
    };
    try {
      const user = userEvent.setup();
      render(<App />);
      expect(await screen.findByText('この内容で進めてよいですか？')).toBeTruthy();
      await user.click(
        within(screen.getByRole('navigation', {name: 'メイン画面切替'})).getByRole('button', {
          name: /予定/,
        }),
      );
      expect(await screen.findByText('予定の確認')).toBeTruthy();
      await user.click(screen.getByRole('button', {name: /予定の確認/}));
      expect(await screen.findByText('予約の本文です')).toBeTruthy();

      setVisibility('hidden');
      const stored = JSON.parse(
        window.localStorage.getItem('orca-bot-chat:view-state:v1') ?? '{}',
      ) as {lastVisibleAt?: number};
      expect(stored.lastVisibleAt).toBe(now);

      now += 121 * 60 * 1000;
      setVisibility('visible');
      expect(await screen.findByRole('heading', {name: '対応待ち'})).toBeTruthy();
      expect(screen.queryByText('予約の本文です')).toBeNull();
      expect(
        within(screen.getByRole('navigation', {name: 'メイン画面切替'}))
          .getByRole('button', {name: /対応待ち/})
          .getAttribute('aria-current'),
      ).toBe('page');
    } finally {
      if (originalVisibility) {
        Object.defineProperty(document, 'visibilityState', originalVisibility);
      } else {
        delete (document as unknown as Record<string, unknown>).visibilityState;
      }
    }
  });

  it('switches to the Schedule tab with keyboard shortcut 4', async () => {
    const now = Date.now();
    mockScheduleFetch(schedulePayload(now));
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.keyboard('4');
    expect(await screen.findByText('予定の確認')).toBeTruthy();
    expect(
      screen.getByRole('navigation', {name: 'メイン画面切替'}).querySelector('[aria-current="page"]')
        ?.textContent,
    ).toContain('予定');
  });

  it('shows a registered avatar on the schedule tab even when Needs You did not load', async () => {
    const now = Date.now();
    const payload: SchedulePayload = {
      ...schedulePayload(now),
      bots: {
        Atlas: {
          id: 'Atlas',
          orcaBotId: 'bot-atlas',
          hostId: 'work-laptop',
          hostName: 'work-laptop',
          name: 'Atlas',
          role: 'Bot',
          monogram: 'At',
          toneClass: 'bot-tone-slate',
          avatarUrl: './api/bots/Atlas/avatar?rev=4',
        },
      },
    };
    window.localStorage.setItem(
      'orca-bot-chat:view-state:v1',
      JSON.stringify({version: 1, activeTab: 'schedule', lastVisibleAt: now - 1000}),
    );
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) {
        return new Response(JSON.stringify({ok: false, error: 'Needs You unavailable'}), {
          status: 502,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/schedule')) return jsonRes(payload);
      return jsonRes({ok: true});
    });
    render(<App />);

    expect(await screen.findByText('予定の確認')).toBeTruthy();
    await waitFor(() => {
      const atlasTab = screen.getByRole('tab', {name: /Atlas/});
      expect(atlasTab.querySelector('img.bot-avatar-img')?.getAttribute('src')).toBe(
        './api/bots/Atlas/avatar?rev=4',
      );
      const row = screen.getByText('予定の確認').closest('.talk-row');
      expect(row?.querySelector('img.bot-avatar-img')?.getAttribute('src')).toBe(
        './api/bots/Atlas/avatar?rev=4',
      );
    });
  });
});

describe('#111 schedule conversation open and return', () => {
  it('opens the schedule task conversation directly, and both back and swipe return to the same detail', async () => {
    const now = Date.now();
    const schedulePayload = {
      ok: true,
      mode: 'live' as const,
      updatedAt: now,
      running: [
        {
          id: 'worktree:wt-1',
          title: 'Plan the route',
          repo: 'coast-guide',
          bot: 'Atlas',
          hostId: 'local',
          hostName: 'local',
          startedAt: now - 60_000,
        },
      ],
      once: [],
      recurring: [],
      finished: [],
      bots: {},
      offlineHosts: [],
    };
    const detail = {
      id: 'worktree:wt-1',
      kind: 'worktree',
      state: 'running',
      outcome: null,
      title: 'Plan the route',
      repo: 'coast-guide',
      bot: 'Atlas',
      hostId: 'local',
      hostName: 'local',
      startedAt: now - 60_000,
      endedAt: null,
      lastReport: 'Checking the route now',
      prompt: 'Plan the route prompt',
      pr: null,
      conversation: {
        hostId: 'local',
        hostName: 'local',
        sessionId: 'sess-run-open',
        bot: 'Atlas',
        orcaBotId: 'bot-atlas',
      },
    };
    const subChat = {
      sessionId: 'sess-run-open',
      title: 'Run chat',
      isHome: false,
      live: 'idle' as const,
      unread: false,
      preview: 'Run chat preview',
      updatedAtMs: now,
      updatedLabel: '1分前',
    };
    const groups = [sampleChatGroup('Atlas', now, [subChat])];
    let finishedCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/schedule/item')) return jsonRes({ok: true, item: detail});
      if (url.includes('/api/schedule/finished')) {
        finishedCalls += 1;
        return jsonRes({ok: true, finished: [], offlineHosts: []});
      }
      if (url.includes('/api/schedule')) return jsonRes(schedulePayload);
      if (url.includes('/api/chats/sess-run-open')) {
        return jsonRes({
          ok: true,
          sessionId: 'sess-run-open',
          fence: 1,
          working: false,
          firstUnreadEntryId: null,
          entries: [
            {id: 'run-open-1', kind: 'message', role: 'user', text: '頼んだことです', visuals: []},
            {id: 'run-open-2', kind: 'message', role: 'assistant', text: '会話の返事です', visuals: []},
          ],
        });
      }
      if (url.includes('/api/chats')) return jsonRes({ok: true, offlineHosts: [], groups});
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    const footer = screen.getByRole('navigation', {name: 'メイン画面切替'});
    await user.click(within(footer).getByRole('button', {name: /予定/}));
    await user.click(await screen.findByRole('button', {name: /Plan the route/}));
    const detailRegion = await screen.findByRole('region', {name: '作業の詳細'});
    expect(await within(detailRegion).findByText('Checking the route now')).toBeTruthy();

    await user.click(within(detailRegion).getByRole('button', {name: '会話を開く'}));
    expect(await screen.findByText('会話の返事です')).toBeTruthy();
    expect(screen.queryByRole('heading', {name: 'チャット'})).toBeNull();
    expect((await screen.findAllByText('Run chat')).length).toBeGreaterThan(0);
    expect(within(footer).getByRole('button', {name: /チャット/}).getAttribute('aria-current')).toBe(
      'page',
    );

    await user.click(screen.getByRole('button', {name: '一覧へ戻る'}));
    expect(await screen.findByText('Checking the route now')).toBeTruthy();
    expect(within(footer).getByRole('button', {name: /予定/}).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByRole('region', {name: '作業の詳細'})).toBeTruthy();

    await user.click(screen.getByRole('button', {name: '会話を開く'}));
    expect(await screen.findByText('会話の返事です')).toBeTruthy();
    const swipeSurface = screen.getByTestId('chat-room-swipe-surface');
    fireEvent.pointerDown(swipeSurface, {pointerId: 7, clientX: 10, clientY: 220});
    fireEvent.pointerMove(swipeSurface, {pointerId: 7, clientX: 180, clientY: 222});
    fireEvent.pointerUp(swipeSurface, {pointerId: 7, clientX: 180, clientY: 222});
    expect(await screen.findByText('Checking the route now')).toBeTruthy();
    expect(within(footer).getByRole('button', {name: /予定/}).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByRole('region', {name: '作業の詳細'})).toBeTruthy();
    expect(finishedCalls).toBe(0);
  });

  it('opens a task conversation that is not in the recent chat list', async () => {
    const now = Date.now();
    const schedulePayload = {
      ok: true,
      mode: 'demo',
      demo: true,
      updatedAt: now,
      running: [
        {
          id: 'worktree:wt-old',
          title: 'Plan the route',
          repo: 'coast-guide',
          bot: 'Atlas',
          hostId: 'local',
          hostName: 'local',
          startedAt: now - 60_000,
        },
      ],
      once: [],
      recurring: [],
      finished: [],
      bots: {},
      offlineHosts: [],
    };
    const detail = {
      id: 'worktree:wt-old',
      kind: 'worktree',
      state: 'running',
      outcome: null,
      title: 'Plan the route',
      repo: 'coast-guide',
      bot: 'Atlas',
      hostId: 'local',
      hostName: 'local',
      startedAt: now - 60_000,
      endedAt: null,
      lastReport: 'Checking the route now',
      prompt: 'Plan the route prompt',
      pr: null,
      conversation: {
        hostId: 'local',
        hostName: 'local',
        sessionId: 'sess-old-run',
        bot: 'Atlas',
        orcaBotId: 'bot-atlas',
      },
    };
    const threadRequests: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/schedule/item')) return jsonRes({ok: true, item: detail});
      if (url.includes('/api/schedule')) return jsonRes(schedulePayload);
      if (url.includes('/api/chats/sess-old-run')) {
        threadRequests.push(url);
        return jsonRes({
          ok: true,
          sessionId: 'sess-old-run',
          fence: 1,
          working: false,
          firstUnreadEntryId: null,
          entries: [
            {
              id: 'old-run-1',
              kind: 'message',
              role: 'assistant',
              text: '古い会話の返事です',
              visuals: [],
            },
          ],
        });
      }
      if (url.includes('/api/chats')) {
        return jsonRes({
          ok: true,
          offlineHosts: [],
          groups: [sampleChatGroup('Nova', now, [])],
        });
      }
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    const footer = screen.getByRole('navigation', {name: 'メイン画面切替'});
    await user.click(within(footer).getByRole('button', {name: /予定/}));
    await user.click(await screen.findByRole('button', {name: /Plan the route/}));
    const detailRegion = await screen.findByRole('region', {name: '作業の詳細'});
    await within(detailRegion).findByText('Checking the route now');

    await user.click(within(detailRegion).getByRole('button', {name: '会話を開く'}));
    expect(await screen.findByText('古い会話の返事です')).toBeTruthy();
    expect(threadRequests).toHaveLength(1);
    expect(within(footer).getByRole('button', {name: /チャット/}).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('returns to the list when browser back closes a restored schedule detail', async () => {
    const now = Date.now();
    const marker = scheduleMarker('local', 'worktree:wt-restored');
    window.localStorage.setItem(
      'orca-bot-chat:view-state:v1',
      JSON.stringify({
        version: 1,
        activeTab: 'schedule',
        lastVisibleAt: now - 1000,
        schedule: {open: marker},
      }),
    );
    const schedulePayload = {
      ok: true,
      mode: 'demo',
      demo: true,
      updatedAt: now,
      running: [
        {
          id: 'worktree:wt-restored',
          title: 'Plan the route',
          repo: 'coast-guide',
          bot: 'Atlas',
          hostId: 'local',
          hostName: 'local',
          startedAt: now - 60_000,
        },
      ],
      once: [],
      recurring: [],
      finished: [],
      bots: {},
      offlineHosts: [],
    };
    const detail = {
      id: 'worktree:wt-restored',
      kind: 'worktree',
      state: 'running',
      outcome: null,
      title: 'Plan the route',
      repo: 'coast-guide',
      bot: 'Atlas',
      hostId: 'local',
      hostName: 'local',
      startedAt: now - 60_000,
      endedAt: null,
      lastReport: 'Checking the restored task',
      prompt: 'Restore prompt',
      pr: null,
      conversation: null,
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/schedule/item')) return jsonRes({ok: true, item: detail});
      if (url.includes('/api/schedule')) return jsonRes(schedulePayload);
      return jsonRes({ok: true});
    });
    render(<App />);
    const detailRegion = await screen.findByRole('region', {name: '作業の詳細'});
    expect(await within(detailRegion).findByText('Checking the restored task')).toBeTruthy();
    expect(overlayLayerCount(window.history.state)).toBeGreaterThan(0);

    act(() => {
      window.history.back();
    });
    await waitFor(() =>
      expect(screen.queryByRole('region', {name: '作業の詳細'})).toBeNull(),
    );
    expect(await screen.findByRole('button', {name: /Plan the route/})).toBeTruthy();
  });
});

describe('#112 chat opens without a blank frame', () => {
  const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  type PreviewSubChat = SampleSubChat;
  function groupFor(
    sessionId: string,
    preview: string,
    options: {
      botId?: 'Atlas' | 'Nova' | 'Scout';
      unread?: boolean;
      subChats?: PreviewSubChat[];
    } = {},
  ) {
    const botId = options.botId ?? 'Atlas';
    const bot = SAMPLE_BOTS[botId];
    const subChats = options.subChats ?? [];
    return {
      groupKey: `local::${botId.toLowerCase()}::${sessionId}`,
      botId,
      orcaBotId: bot.orcaBotId,
      hostId: 'local',
      hostName: 'local',
      bot,
      homeChat: {
        sessionId,
        title: 'Home',
        isHome: true,
        live: 'idle' as const,
        unread: Boolean(options.unread),
        preview,
        updatedAtMs: 1000,
        updatedLabel: '1分前',
      },
      subChats,
      unreadCount: (options.unread ? 1 : 0) + subChats.filter((c) => c.unread).length,
      latestAtMs: 1000,
    };
  }
  const msg = (id: string, role: 'user' | 'assistant', text: string) => ({
    id,
    kind: 'message',
    role,
    text,
    visuals: [],
  });
  function chatGroupsPayload(groups: ReturnType<typeof groupFor>[]) {
    return jsonRes({ok: true, offlineHosts: [], groups});
  }
  async function goToChats() {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /^チャット$/}));
    await screen.findByRole('heading', {name: 'チャット'});
    return user;
  }

  it('shows an opened conversation immediately on reopen and keeps its text out of browser storage', async () => {
    const threadEntries = [
      msg('open-1', 'user', '最初の質問です'),
      msg('open-2', 'assistant', '端末に残さない本文 #112'),
    ];
    let threadGets = 0;
    let holdNext = false;
    let release: (() => void) | null = null;
    const indexedDbOpen =
      typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function'
        ? vi.spyOn(indexedDB, 'open')
        : null;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/chats/sess-open')) {
        threadGets += 1;
        if (holdNext) {
          holdNext = false;
          await new Promise<void>((resolve) => {
            release = resolve;
          });
        }
        return jsonRes({
          ok: true,
          sessionId: 'sess-open',
          fence: 1,
          working: false,
          firstUnreadEntryId: null,
          entries: threadEntries,
        });
      }
      if (url.includes('/api/chats')) {
        return chatGroupsPayload([groupFor('sess-open', '一覧の最後の文')]);
      }
      return jsonRes({ok: true});
    });
    const user = await goToChats();
    await user.click(await screen.findByText('一覧の最後の文'));
    await screen.findByText('端末に残さない本文 #112');
    const stored = JSON.stringify(window.localStorage);
    expect(stored).not.toContain('端末に残さない本文 #112');
    expect(stored).not.toContain('最初の質問です');
    if (indexedDbOpen) expect(indexedDbOpen).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', {name: '一覧へ戻る'}));
    await screen.findByText('一覧の最後の文');
    holdNext = true;
    const getsBefore = threadGets;
    await user.click(screen.getByText('一覧の最後の文'));
    expect(threadGets).toBe(getsBefore + 1);
    expect(screen.getByText('端末に残さない本文 #112')).toBeTruthy();
    expect(document.querySelector('.skeleton-list')).toBeNull();
    await pause(40);
    expect(screen.getByText('端末に残さない本文 #112')).toBeTruthy();
    await act(async () => {
      release?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText('端末に残さない本文 #112')).toBeTruthy());
  });

  it('shows the list preview on a first open before the thread response arrives', async () => {
    let release: (() => void) | null = null;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/chats/sess-first')) {
        return new Promise<Response>((resolve) => {
          release = () =>
            resolve(
              jsonRes({
                ok: true,
                sessionId: 'sess-first',
                fence: 1,
                working: false,
                firstUnreadEntryId: null,
                entries: [
                  msg('first-1', 'user', '最初の質問'),
                  msg('first-2', 'assistant', '本物の最後の返事'),
                ],
              }),
            );
        });
      }
      if (url.includes('/api/chats')) {
        return chatGroupsPayload([groupFor('sess-first', '一覧に見えていた最後の文')]);
      }
      return jsonRes({ok: true});
    });
    const user = await goToChats();
    await user.click(await screen.findByText('一覧に見えていた最後の文'));
    const room = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('.chat-room-pane');
      expect(el).toBeTruthy();
      return el!;
    });
    expect(within(room).getByText('一覧に見えていた最後の文')).toBeTruthy();
    expect(room.querySelector('.skeleton-list')).toBeNull();
    await act(async () => {
      release?.();
      await Promise.resolve();
    });
    expect(await screen.findByText('本物の最後の返事')).toBeTruthy();
    expect(within(room).queryByText('一覧に見えていた最後の文')).toBeNull();
  });

  it('shows the skeleton only after 300 ms with no text and keeps the empty-thread hint', async () => {
    let release: (() => void) | null = null;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/api/chats/sess-empty')) {
        return new Promise<Response>((resolve) => {
          release = () =>
            resolve(
              jsonRes({
                ok: true,
                sessionId: 'sess-empty',
                fence: 1,
                working: false,
                firstUnreadEntryId: null,
                entries: [],
              }),
            );
        });
      }
      if (url.includes('/api/chats')) {
        return chatGroupsPayload([groupFor('sess-empty', '')]);
      }
      return jsonRes({ok: true});
    });
    const user = await goToChats();
    const row = await waitFor(() => {
      const el = document.querySelector<HTMLElement>(
        '.list-column[aria-label="チャット"] [data-session-id="sess-empty"]',
      );
      expect(el).toBeTruthy();
      return el!;
    });
    await user.click(row);
    await screen.findByRole('log', {name: '会話の履歴'});
    expect(document.querySelector('.skeleton-list')).toBeNull();
    await pause(360);
    expect(document.querySelector('.skeleton-list')).toBeTruthy();
    await act(async () => {
      release?.();
      await Promise.resolve();
    });
    expect(await screen.findByText(/まだメッセージがありません/)).toBeTruthy();
    expect(document.querySelector('.skeleton-list')).toBeNull();
  });

  it('prefetches unread and top conversations with at most two requests and never marks them seen', async () => {
    const groups = [
      groupFor('sess-prefetch-a', '未読A', {
        unread: true,
        subChats: [
          {
            sessionId: 'sess-prefetch-b',
            title: 'サブB',
            isHome: false,
            live: 'idle',
            unread: false,
            preview: 'サブBのプレビュー',
            updatedAtMs: 900,
            updatedLabel: '1分前',
          },
        ],
      }),
      groupFor('sess-prefetch-n', 'ノヴァ', {botId: 'Nova'}),
      groupFor('sess-prefetch-s', 'スカウト', {botId: 'Scout'}),
    ];
    const threadUrls: string[] = [];
    const seenUrls: string[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/seen') && init?.method === 'POST') {
        seenUrls.push(url);
        return jsonRes({ok: true});
      }
      const threadMatch = url.match(/\/api\/chats\/(sess-prefetch-[a-z])/);
      if (threadMatch) {
        threadUrls.push(url);
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await pause(40);
        inFlight -= 1;
        return jsonRes({
          ok: true,
          sessionId: threadMatch[1],
          fence: 1,
          working: false,
          firstUnreadEntryId: null,
          entries: [],
        });
      }
      if (url.includes('/api/chats')) return chatGroupsPayload(groups);
      return jsonRes({ok: true});
    });
    await goToChats();
    await waitFor(() => expect(threadUrls.length).toBeGreaterThanOrEqual(3));
    await waitFor(() => expect(inFlight).toBe(0));
    expect(maxInFlight).toBeLessThanOrEqual(2);
    expect(threadUrls.every((url) => url.includes('prefetch=1'))).toBe(true);
    expect(threadUrls.some((url) => url.includes('sess-prefetch-a'))).toBe(true);
    expect(threadUrls.some((url) => url.includes('sess-prefetch-b'))).toBe(true);
    expect(threadUrls.some((url) => url.includes('sess-prefetch-n'))).toBe(true);
    expect(threadUrls.some((url) => url.includes('sess-prefetch-s'))).toBe(false);
    expect(seenUrls).toEqual([]);
    const cache = JSON.parse(
      window.localStorage.getItem('orca-bot-chat:chats-cache:v1') ?? '{}',
    ) as {localGroups?: Array<{homeChat?: {unread?: boolean}}>};
    expect(cache.localGroups?.[0]?.homeChat?.unread).toBe(true);
  });

  it('pauses prefetch while hidden and starts it when visible again', async () => {
    const original = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    let state: DocumentVisibilityState = 'hidden';
    Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => state});
    try {
      const threadUrls: string[] = [];
      vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
        if (url.includes('/api/chats/sess-hidden')) {
          threadUrls.push(url);
          return jsonRes({
            ok: true,
            sessionId: 'sess-hidden',
            fence: 1,
            working: false,
            firstUnreadEntryId: null,
            entries: [],
          });
        }
        if (url.includes('/api/chats')) {
          return chatGroupsPayload([groupFor('sess-hidden', '隠れた会話')]);
        }
        return jsonRes({ok: true});
      });
      await goToChats();
      await screen.findByText('隠れた会話');
      await pause(160);
      expect(threadUrls).toHaveLength(0);
      state = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
      await waitFor(() => expect(threadUrls.length).toBeGreaterThan(0));
      expect(threadUrls[0]).toContain('prefetch=1');
    } finally {
      if (original) Object.defineProperty(document, 'visibilityState', original);
      else delete (document as unknown as Record<string, unknown>).visibilityState;
    }
  });

  it('starts a prefetch on pointerdown without marking the conversation seen', async () => {
    const groups = [
      groupFor('sess-prefetch-a', '未読A', {
        unread: true,
        subChats: [
          {
            sessionId: 'sess-prefetch-b',
            title: 'サブB',
            isHome: false,
            live: 'idle',
            unread: false,
            preview: 'サブBのプレビュー',
            updatedAtMs: 900,
            updatedLabel: '1分前',
          },
        ],
      }),
      groupFor('sess-prefetch-n', 'ノヴァ', {botId: 'Nova'}),
      groupFor('sess-prefetch-s', 'スカウト', {botId: 'Scout'}),
    ];
    const threadUrls: string[] = [];
    const seenUrls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/seen') && init?.method === 'POST') {
        seenUrls.push(url);
        return jsonRes({ok: true});
      }
      const threadMatch = url.match(/\/api\/chats\/(sess-prefetch-[a-z])/);
      if (threadMatch) {
        threadUrls.push(url);
        return jsonRes({
          ok: true,
          sessionId: threadMatch[1],
          fence: 1,
          working: false,
          firstUnreadEntryId: null,
          entries: [],
        });
      }
      if (url.includes('/api/chats')) return chatGroupsPayload(groups);
      return jsonRes({ok: true});
    });
    await goToChats();
    await screen.findByText('スカウト');
    await waitFor(() => expect(threadUrls).toHaveLength(3));
    threadUrls.length = 0;
    const scoutRow = document.querySelector<HTMLElement>(
      '.list-column[aria-label="チャット"] [data-session-id="sess-prefetch-s"]',
    )!;
    fireEvent.pointerDown(scoutRow, {pointerId: 7, clientX: 20, clientY: 20});
    await waitFor(() => {
      expect(threadUrls.some((url) => url.includes('sess-prefetch-s'))).toBe(true);
    });
    expect(threadUrls.find((url) => url.includes('sess-prefetch-s'))).toContain('prefetch=1');
    expect(seenUrls).toEqual([]);
  });

  it('prepends older entries on the second call without moving the read position', async () => {
    const geo = installChatGeometry();
    try {
      const tailEntries = Array.from({length: 6}, (_, idx) => {
        const n = idx + 1;
        return msg(`tail-${n}`, idx % 2 === 0 ? 'user' : 'assistant', `現在の返事 ${n} 本文`);
      });
      const olderEntries = Array.from({length: 4}, (_, idx) => {
        const n = idx + 1;
        return msg(`older-${n}`, idx % 2 === 0 ? 'user' : 'assistant', `過去の返事 ${n} 本文`);
      });
      let olderRequested = false;
      let releaseOlder: (() => void) | null = null;
      vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
        if (url.includes('/api/chats/sess-older')) {
          if (url.includes('older=')) {
            olderRequested = true;
            return new Promise<Response>((resolve) => {
              releaseOlder = () =>
                resolve(
                  jsonRes({
                    ok: true,
                    sessionId: 'sess-older',
                    entries: olderEntries,
                    submissions: [],
                    hasOlder: false,
                    olderCursor: null,
                  }),
                );
            });
          }
          return Promise.resolve(
            jsonRes({
              ok: true,
              sessionId: 'sess-older',
              fence: 1,
              working: false,
              firstUnreadEntryId: null,
              entries: tailEntries,
              submissions: [],
              hasOlder: true,
              olderCursor: 'older-page-1',
            }),
          );
        }
        if (url.includes('/api/chats')) {
          return chatGroupsPayload([groupFor('sess-older', '古い会話')]);
        }
        return jsonRes({ok: true});
      });
      const user = await goToChats();
      await user.click(await screen.findByText('古い会話'));
      await screen.findByText(/現在の返事 6 本文/);
      await waitFor(() => expect(olderRequested).toBe(true));
      const stream = document.querySelector<HTMLElement>('.chat-stream')!;
      stream.scrollTop = 200;
      fireEvent.scroll(stream);
      const visibleRow = () =>
        Array.from(stream.querySelectorAll<HTMLElement>('.chat-msg-row'))
          .map((el) => ({text: (el.textContent ?? '').trim(), top: el.getBoundingClientRect().top}))
          .find((row) => row.top >= -1 && row.top < 500);
      const before = visibleRow()!;
      expect(before.text).toContain('現在の返事 3 本文');
      await act(async () => {
        releaseOlder?.();
        await Promise.resolve();
      });
      expect(await screen.findByText(/過去の返事 4 本文/)).toBeTruthy();
      await waitFor(() => expect(stream.scrollTop).toBe(600));
      const after = visibleRow()!;
      expect(after.text).toBe(before.text);
      expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(8);
      const firstRow = stream.querySelector<HTMLElement>('.chat-msg-row');
      expect(firstRow?.textContent).toContain('過去の返事 1 本文');
    } finally {
      geo.restore();
    }
  });

  it('restores a saved position that is in the older part after the second call', async () => {
    const geo = installChatGeometry();
    try {
      const tailEntries = Array.from({length: 6}, (_, idx) =>
        msg(`tail-${idx + 1}`, idx % 2 === 0 ? 'user' : 'assistant', `現在の返事 ${idx + 1} 本文`),
      );
      const olderEntries = Array.from({length: 4}, (_, idx) =>
        msg(`older-${idx + 1}`, idx % 2 === 0 ? 'user' : 'assistant', `過去の返事 ${idx + 1} 本文`),
      );
      vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
        if (url.includes('/api/chats/sess-long-restore')) {
          if (url.includes('older=')) {
            return jsonRes({
              ok: true,
              sessionId: 'sess-long-restore',
              entries: olderEntries,
              submissions: [],
              hasOlder: false,
              olderCursor: null,
            });
          }
          return jsonRes({
            ok: true,
            sessionId: 'sess-long-restore',
            fence: 1,
            working: false,
            firstUnreadEntryId: null,
            entries: tailEntries,
            submissions: [],
            hasOlder: true,
            olderCursor: 'older-page-1',
          });
        }
        if (url.includes('/api/chats')) {
          return chatGroupsPayload([groupFor('sess-long-restore', '長い会話')]);
        }
        return jsonRes({ok: true});
      });
      const openMarker = conversationMarker('local', 'sess-long-restore');
      const anchorMarker = entryMarker('local', 'sess-long-restore', 'older-2');
      window.localStorage.setItem(
        'orca-bot-chat:view-state:v1',
        JSON.stringify({
          version: 1,
          activeTab: 'chats',
          chats: {open: openMarker, positions: {[openMarker]: {entry: anchorMarker, px: 80}}},
        }),
      );
      render(<App />);
      expect(await screen.findByText(/過去の返事 4 本文/)).toBeTruthy();
      const stream = document.querySelector<HTMLElement>('.chat-stream')!;
      await waitFor(() => expect(stream.scrollTop).toBe(30));
      const visible = Array.from(stream.querySelectorAll<HTMLElement>('.chat-msg-row'))
        .map((el) => ({text: (el.textContent ?? '').trim(), top: el.getBoundingClientRect().top}))
        .find((row) => row.top >= -1 && row.top < 500);
      expect(visible?.text).toContain('過去の返事 2 本文');
      expect(Math.abs((visible?.top ?? 0) - 80)).toBeLessThanOrEqual(2);
    } finally {
      geo.restore();
    }
  });
});

describe('#113 chat send state and pending rows', () => {
  const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  type MockThreadState = {
    sessionId: string;
    entries: Array<Record<string, unknown>>;
    submissions?: Array<Record<string, unknown>>;
    working?: boolean;
    queuedMessageSendSupported?: boolean;
    preview?: string;
    botId?: 'Atlas' | 'Nova' | 'Scout';
  };
  const msg = (id: string, role: 'user' | 'assistant', text: string, extra: Record<string, unknown> = {}) => ({
    id,
    kind: 'message',
    role,
    text,
    visuals: [],
    ...extra,
  });
  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => {
      resolve = res;
    });
    return {promise, resolve};
  }
  function installSendMock(
    threads: MockThreadState[],
    options: {
      onSend: (sessionId: string, body: Record<string, unknown>) => Response | Promise<Response>;
      onQueuedSend?: (sessionId: string, body: Record<string, unknown>) => Response | Promise<Response>;
      onAttachmentFetch?: (url: string, init?: RequestInit) => Response | Promise<Response>;
    },
  ) {
    const byId = new Map(threads.map((thread) => [thread.sessionId, thread]));
    const threadGets: Record<string, number> = {};
    const sendCalls: Array<{sessionId: string; body: Record<string, unknown>}> = [];
    const queuedSendCalls: Array<{sessionId: string; body: Record<string, unknown>}> = [];
    const events: string[] = [];
    const bots: Array<'Atlas' | 'Nova' | 'Scout'> = ['Atlas', 'Nova', 'Scout'];
    const groups = threads.map((thread, index) => {
      const botId = thread.botId ?? bots[index % bots.length]!;
      const bot = SAMPLE_BOTS[botId];
      return {
        groupKey: `local::${botId.toLowerCase()}::${thread.sessionId}`,
        botId,
        orcaBotId: bot.orcaBotId,
        hostId: 'local',
        hostName: 'local',
        bot,
        homeChat: {
          sessionId: thread.sessionId,
          title: 'Home',
          isHome: true,
          live: 'idle' as const,
          unread: false,
          preview: thread.preview ?? `会話-${thread.sessionId}`,
          updatedAtMs: 1000,
          updatedLabel: 'たった今',
        },
        subChats: [],
        unreadCount: 0,
        latestAtMs: 1000,
      };
    });
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const pathOnly = url.split('?')[0]!;
      if (url.includes('/api/inbox')) return jsonRes(SAMPLE_LIVE_PAYLOAD);
      if (url.includes('/seen') && init?.method === 'POST') return jsonRes({ok: true});
      const sendMatch = pathOnly.match(/\/api\/chats\/([^/]+)\/send$/);
      if (sendMatch && init?.method === 'POST') {
        const sessionId = decodeURIComponent(sendMatch[1]!);
        const body = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        events.push(`send:${sessionId}`);
        sendCalls.push({sessionId, body});
        return options.onSend(sessionId, body);
      }
      const attachmentMatch = pathOnly.match(/\/api\/chats\/([^/]+)\/attachment$/);
      if (attachmentMatch && (!init?.method || init.method === 'GET')) {
        return (
          options.onAttachmentFetch?.(url, init) ??
          jsonRes({ok: false, error: 'missing attachment'})
        );
      }
      const queuedMatch = pathOnly.match(/\/api\/chats\/([^/]+)\/queued-message-send$/);
      if (queuedMatch && init?.method === 'POST') {
        const sessionId = decodeURIComponent(queuedMatch[1]!);
        const body = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        queuedSendCalls.push({sessionId, body});
        return options.onQueuedSend?.(sessionId, body) ?? jsonRes({ok: true});
      }
      const threadMatch = pathOnly.match(/\/api\/chats\/([^/]+)$/);
      if (threadMatch && (!init?.method || init.method === 'GET')) {
        const sessionId = decodeURIComponent(threadMatch[1]!);
        const thread = byId.get(sessionId);
        if (!thread) return new Response(JSON.stringify({ok: false, error: 'missing'}), {status: 404});
        threadGets[sessionId] = (threadGets[sessionId] ?? 0) + 1;
        events.push(`get:${sessionId}`);
        return jsonRes({
          ok: true,
          sessionId,
          fence: 1,
          working: Boolean(thread.working),
          queuedMessageSendSupported: Boolean(thread.queuedMessageSendSupported),
          firstUnreadEntryId: null,
          entries: thread.entries,
          submissions: thread.submissions ?? [],
          hasOlder: false,
          olderCursor: null,
        });
      }
      if (pathOnly.endsWith('/api/chats')) {
        return jsonRes({ok: true, offlineHosts: [], groups});
      }
      return jsonRes({ok: true});
    });
    return {threadGets, sendCalls, queuedSendCalls, events, byId};
  }
  const composer = () => screen.getByLabelText('ボットへメッセージを送る');
  const sendButton = () =>
    screen.getByRole('button', {name: 'メッセージを送信'}) as HTMLButtonElement;
  async function openConversation(user: ReturnType<typeof userEvent.setup>, preview: string) {
    render(<App />);
    await screen.findByText('この内容で進めてよいですか？');
    await user.click(screen.getByRole('button', {name: /^チャット$/}));
    await user.click(await screen.findByText(preview));
    await screen.findByRole('log', {name: '会話の履歴'});
  }
  const countText = (text: string) =>
    Array.from(document.querySelectorAll<HTMLElement>('.chat-stream .chat-user-text')).filter(
      (el) => (el.textContent ?? '').trim() === text,
    ).length;

  it('keeps the sent row when a refresh returns entries without that message', async () => {
    const thread: MockThreadState = {
      sessionId: 'sess-send-1',
      preview: '消えない会話',
      entries: [msg('srv-a0', 'assistant', '既存の返事')],
    };
    const gate = deferred<Response>();
    const mock = installSendMock([thread], {onSend: () => gate.promise});
    const user = userEvent.setup();
    await openConversation(user, '消えない会話');
    await user.type(composer(), '消えないで');
    await user.click(sendButton());
    expect(countText('消えないで')).toBe(1);
    expect(screen.getByText('送信中...')).toBeTruthy();
    const before = mock.threadGets['sess-send-1'] ?? 0;
    await user.click(screen.getByRole('button', {name: '会話を更新'}));
    await waitFor(() => expect(mock.threadGets['sess-send-1']).toBeGreaterThan(before));
    expect(countText('消えないで')).toBe(1);
    expect(screen.getByText('消えないで')).toBeTruthy();
    await act(async () => {
      gate.resolve(jsonRes({ok: true, operationId: 'op-1'}));
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText('送信待ち')).toBeTruthy());
    expect(countText('消えないで')).toBe(1);
  });

  it('uses one row from sending to queued to delivered and keeps the same node', async () => {
    const thread: MockThreadState = {
      sessionId: 'sess-send-2',
      preview: '一行の会話',
      entries: [msg('srv-a0', 'assistant', '最初の返事')],
    };
    const gate = deferred<Response>();
    let sentId = '';
    const mock = installSendMock([thread], {
      onSend: (_id, body) => {
        sentId = String(body.clientOperationId ?? '');
        return gate.promise;
      },
    });
    const user = userEvent.setup();
    await openConversation(user, '一行の会話');
    await user.type(composer(), '一行の文');
    await user.click(sendButton());
    const node = screen.getByText('一行の文');
    expect(screen.getByText('送信中...')).toBeTruthy();
    expect(countText('一行の文')).toBe(1);
    await act(async () => {
      gate.resolve(jsonRes({ok: true, operationId: 'op-2'}));
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText('送信待ち')).toBeTruthy());
    expect(countText('一行の文')).toBe(1);
    thread.entries = [
      ...thread.entries,
      msg(`orca:${sentId}`, 'user', '一行の文'),
    ];
    thread.submissions = [
      {
        clientMessageId: sentId,
        dispatchState: 'accepted',
        providerItemId: 'claude:sess-send-2:u1',
      },
    ];
    await user.click(screen.getByRole('button', {name: '会話を更新'}));
    await waitFor(() => expect(screen.getByText('届いた')).toBeTruthy());
    expect(screen.queryByText('送信待ち')).toBeNull();
    expect(countText('一行の文')).toBe(1);
    expect(screen.getByText('一行の文')).toBe(node);
  });

  it('keeps a failed row with もう一度送る, does not refill the composer, and checks arrival before resending', async () => {
    const thread: MockThreadState = {
      sessionId: 'sess-send-3',
      preview: '失敗の会話',
      entries: [msg('srv-a0', 'assistant', '最初の返事')],
    };
    const firstBody: Array<Record<string, unknown>> = [];
    const secondGate = deferred<Response>();
    const mock = installSendMock([thread], {
      onSend: (_id, body) => {
        firstBody.push(body);
        if (firstBody.length === 1) {
          return new Response('injected failure', {
            status: 503,
            headers: {'content-type': 'text/plain'},
          });
        }
        return secondGate.promise;
      },
    });
    const user = userEvent.setup();
    await openConversation(user, '失敗の会話');
    await user.type(composer(), '進めて');
    await user.click(sendButton());
    expect(await screen.findByText('送れませんでした: 通信エラー')).toBeTruthy();
    expect(screen.getByText('進めて')).toBeTruthy();
    expect(composer().textContent).toBe('');
    const retry = screen.getByRole('button', {name: 'もう一度送る'});
    mock.events.length = 0;
    await user.click(retry);
    await waitFor(() => expect(mock.sendCalls).toHaveLength(2));
    expect(firstBody[1]?.clientOperationId).toBe(firstBody[0]?.clientOperationId);
    expect(String(firstBody[0]?.clientOperationId)).toMatch(/^\d{13}-[0-9a-f]{32}$/);
    const getIndex = mock.events.indexOf('get:sess-send-3');
    const sendIndex = mock.events.indexOf('send:sess-send-3');
    expect(getIndex).toBeGreaterThanOrEqual(0);
    expect(sendIndex).toBeGreaterThan(getIndex);
    expect(countText('進めて')).toBe(1);
    await act(async () => {
      secondGate.resolve(jsonRes({ok: true, operationId: 'op-3'}));
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText('送信待ち')).toBeTruthy());
  });

  it('shows delivered when the send reply is lost but the thread has the message', async () => {
    const thread: MockThreadState = {
      sessionId: 'sess-send-4',
      preview: '途切れの会話',
      entries: [msg('srv-a0', 'assistant', '最初の返事')],
    };
    let sentId = '';
    let failedOnce = false;
    const mock = installSendMock([thread], {
      onSend: (_id, body) => {
        sentId = String(body.clientOperationId ?? '');
        if (!failedOnce) {
          failedOnce = true;
          thread.entries = [...thread.entries, msg(`orca:${sentId}`, 'user', '届いた文')];
          thread.submissions = [
            {
              clientMessageId: sentId,
              dispatchState: 'accepted',
              providerItemId: 'claude:sess-send-4:u1',
            },
          ];
          return new Response('injected failure', {
            status: 503,
            headers: {'content-type': 'text/plain'},
          });
        }
        return jsonRes({ok: true});
      },
    });
    const user = userEvent.setup();
    await openConversation(user, '途切れの会話');
    const getsBefore = mock.threadGets['sess-send-4'] ?? 0;
    await user.type(composer(), '届いた文');
    await user.click(sendButton());
    await waitFor(() => expect(screen.getByText('届いた')).toBeTruthy());
    expect(mock.threadGets['sess-send-4']).toBeGreaterThan(getsBefore);
    expect(screen.queryByText(/送れませんでした/)).toBeNull();
    expect(screen.queryByRole('button', {name: 'もう一度送る'})).toBeNull();
    expect(countText('届いた文')).toBe(1);
  });

  it('shows 届きませんでした with reason instead of 送信待ち and lets the row be deleted', async () => {
    const thread: MockThreadState = {
      sessionId: 'sess-send-5',
      preview: '戻されの会話',
      entries: [msg('srv-a0', 'assistant', '最初の返事')],
      submissions: [],
    };
    let sentId = '';
    const mock = installSendMock([thread], {
      onSend: (_id, body) => {
        sentId = String(body.clientOperationId ?? '');
        return jsonRes({ok: true, operationId: 'op-5'});
      },
    });
    const user = userEvent.setup();
    await openConversation(user, '戻されの会話');
    await user.type(composer(), '戻される文');
    await user.click(sendButton());
    await waitFor(() => expect(screen.getByText('送信待ち')).toBeTruthy());
    thread.entries = [
      ...thread.entries,
      msg('queued-qm-returned', 'user', '戻される文', {
        queued: true,
        queuedMessageId: 'qm-returned',
        queuedState: 'returned',
        returnedReason: 'ボットが応答をやめました',
      }),
    ];
    thread.submissions = [
      {
        clientMessageId: sentId,
        dispatchState: 'accepted',
        queuedMessageId: 'qm-returned',
        providerItemId: null,
      },
    ];
    await user.click(screen.getByRole('button', {name: '会話を更新'}));
    expect(await screen.findByText('届きませんでした')).toBeTruthy();
    expect(screen.getByText('ボットが応答をやめました')).toBeTruthy();
    expect(screen.queryByText('送信待ち')).toBeNull();
    expect(screen.getByRole('button', {name: '送り直す'})).toBeTruthy();
    await user.click(screen.getByRole('button', {name: '消す'}));
    await waitFor(() => expect(countText('戻される文')).toBe(0));
    const before = mock.threadGets['sess-send-5'] ?? 0;
    await user.click(screen.getByRole('button', {name: '会話を更新'}));
    await waitFor(() => expect(mock.threadGets['sess-send-5']).toBeGreaterThan(before));
    expect(countText('戻される文')).toBe(0);
  });

  it('resends a server-returned queued message with its image and file attachments', async () => {
    const returnedId = 'qm-returned-att';
    const thread: MockThreadState = {
      sessionId: 'sess-send-att',
      preview: '添付戻りの会話',
      entries: [
        msg('srv-a0', 'assistant', '最初の返事'),
        msg(`queued-${returnedId}`, 'user', '写真つき戻り', {
          queued: true,
          queuedMessageId: returnedId,
          queuedState: 'returned',
          returnedReason: 'ボットが応答をやめました',
          images: [
            {
              url: './api/chats/sess-send-att/attachment?token=img1',
              alt: 'photo.png',
            },
          ],
          files: [
            {
              name: 'notes.txt',
              url: './api/chats/sess-send-att/attachment?token=file1',
            },
          ],
        }),
      ],
      submissions: [],
    };
    const mock = installSendMock([thread], {
      onSend: () => jsonRes({ok: true, operationId: 'op-att'}),
      onAttachmentFetch: (url) => {
        if (url.includes('token=img1')) {
          return new Response(new Uint8Array([1, 2, 3]), {
            status: 200,
            headers: {'content-type': 'image/png'},
          });
        }
        if (url.includes('token=file1')) {
          return new Response(new TextEncoder().encode('note body'), {
            status: 200,
            headers: {'content-type': 'text/plain'},
          });
        }
        return new Response('missing', {status: 404});
      },
    });
    const user = userEvent.setup();
    await openConversation(user, '添付戻りの会話');
    expect(await screen.findByText('届きませんでした')).toBeTruthy();
    await user.click(screen.getByRole('button', {name: '送り直す'}));
    await waitFor(() => expect(mock.sendCalls).toHaveLength(1));
    expect(mock.sendCalls[0]?.body.attachments).toEqual([
      {name: 'photo.png', mimeType: 'image/png', contentBase64: 'AQID'},
      {name: 'notes.txt', mimeType: 'text/plain', contentBase64: 'bm90ZSBib2R5'},
    ]);
    expect(countText('写真つき戻り')).toBe(1);
  });

  it('keeps the composer usable while sending and sends two messages in order', async () => {
    const thread: MockThreadState = {
      sessionId: 'sess-send-6',
      preview: '順番の会話',
      entries: [msg('srv-a0', 'assistant', '最初の返事')],
    };
    const gates = [deferred<Response>(), deferred<Response>()];
    const sentTexts: string[] = [];
    const mock = installSendMock([thread], {
      onSend: (_id, body) => {
        sentTexts.push(String(body.text ?? ''));
        return gates[sentTexts.length - 1]!.promise;
      },
    });
    const user = userEvent.setup();
    await openConversation(user, '順番の会話');
    await user.type(composer(), '1通目');
    await user.click(sendButton());
    await waitFor(() => expect(mock.sendCalls).toHaveLength(1));
    expect(composer().getAttribute('contenteditable')).toBe('true');
    await user.type(composer(), '2通目');
    await user.click(sendButton());
    expect(countText('1通目')).toBe(1);
    expect(countText('2通目')).toBe(1);
    const texts = Array.from(
      document.querySelectorAll<HTMLElement>('.chat-stream .chat-user-text'),
    ).map((el) => (el.textContent ?? '').trim());
    expect(texts).toEqual(['最初の返事', '1通目', '2通目'].filter((x) => x !== '最初の返事'));
    expect(mock.sendCalls).toHaveLength(1);
    await act(async () => {
      gates[0]!.resolve(jsonRes({ok: true, operationId: 'op-6a'}));
      await Promise.resolve();
    });
    await waitFor(() => expect(mock.sendCalls).toHaveLength(2));
    expect(sentTexts).toEqual(['1通目', '2通目']);
    await act(async () => {
      gates[1]!.resolve(jsonRes({ok: true, operationId: 'op-6b'}));
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getAllByText('送信待ち')).toHaveLength(2));
  });

  it('keeps a failed message in its own conversation when another chat is open', async () => {
    const threadA: MockThreadState = {
      sessionId: 'sess-own-a',
      preview: '会話A',
      entries: [msg('a0', 'assistant', 'Aの初期返事')],
    };
    const threadB: MockThreadState = {
      sessionId: 'sess-own-b',
      preview: '会話B',
      entries: [msg('b0', 'assistant', 'Bの初期返事')],
    };
    const gate = deferred<Response>();
    installSendMock([threadA, threadB], {
      onSend: () => gate.promise,
    });
    const user = userEvent.setup();
    await openConversation(user, '会話A');
    await user.type(composer(), 'Aの文');
    await user.click(sendButton());
    await user.click(screen.getByRole('button', {name: '一覧へ戻る'}));
    await user.click(await screen.findByText('会話B'));
    await screen.findByText('Bの初期返事');
    await act(async () => {
      gate.resolve(
        new Response('injected failure', {status: 503, headers: {'content-type': 'text/plain'}}),
      );
      await Promise.resolve();
    });
    await waitFor(() => expect(composer().textContent).toBe(''));
    expect(document.querySelector('.chat-stream')?.textContent).not.toContain('Aの文');
    expect(screen.queryByText(/送れませんでした/)).toBeNull();
    await user.click(screen.getByRole('button', {name: '一覧へ戻る'}));
    await user.click(await screen.findByText('会話A'));
    expect(await screen.findByText('送れませんでした: 通信エラー')).toBeTruthy();
    expect(screen.getByRole('button', {name: 'もう一度送る'})).toBeTruthy();
    expect(countText('Aの文')).toBe(1);
  });

  it('does not send a message while its photo is still loading', async () => {
    const thread: MockThreadState = {
      sessionId: 'sess-send-photo',
      preview: '写真の会話',
      entries: [msg('srv-a0', 'assistant', '最初の返事')],
    };
    const mock = installSendMock([thread], {onSend: () => jsonRes({ok: true})});
    const user = userEvent.setup();
    await openConversation(user, '写真の会話');
    await user.type(composer(), '写真つき');
    const bytes = deferred<ArrayBuffer>();
    const file = new File([new Uint8Array([1, 2, 3, 4])], 'slow.png', {type: 'image/png'});
    file.arrayBuffer = () => bytes.promise;
    fireEvent.paste(composer(), {
      clipboardData: {
        files: [file],
        items: [{kind: 'file', type: 'image/png', getAsFile: () => file}],
        getData: () => '',
      },
    });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', {name: 'メッセージを送信'}) as HTMLButtonElement).disabled,
      ).toBe(true),
    );
    fireEvent.click(screen.getByRole('button', {name: 'メッセージを送信'}));
    await pause(30);
    expect(mock.sendCalls).toHaveLength(0);
    bytes.resolve(new Uint8Array([1, 2, 3, 4]).buffer);
    await screen.findByRole('list', {name: '添付予定のファイル'});
    await waitFor(() =>
      expect(
        (screen.getByRole('button', {name: 'メッセージを送信'}) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    await user.click(sendButton());
    await waitFor(() => expect(mock.sendCalls).toHaveLength(1));
    expect(mock.sendCalls[0]?.body.text).toBe('写真つき');
    const attachments = mock.sendCalls[0]?.body.attachments as unknown[];
    expect(attachments).toHaveLength(1);
  });

  it.each([
    {botState: 'waiting', withPhoto: false},
    {botState: 'waiting', withPhoto: true},
    {botState: 'working', withPhoto: false},
    {botState: 'working', withPhoto: true},
  ])(
    'shows a delivered message once with real Orca numbering when the bot is $botState (photo: $withPhoto)',
    async ({botState, withPhoto}) => {
      const sessionId = `sess-real-${botState}-${withPhoto ? 'p' : 't'}`;
      const text = `本物の番号の文-${botState}-${withPhoto ? '写真' : '文だけ'}`;
      const working = botState === 'working';
      const baseEntries = [msg(`${sessionId}-a0`, 'assistant', '最初の返事')];
      const thread: MockThreadState = {
        sessionId,
        preview: `届く会話-${sessionId}`,
        entries: baseEntries,
        working,
      };
      let sentId = '';
      const mock = installSendMock([thread], {
        onSend: (_id, body) => {
          sentId = String(body.clientOperationId ?? '');
          if (working) {
            thread.submissions = [
              {
                clientMessageId: sentId,
                dispatchState: 'pending',
                providerItemId: null,
                queuedMessageId: 'qm-1',
              },
            ];
            thread.entries = [
              ...baseEntries,
              msg('queued-qm-1', 'user', text, {queued: true, queuedMessageId: 'qm-1'}),
            ];
          }
          return jsonRes({ok: true, operationId: 'op-real'});
        },
      });
      const user = userEvent.setup();
      await openConversation(user, `届く会話-${sessionId}`);
      if (withPhoto) {
        const file = new File([new Uint8Array([1, 2, 3, 4])], 'photo.png', {
          type: 'image/png',
        });
        await user.upload(
          screen.getByLabelText('画像やファイルを添付') as HTMLInputElement,
          file,
        );
        await screen.findByAltText('photo.png');
      }
      await user.type(composer(), text);
      await user.click(sendButton());
      const node = screen.getByText(text);
      await waitFor(() => expect(screen.getByText('送信待ち')).toBeTruthy());
      expect(countText(text)).toBe(1);
      if (working) {
        const before = mock.threadGets[sessionId] ?? 0;
        await user.click(screen.getByRole('button', {name: '会話を更新'}));
        await waitFor(() => expect(mock.threadGets[sessionId]).toBeGreaterThan(before));
        expect(countText(text)).toBe(1);
        expect(screen.getByText('送信待ち')).toBeTruthy();
      }
      thread.entries = [
        ...baseEntries,
        msg(`orca:${sentId}`, 'user', text, withPhoto
          ? {images: [{url: `./api/chats/${sessionId}/attachment?token=img1`, alt: 'photo.png'}]}
          : {}),
        msg(`${sessionId}-a1`, 'assistant', '届きました'),
      ];
      thread.submissions = [
        {
          clientMessageId: sentId,
          dispatchState: 'accepted',
          providerItemId: `claude:${sessionId}:u1`,
        },
      ];
      thread.working = false;
      const beforeDelivered = mock.threadGets[sessionId] ?? 0;
      await user.click(screen.getByRole('button', {name: '会話を更新'}));
      await waitFor(() =>
        expect(mock.threadGets[sessionId]).toBeGreaterThan(beforeDelivered),
      );
      await waitFor(() => expect(screen.getByText('届いた')).toBeTruthy());
      expect(screen.queryByText('送信待ち')).toBeNull();
      expect(screen.queryByText('まだ届いていない文')).toBeNull();
      expect(countText(text)).toBe(1);
      expect(screen.getByText(text)).toBe(node);
      if (withPhoto) {
        expect(screen.getByAltText('photo.png')).toBeTruthy();
      }
      expect(screen.getByText('届きました')).toBeTruthy();
    },
  );

  it('drops the pending row when the accepted message is older than the last 100 entries', async () => {
    const sessionId = 'sess-older-accepted';
    const text = '古い受け取りの文';
    const baseEntries = [msg('a0', 'assistant', '最初の返事')];
    const thread: MockThreadState = {
      sessionId,
      preview: '古い受け取りの会話',
      entries: baseEntries,
      working: true,
    };
    let sentId = '';
    const mock = installSendMock([thread], {
      onSend: (_id, body) => {
        sentId = String(body.clientOperationId ?? '');
        thread.submissions = [
          {
            clientMessageId: sentId,
            dispatchState: 'pending',
            providerItemId: null,
            queuedMessageId: 'qm-old',
          },
        ];
        thread.entries = [
          ...baseEntries,
          msg('queued-qm-old', 'user', text, {queued: true, queuedMessageId: 'qm-old'}),
        ];
        return jsonRes({ok: true, operationId: 'op-old'});
      },
    });
    const user = userEvent.setup();
    await openConversation(user, '古い受け取りの会話');
    await user.type(composer(), text);
    await user.click(sendButton());
    await waitFor(() => expect(screen.getByText('送信待ち')).toBeTruthy());
    let before = mock.threadGets[sessionId] ?? 0;
    await user.click(screen.getByRole('button', {name: '会話を更新'}));
    await waitFor(() => expect(mock.threadGets[sessionId]).toBeGreaterThan(before));
    expect(screen.getByText('まだ届いていない文')).toBeTruthy();

    thread.entries = Array.from({length: 100}, (_, idx) =>
      msg(`tail-${idx}`, idx % 2 === 0 ? 'assistant' : 'user', `長い作業 ${idx + 1}`),
    );
    thread.submissions = [
      {
        clientMessageId: sentId,
        dispatchState: 'accepted',
        providerItemId: `claude:${sessionId}:u1`,
      },
    ];
    thread.working = false;
    before = mock.threadGets[sessionId] ?? 0;
    await user.click(screen.getByRole('button', {name: '会話を更新'}));
    await waitFor(() => expect(mock.threadGets[sessionId]).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByText('まだ届いていない文')).toBeNull());
    expect(screen.queryByText('送信待ち')).toBeNull();
    expect(countText(text)).toBe(0);
  });

  it.each([{withPhoto: false}, {withPhoto: true}])(
    'keeps a sent message delivered through a long reply and a conversation switch (photo: $withPhoto)',
    async ({withPhoto}) => {
      const variant = withPhoto ? '写真' : '文だけ';
      const sessionA = `sess-long-${withPhoto ? 'p' : 't'}`;
      const sessionB = `sess-other-${withPhoto ? 'p' : 't'}`;
      const text = `長い作業の文-${variant}`;
      const baseEntries = [msg(`${sessionA}-a0`, 'assistant', '最初の返事')];
      const threadA: MockThreadState = {
        sessionId: sessionA,
        preview: `長い作業-${variant}`,
        entries: baseEntries,
        working: true,
      };
      const threadB: MockThreadState = {
        sessionId: sessionB,
        preview: `別の会話-${variant}`,
        entries: [msg(`${sessionB}-a0`, 'assistant', '別の会話の返事')],
      };
      let sentId = '';
      const mock = installSendMock([threadA, threadB], {
        onSend: (_id, body) => {
          sentId = String(body.clientOperationId ?? '');
          threadA.submissions = [
            {
              clientMessageId: sentId,
              dispatchState: 'pending',
              providerItemId: null,
              queuedMessageId: 'qm-long',
            },
          ];
          threadA.entries = [
            ...baseEntries,
            msg('queued-qm-long', 'user', text, {queued: true, queuedMessageId: 'qm-long'}),
          ];
          return jsonRes({ok: true, operationId: 'op-long'});
        },
      });
      const user = userEvent.setup();
      await openConversation(user, `長い作業-${variant}`);
      if (withPhoto) {
        const file = new File([new Uint8Array([1, 2, 3, 4])], 'photo.png', {
          type: 'image/png',
        });
        await user.upload(
          screen.getByLabelText('画像やファイルを添付') as HTMLInputElement,
          file,
        );
        await screen.findByAltText('photo.png');
      }
      await user.type(composer(), text);
      await user.click(sendButton());
      const node = screen.getByText(text);
      await waitFor(() => expect(screen.getByText('送信待ち')).toBeTruthy());
      let before = mock.threadGets[sessionA] ?? 0;
      await user.click(screen.getByRole('button', {name: '会話を更新'}));
      await waitFor(() => expect(mock.threadGets[sessionA]).toBeGreaterThan(before));
      expect(screen.getByText('送信待ち')).toBeTruthy();

      threadA.entries = [
        ...baseEntries,
        msg(`orca:${sentId}`, 'user', text, withPhoto
          ? {images: [{url: `./api/chats/${sessionA}/attachment?token=img1`, alt: 'photo.png'}]}
          : {}),
        msg(`${sessionA}-a1`, 'assistant', '作業を始めます'),
      ];
      threadA.submissions = [
        {
          clientMessageId: sentId,
          dispatchState: 'accepted',
          providerItemId: `claude:${sessionA}:u1`,
        },
      ];
      threadA.working = false;
      before = mock.threadGets[sessionA] ?? 0;
      await user.click(screen.getByRole('button', {name: '会話を更新'}));
      await waitFor(() => expect(mock.threadGets[sessionA]).toBeGreaterThan(before));
      await waitFor(() => expect(screen.getByText('届いた')).toBeTruthy());
      expect(countText(text)).toBe(1);
      expect(screen.getByText(text)).toBe(node);
      if (withPhoto) {
        expect(screen.getByAltText('photo.png')).toBeTruthy();
      }

      const longEntries = Array.from({length: 105}, (_, idx) =>
        msg(`${sessionA}-long-${idx}`, 'assistant', `作業の記録 ${idx + 1}`),
      );
      longEntries[longEntries.length - 1] = msg(
        `${sessionA}-long-final`,
        'assistant',
        '長い返事が終わりました',
      );
      threadA.entries = longEntries.slice(-100);
      before = mock.threadGets[sessionA] ?? 0;
      await user.click(screen.getByRole('button', {name: '会話を更新'}));
      await waitFor(() => expect(mock.threadGets[sessionA]).toBeGreaterThan(before));
      expect(await screen.findByText('長い返事が終わりました')).toBeTruthy();
      expect(screen.queryByText('まだ届いていない文')).toBeNull();
      expect(screen.queryByText('送信待ち')).toBeNull();
      expect(countText(text)).toBe(0);

      await user.click(screen.getByRole('button', {name: '一覧へ戻る'}));
      await user.click(await screen.findByText(`別の会話-${variant}`));
      expect(await screen.findByText('別の会話の返事')).toBeTruthy();
      await user.click(screen.getByRole('button', {name: '一覧へ戻る'}));
      before = mock.threadGets[sessionA] ?? 0;
      await user.click(await screen.findByText(`長い作業-${variant}`));
      await waitFor(() => expect(mock.threadGets[sessionA]).toBeGreaterThan(before));
      expect(await screen.findByText('長い返事が終わりました')).toBeTruthy();
      expect(screen.queryByText('まだ届いていない文')).toBeNull();
      expect(screen.queryByText('送信待ち')).toBeNull();
      expect(countText(text)).toBe(0);
    },
  );

  it('shows the pending labels in English by default', async () => {
    window.history.replaceState({}, '', '/?lang=en');
    const thread: MockThreadState = {
      sessionId: 'sess-send-en',
      preview: 'English conversation',
      entries: [msg('en-a0', 'assistant', 'First reply')],
    };
    const gate = deferred<Response>();
    installSendMock([thread], {onSend: () => gate.promise});
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('navigation', {name: 'Main navigation'});
    await user.click(screen.getByRole('button', {name: /^Chats$/}));
    await user.click(await screen.findByText('English conversation'));
    await screen.findByRole('log', {name: 'Conversation history'});
    const input = screen.getByLabelText('Message bot');
    await user.type(input, 'Waiting text');
    await user.click(screen.getByRole('button', {name: 'Send message'}));
    expect(await screen.findByText('Sending...')).toBeTruthy();
    expect(screen.getByText('Not delivered yet')).toBeTruthy();
    await act(async () => {
      gate.resolve(jsonRes({ok: true}));
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText('Queued')).toBeTruthy());
  });
});
