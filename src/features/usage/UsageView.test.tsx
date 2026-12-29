import {act, fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {I18nProvider} from '../../i18n';
import {
  computeUsagePace,
  UsageView,
  type DailyUsageSummary,
  type ProviderUsageItem,
} from './UsageView';

const EXCLUDED_PROVIDERS_KEY = 'orca-bot-chat:usage-excluded-providers:v1';
const USAGE_CACHE_KEY = 'orca-bot-chat:usage-cache:v2';

function makeProvider(
  overrides: Partial<ProviderUsageItem> & {id: string; name: string},
): ProviderUsageItem {
  return {
    configured: true,
    error: null,
    plan: null,
    windows: [],
    creditsRemainingUsd: null,
    creditsLimitUsd: null,
    ...overrides,
  };
}

function usagePayload(
  providers: ProviderUsageItem[],
  dailyUsage: DailyUsageSummary,
  pending = false,
) {
  return {ok: true, indexing: false, pending, dailyUsage, providers};
}

function stubUsage(payload: unknown) {
  return vi.spyOn(window, 'fetch').mockImplementation(
    async () =>
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: {'content-type': 'application/json'},
      }),
  );
}

const dayDetail = () => document.querySelector('.grass-day-detail') as HTMLElement;
const dayTotal = () => document.querySelector('.grass-day-total') as HTMLElement;
const kpiValue = (label: string) =>
  within(document.querySelector('.grass-kpi-strip') as HTMLElement).getByText(label).parentElement
    ?.textContent ?? '';
const grassCell = (name: string) => screen.getByRole('button', {name});
const includeSwitch = (card: HTMLElement) =>
  within(card).getByRole('switch', {name: '集計に含める'}) as HTMLInputElement;

function renderUsage() {
  return render(
    <I18nProvider>
      <UsageView isActive onOpenSettings={() => {}} />
    </I18nProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, '', '/?lang=ja');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('usage "Include in total" switch', () => {
  it('excludes a provider from totals, grass, and selected day when off, includes it again when on, and persists after reload', async () => {
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'openkodo-work-laptop',
            name: 'OpenKodo',
            hostName: 'work-laptop',
            windows: [{id: '5h', label: '5h window', usedPercent: 25, resetsAt: null}],
            todayUsd: 10,
            yesterdayUsd: 14,
          }),
          makeProvider({
            id: 'ollama-cloud-local',
            name: 'Ollama Cloud',
            hostName: 'local',
            todayUsd: 20,
            yesterdayUsd: 5,
          }),
        ],
        {
          todayUsd: 30,
          yesterdayUsd: 19,
          total28dUsd: 49,
          days: [
            {date: '2026-12-25', totalUsd: 19, byProvider: {OpenKodo: 14, 'Ollama Cloud': 5}},
            {date: '2026-12-26', totalUsd: 30, byProvider: {OpenKodo: 10, 'Ollama Cloud': 20}},
          ],
        },
      ),
    );

    const user = userEvent.setup();
    const {unmount} = renderUsage();
    const card = await screen.findByRole('article', {name: 'OpenKodo'});
    const toggle = includeSwitch(card);
    expect(toggle.checked).toBe(true);

    expect(kpiValue('今日')).toContain('$30.00');
    expect(kpiValue('昨日')).toContain('$19.00');
    expect(kpiValue('直近28日')).toContain('$49.00');
    expect(grassCell('2026-12-25 $19.00').className).toContain('grass-lvl-3');
    expect(dayTotal().textContent).toBe('$30.00');
    expect(screen.queryByText('直近7日の消費推移')).toBeNull();

    await user.click(toggle);

    expect(toggle.checked).toBe(false);
    expect(screen.queryByText('直近7日の消費推移')).toBeNull();
    expect(card.classList.contains('usage-card-excluded')).toBe(true);
    expect(within(card).getByText('今日 $10.00 · 昨日 $14.00')).toBeTruthy();
    expect(within(card).getByText(/25%/)).toBeTruthy();
    expect(kpiValue('今日')).toContain('$20.00');
    expect(kpiValue('昨日')).toContain('$5.00');
    expect(kpiValue('直近28日')).toContain('$25.00');
    expect(grassCell('2026-12-25 $5.00').className).toContain('grass-lvl-2');
    expect(grassCell('2026-12-26 $20.00')).toBeTruthy();
    expect(dayTotal().textContent).toBe('$20.00');
    const breakdown = screen.getByRole('list');
    expect(within(breakdown).getByText('Ollama Cloud')).toBeTruthy();
    expect(within(breakdown).queryByText('OpenKodo')).toBeNull();
    const stored = window.localStorage.getItem(EXCLUDED_PROVIDERS_KEY);
    expect(JSON.parse(stored ?? 'null')).toEqual(['OpenKodo']);
    expect(stored).not.toContain('work-laptop');

    await user.click(within(card).getByRole('button'));
    expect(screen.getByText('直近7日の消費推移')).toBeTruthy();

    unmount();
    renderUsage();
    const reloadedCard = await screen.findByRole('article', {name: 'OpenKodo'});
    const reloadedToggle = includeSwitch(reloadedCard);
    expect(reloadedToggle.checked).toBe(false);
    expect(kpiValue('今日')).toContain('$20.00');
    expect(grassCell('2026-12-26 $20.00')).toBeTruthy();

    await user.click(reloadedToggle);
    expect(reloadedToggle.checked).toBe(true);
    expect(kpiValue('今日')).toContain('$30.00');
    expect(grassCell('2026-12-26 $30.00')).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem(EXCLUDED_PROVIDERS_KEY) ?? 'null')).toEqual([]);
  });

  it('shows zero and an empty grass chart when all providers are excluded, and includes them again when re-enabled', async () => {
    stubUsage(
      usagePayload(
        [
          makeProvider({id: 'nova-work-laptop', name: 'Nova', hostName: 'work-laptop'}),
          makeProvider({id: 'scout-local', name: 'Scout', hostName: 'local'}),
        ],
        {
          todayUsd: 12,
          yesterdayUsd: 8,
          total28dUsd: 20,
          days: [
            {date: '2026-12-25', totalUsd: 8, byProvider: {Nova: 8}},
            {date: '2026-12-26', totalUsd: 12, byProvider: {Scout: 12}},
          ],
        },
      ),
    );

    const user = userEvent.setup();
    renderUsage();
    const novaCard = await screen.findByRole('article', {name: 'Nova'});
    const scoutCard = screen.getByRole('article', {name: 'Scout'});

    await user.click(includeSwitch(novaCard));
    expect(kpiValue('昨日')).toContain('$0.00');
    expect(grassCell('2026-12-25 $0.00').className).toContain('grass-lvl-0');

    await user.click(includeSwitch(scoutCard));
    expect(includeSwitch(novaCard).checked).toBe(false);
    expect(includeSwitch(scoutCard).checked).toBe(false);
    expect(kpiValue('今日')).toContain('$0.00');
    expect(kpiValue('昨日')).toContain('$0.00');
    expect(kpiValue('直近28日')).toContain('$0.00');
    expect(grassCell('2026-12-25 $0.00').className).toContain('grass-lvl-0');
    expect(grassCell('2026-12-26 $0.00').className).toContain('grass-lvl-0');
    expect(dayTotal().textContent).toBe('$0.00');
    expect(within(dayDetail()).getByText('この日の記録はありません')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('利用量を読み込めませんでした')).toBeNull();
    expect(JSON.parse(window.localStorage.getItem(EXCLUDED_PROVIDERS_KEY) ?? 'null')).toEqual([
      'Nova',
      'Scout',
    ]);

    await user.click(includeSwitch(novaCard));
    expect(kpiValue('昨日')).toContain('$8.00');
    expect(grassCell('2026-12-25 $8.00').className).toContain('grass-lvl-4');
  });

  it('links switch state across hosts with the same provider name', async () => {
    stubUsage(
      usagePayload(
        [
          makeProvider({id: 'nova-work-laptop', name: 'Nova', hostName: 'work-laptop'}),
          makeProvider({id: 'nova-local', name: 'Nova', hostName: 'local'}),
          makeProvider({id: 'scout-local', name: 'Scout', hostName: 'local'}),
        ],
        {
          todayUsd: 15,
          yesterdayUsd: 0,
          total28dUsd: 15,
          days: [{date: '2026-12-26', totalUsd: 15, byProvider: {Nova: 10, Scout: 5}}],
        },
      ),
    );

    const user = userEvent.setup();
    renderUsage();
    await screen.findByRole('article', {name: 'Scout'});
    const novaCards = screen.getAllByRole('article', {name: 'Nova'});
    expect(novaCards).toHaveLength(2);

    await user.click(includeSwitch(novaCards[0]!));
    expect(includeSwitch(novaCards[0]!).checked).toBe(false);
    expect(includeSwitch(novaCards[1]!).checked).toBe(false);
    expect(kpiValue('今日')).toContain('$5.00');
    expect(JSON.parse(window.localStorage.getItem(EXCLUDED_PROVIDERS_KEY) ?? 'null')).toEqual([
      'Nova',
    ]);

    await user.click(includeSwitch(novaCards[1]!));
    expect(includeSwitch(novaCards[0]!).checked).toBe(true);
    expect(includeSwitch(novaCards[1]!).checked).toBe(true);
    expect(kpiValue('今日')).toContain('$15.00');
    expect(JSON.parse(window.localStorage.getItem(EXCLUDED_PROVIDERS_KEY) ?? 'null')).toEqual([]);
  });

  it('shows unknown-company model names in Japanese in the breakdown', async () => {
    stubUsage(
      usagePayload([makeProvider({id: 'nova-local', name: 'Nova', hostName: 'local'})], {
        todayUsd: 17,
        yesterdayUsd: 0,
        total28dUsd: 17,
        days: [
          {
            date: '2026-12-26',
            totalUsd: 17,
            byProvider: {Nova: 5, 'DeepSeek V4.1 Flash (company unknown)': 10, 'Other models': 2},
          },
        ],
      }),
    );

    renderUsage();
    await screen.findByRole('article', {name: 'Nova'});
    const breakdown = screen.getByRole('list');
    expect(within(breakdown).getByText('DeepSeek V4.1 Flash（会社は不明）')).toBeTruthy();
    expect(within(breakdown).getByText('ほかのモデル')).toBeTruthy();
    expect(within(breakdown).queryByText('未分類')).toBeNull();
    expect(within(breakdown).getByText('$10.00')).toBeTruthy();
    expect(kpiValue('今日')).toContain('$17.00');
  });

  it('in English shows the unknown-company suffix and the local estimate note in English', async () => {
    window.history.replaceState({}, '', '/?lang=en');
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'nova-local',
            name: 'Nova',
            hostName: 'local',
            note: 'Estimated from local execution logs',
          }),
        ],
        {
          todayUsd: 4,
          yesterdayUsd: 0,
          total28dUsd: 4,
          days: [
            {
              date: '2026-12-26',
              totalUsd: 4,
              byProvider: {'DeepSeek V4.1 Flash (company unknown)': 3, 'Other models': 1},
            },
          ],
        },
      ),
    );

    render(
      <I18nProvider>
        <UsageView isActive onOpenSettings={() => {}} />
      </I18nProvider>,
    );
    const card = await screen.findByRole('article', {name: 'Nova'});
    expect(within(card).getByText('Estimated from local execution logs')).toBeTruthy();
    expect(within(card).queryByText(/ローカル実行ログ/)).toBeNull();
    const breakdown = screen.getByRole('list');
    expect(within(breakdown).getByText('DeepSeek V4.1 Flash (company unknown)')).toBeTruthy();
    expect(within(breakdown).getByText('Other models')).toBeTruthy();
    expect(within(breakdown).queryByText('会社は不明')).toBeNull();
  });

  it('in English labels the switch Include in total', async () => {
    window.history.replaceState({}, '', '/?lang=en');
    stubUsage(
      usagePayload([makeProvider({id: 'nova-local', name: 'Nova', hostName: 'local'})], {
        todayUsd: 0,
        yesterdayUsd: 0,
        total28dUsd: 0,
        days: [],
      }),
    );

    render(
      <I18nProvider>
        <UsageView isActive onOpenSettings={() => {}} />
      </I18nProvider>,
    );
    const card = await screen.findByRole('article', {name: 'Nova'});
    expect(within(card).getByRole('switch', {name: 'Include in total'})).toBeTruthy();
  });
});

describe('usage fetch failures, staleness, and background refresh', () => {
  const emptyDaily: DailyUsageSummary = {
    todayUsd: 0,
    yesterdayUsd: 0,
    total28dUsd: 0,
    days: [],
  };
  const oldWindow = [{id: '5h', label: '5h window', usedPercent: 25, resetsAt: null}];

  it('shows only previous numbers on timeout, disconnect, 500, and 429, and asks to log in again on 401', async () => {
    const updatedAt = Date.now() - 60_000;
    stubUsage(
      usagePayload([
        makeProvider({id: 'timeout', name: 'Timeout', updatedAt, error: null, windows: oldWindow}),
        makeProvider({id: 'disconnect', name: 'Disconnect', updatedAt, error: null, windows: oldWindow}),
        makeProvider({id: 'server', name: 'ServerError', updatedAt, error: null, windows: oldWindow}),
        makeProvider({id: 'rate', name: 'RateLimit', updatedAt, error: null, windows: oldWindow}),
        makeProvider({id: 'auth', name: 'Auth', updatedAt, error: 'login', windows: oldWindow}),
      ], emptyDaily),
    );
    renderUsage();
    for (const name of ['Timeout', 'Disconnect', 'ServerError', 'RateLimit']) {
      const card = await screen.findByRole('article', {name});
      expect(within(card).getByText(/25%/)).toBeTruthy();
      expect(card.querySelector('.usage-error-line')).toBeNull();
    }
    const authCard = screen.getByRole('article', {name: 'Auth'});
    expect(within(authCard).getByText('ログインし直してください')).toBeTruthy();
    expect(within(authCard).getByText(/25%/)).toBeTruthy();
    expect(document.body.textContent).not.toContain('取得失敗');
    expect(document.body.textContent).not.toContain('This operation was aborted');
  });

  it('after 30 minutes without data shows previous numbers with "N min ago" only and no red notice', async () => {
    const updatedAt = Date.now() - 45 * 60_000;
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'stale',
            name: 'Stale',
            updatedAt,
            error: 'unavailable',
            windows: [{id: '5h', label: '5h window', usedPercent: 40, resetsAt: null}],
          }),
        ],
        emptyDaily,
      ),
    );
    renderUsage();
    const card = await screen.findByRole('article', {name: 'Stale'});
    expect(within(card).queryByText('いま取れていません')).toBeNull();
    expect(card.querySelector('.usage-error-line')).toBeNull();
    expect(within(card).getByText(/40%/)).toBeTruthy();
    expect(within(card).getByText('45分前')).toBeTruthy();
  });

  it('does not show staleness for data within 10 minutes', async () => {
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'fresh',
            name: 'Fresh',
            updatedAt: Date.now() - 5 * 60_000,
            error: null,
            windows: oldWindow,
          }),
        ],
        emptyDaily,
      ),
    );
    renderUsage();
    const card = await screen.findByRole('article', {name: 'Fresh'});
    expect(within(card).queryByText(/分前/)).toBeNull();
  });

  it('in English shows only the English message and no internal text', async () => {
    window.history.replaceState({}, '', '/?lang=en');
    const updatedAt = Date.now() - 45 * 60_000;
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'auth',
            name: 'Auth',
            updatedAt,
            error: 'login',
            windows: oldWindow,
          }),
          makeProvider({
            id: 'stale',
            name: 'Stale',
            updatedAt,
            error: 'unavailable',
            windows: oldWindow,
          }),
        ],
        emptyDaily,
      ),
    );
    render(
      <I18nProvider>
        <UsageView isActive onOpenSettings={() => {}} />
      </I18nProvider>,
    );
    const authCard = await screen.findByRole('article', {name: 'Auth'});
    expect(within(authCard).getByText('Log in again')).toBeTruthy();
    expect(within(authCard).getByText('45m ago')).toBeTruthy();
    const staleCard = screen.getByRole('article', {name: 'Stale'});
    expect(within(staleCard).queryByText('Unable to fetch right now')).toBeNull();
    expect(staleCard.querySelector('.usage-error-line')).toBeNull();
    expect(within(staleCard).getByText('45m ago')).toBeTruthy();
    expect(document.body.textContent).not.toContain('This operation was aborted');
    expect(document.body.textContent).not.toContain('取得失敗');
  });

  it('stays quiet at 2.5s and 10s when cards have numbers, and refreshes in background after 30s', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      vi.spyOn(window, 'fetch').mockImplementation(async () => {
        calls += 1;
        return new Response(
          JSON.stringify(
            usagePayload(
              [
                makeProvider({
                  id: 'openkodo',
                  name: 'OpenKodo',
                  updatedAt: Date.now(),
                  error: null,
                  windows: [
                    {id: '5h', label: '5h window', usedPercent: 20, resetsAt: null},
                  ],
                }),
              ],
              emptyDaily,
              true,
            ),
          ),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      });
      await act(async () => {
        renderUsage();
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(calls).toBe(1);
      expect(screen.queryByText('更新中')).toBeNull();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
        await vi.advanceTimersByTimeAsync(2500);
      });
      expect(calls).toBe(1);
      expect(screen.queryByText('更新中')).toBeNull();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(20_000);
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(calls).toBe(2);
      expect(screen.queryByText('更新中')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('refetches again after 2.5s only while a card has no data yet', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      vi.spyOn(window, 'fetch').mockImplementation(async () => {
        calls += 1;
        return new Response(
          JSON.stringify(
            usagePayload(
              [
                makeProvider({
                  id: 'openkodo',
                  name: 'OpenKodo',
                  updatedAt: null,
                  error: null,
                  windows: [],
                  pending: true,
                }),
              ],
              emptyDaily,
              true,
            ),
          ),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      });
      await act(async () => {
        renderUsage();
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(calls).toBe(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2500);
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(calls).toBe(2);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2500);
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(calls).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows Updating for up to 3s only when the refresh button is pressed, and the button stays clickable', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const resolvers: Array<(response: Response) => void> = [];
      vi.spyOn(window, 'fetch').mockImplementation(() => {
        calls += 1;
        if (calls === 1) {
          return Promise.resolve(
            new Response(
              JSON.stringify(
                usagePayload(
                  [
                    makeProvider({
                      id: 'openkodo',
                      name: 'OpenKodo',
                      updatedAt: Date.now(),
                      windows: [{id: '5h', label: '5h window', usedPercent: 20, resetsAt: null}],
                    }),
                  ],
                  emptyDaily,
                ),
              ),
              {status: 200, headers: {'content-type': 'application/json'}},
            ),
          );
        }
        return new Promise<Response>((resolve) => {
          resolvers.push(resolve);
        });
      });
      await act(async () => {
        renderUsage();
        await vi.advanceTimersByTimeAsync(0);
      });
      const refreshButton = screen.getByRole('button', {name: '利用量を更新'}) as HTMLButtonElement;
      expect(refreshButton.disabled).toBe(false);

      await act(async () => {
        fireEvent.click(refreshButton);
        await Promise.resolve();
      });
      expect(calls).toBe(2);
      expect(screen.getByText('更新中')).toBeTruthy();
      expect(refreshButton.disabled).toBe(false);
      expect(refreshButton.getAttribute('aria-disabled')).not.toBe('true');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2999);
      });
      expect(screen.getByText('更新中')).toBeTruthy();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(screen.queryByText('更新中')).toBeNull();
      expect(refreshButton.disabled).toBe(false);

      await act(async () => {
        fireEvent.click(refreshButton);
        await Promise.resolve();
      });
      expect(calls).toBe(3);
      expect(screen.getByText('更新中')).toBeTruthy();
      await act(async () => {
        for (const resolve of resolvers) {
          resolve(
            new Response(
              JSON.stringify(
                usagePayload(
                  [
                    makeProvider({
                      id: 'openkodo',
                      name: 'OpenKodo',
                      updatedAt: Date.now(),
                      windows: [{id: '5h', label: '5h window', usedPercent: 25, resetsAt: null}],
                    }),
                  ],
                  emptyDaily,
                ),
              ),
              {status: 200, headers: {'content-type': 'application/json'}},
            ),
          );
        }
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(screen.queryByText('更新中')).toBeNull();
      expect(resolvers.length).toBeGreaterThanOrEqual(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows cached numbers immediately on open without waiting for the background refresh', () => {
    window.localStorage.setItem(
      USAGE_CACHE_KEY,
      JSON.stringify({
        providers: [
          makeProvider({
            id: 'cached',
            name: 'OpenKodo',
            updatedAt: Date.now() - 60_000,
            windows: [{id: '5h', label: '5h window', usedPercent: 42, resetsAt: null}],
          }),
        ],
        dailyUsage: emptyDaily,
      }),
    );
    vi.spyOn(window, 'fetch').mockImplementation(
      async () => new Promise<Response>(() => {}),
    );
    const {unmount} = renderUsage();
    expect(screen.getByRole('article', {name: 'OpenKodo'})).toBeTruthy();
    expect(screen.getByText(/42%/)).toBeTruthy();
    expect(screen.queryByText('更新中')).toBeNull();
    expect(screen.queryByText('利用量を読み込めませんでした')).toBeNull();
    unmount();
  });

  it('does not roll back newer numbers when an older response arrives late', async () => {
    let resolveFirst: ((response: Response) => void) | null = null;
    let resolveSecond: ((response: Response) => void) | null = null;
    const first = new Promise<Response>((resolve) => {
      resolveFirst = resolve;
    });
    const second = new Promise<Response>((resolve) => {
      resolveSecond = resolve;
    });
    let calls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(() => {
      calls += 1;
      return calls === 1 ? first : second;
    });
    const makeResponse = (pct: number) =>
      new Response(
        JSON.stringify(
          usagePayload(
            [
              makeProvider({
                id: 'openkodo',
                name: 'OpenKodo',
                updatedAt: Date.now(),
                windows: [{id: '5h', label: '5h window', usedPercent: pct, resetsAt: null}],
              }),
            ],
            emptyDaily,
          ),
        ),
        {status: 200, headers: {'content-type': 'application/json'}},
      );
    const {unmount} = renderUsage();
    fireEvent.click(screen.getByRole('button', {name: '利用量を更新'}));
    await act(async () => {
      resolveSecond!(makeResponse(80));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(within(screen.getByRole('article', {name: 'OpenKodo'})).getByText(/80%/)).toBeTruthy();
    await act(async () => {
      resolveFirst!(makeResponse(20));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(within(screen.getByRole('article', {name: 'OpenKodo'})).getByText(/80%/)).toBeTruthy();
    expect(within(screen.getByRole('article', {name: 'OpenKodo'})).queryByText(/20%/)).toBeNull();
    unmount();
  });

  it('does not overwrite new numbers when an automatic refresh started during manual refresh returns late', async () => {
    let resolveFresh: ((response: Response) => void) | null = null;
    let resolvePoll: ((response: Response) => void) | null = null;
    const fresh = new Promise<Response>((resolve) => {
      resolveFresh = resolve;
    });
    const poll = new Promise<Response>((resolve) => {
      resolvePoll = resolve;
    });
    const calls: string[] = [];
    const makeResponse = (pct: number) =>
      new Response(
        JSON.stringify(
          usagePayload(
            [
              makeProvider({
                id: 'openkodo',
                name: 'OpenKodo',
                updatedAt: Date.now(),
                windows: [{id: '5h', label: '5h window', usedPercent: pct, resetsAt: null}],
              }),
            ],
            emptyDaily,
          ),
        ),
        {status: 200, headers: {'content-type': 'application/json'}},
      );
    vi.spyOn(window, 'fetch').mockImplementation((input) => {
      const url = String(input);
      calls.push(url);
      if (calls.length === 1) return Promise.resolve(makeResponse(10));
      if (url.includes('fresh=1')) return fresh;
      return poll;
    });
    const {rerender, unmount} = renderUsage();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(within(screen.getByRole('article', {name: 'OpenKodo'})).getByText(/10%/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: '利用量を更新'}));
    await act(async () => {
      await Promise.resolve();
    });
    expect(calls[1]).toContain('fresh=1');
    rerender(
      <I18nProvider>
        <UsageView isActive={false} onOpenSettings={() => {}} />
      </I18nProvider>,
    );
    rerender(
      <I18nProvider>
        <UsageView isActive onOpenSettings={() => {}} />
      </I18nProvider>,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(calls).toHaveLength(3);
    expect(calls[2]).not.toContain('fresh=1');
    await act(async () => {
      resolveFresh!(makeResponse(80));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(within(screen.getByRole('article', {name: 'OpenKodo'})).getByText(/80%/)).toBeTruthy();
    await act(async () => {
      resolvePoll!(makeResponse(20));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(within(screen.getByRole('article', {name: 'OpenKodo'})).getByText(/80%/)).toBeTruthy();
    expect(within(screen.getByRole('article', {name: 'OpenKodo'})).queryByText(/20%/)).toBeNull();
    unmount();
  });

  it('shows only the reset time for a window at the limit, without percent or bar', async () => {
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'pass-local',
            name: 'Oh My Pi Pass',
            updatedAt: Date.now(),
            windows: [
              {id: '5h', label: '5h window', usedPercent: 0, resetsAt: null, windowMinutes: 300},
              {
                id: '7d',
                label: 'Weekly',
                usedPercent: 103.14,
                resetsAt: Date.now() + 3 * 86400_000 + 120_000,
                windowMinutes: 10080,
                localCostUsd: 4.2,
              },
            ],
          }),
        ],
        emptyDaily,
      ),
    );
    renderUsage();
    const card = await screen.findByRole('article', {name: 'Oh My Pi Pass'});
    expect(within(card).getByText('週次枠')).toBeTruthy();
    expect(within(card).getByText('あと3日')).toBeTruthy();
    expect(within(card).queryByText(/100%/)).toBeNull();
    expect(within(card).queryByRole('progressbar', {name: 'Oh My Pi Pass 週次枠'})).toBeNull();
    expect(within(card).getByRole('progressbar', {name: 'Oh My Pi Pass 5時間枠'})).toBeTruthy();
    expect(within(card).getByText('この端末の利用額 $4.20')).toBeTruthy();
  });

  it('shows this device spend per window and notes it is a local record', async () => {
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'pass-local',
            name: 'Oh My Pi Pass',
            updatedAt: Date.now(),
            windows: [
              {
                id: '5h',
                label: '5h window',
                usedPercent: 25,
                resetsAt: Date.now() + 3600_000,
                windowMinutes: 300,
                localCostUsd: 3.5,
              },
              {
                id: '7d',
                label: 'Weekly',
                usedPercent: 10,
                resetsAt: Date.now() + 86400_000,
                windowMinutes: 10080,
                localCostUsd: 12.25,
              },
            ],
          }),
        ],
        emptyDaily,
      ),
    );
    renderUsage();
    const card = await screen.findByRole('article', {name: 'Oh My Pi Pass'});
    expect(within(card).getByText('この端末の利用額 $3.50')).toBeTruthy();
    expect(within(card).getByText('この端末の利用額 $12.25')).toBeTruthy();
    expect(
      within(card).getByText(
        'omp の記録から集計したこの端末の利用額です。omp の記録に無い利用は含みません。',
      ),
    ).toBeTruthy();
  });

  it('says a limit is reached without numbers when the reset time is unknown', async () => {
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'openkodo',
            name: 'OpenKodo',
            updatedAt: Date.now(),
            windows: [
              {id: 'monthly', label: 'Monthly', usedPercent: 100, resetsAt: null, windowMinutes: null},
            ],
          }),
        ],
        emptyDaily,
      ),
    );
    renderUsage();
    const card = await screen.findByRole('article', {name: 'OpenKodo'});
    expect(within(card).getByText('上限に達しています')).toBeTruthy();
    expect(within(card).queryByText(/100%/)).toBeNull();
    expect(within(card).queryByRole('progressbar')).toBeNull();
  });

  it('shows only the amount without percent or bar when the limit is unknown', async () => {
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'ollama-cloud',
            name: 'Ollama Cloud',
            updatedAt: Date.now(),
            windows: [
              {
                id: '7d',
                label: '7d spend ($319.52)',
                usedPercent: null,
                resetsAt: null,
                windowMinutes: null,
              },
              {
                id: 'monthly',
                label: '30d spend ($355.63)',
                usedPercent: null,
                resetsAt: null,
                windowMinutes: null,
              },
            ],
          }),
        ],
        emptyDaily,
      ),
    );
    renderUsage();
    const card = await screen.findByRole('article', {name: 'Ollama Cloud'});
    expect(within(card).getByText('7日間消費 ($319.52)')).toBeTruthy();
    expect(within(card).getByText('30日間消費 ($355.63)')).toBeTruthy();
    expect(within(card).queryByRole('progressbar')).toBeNull();
    expect(within(card).queryByText(/%/)).toBeNull();
  });

  it('does not round fractional percentages inconsistently', async () => {
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'openkodo',
            name: 'OpenKodo',
            updatedAt: Date.now(),
            windows: [
              {id: '5h', label: '5h window', usedPercent: 0.3, resetsAt: null, windowMinutes: 300},
              {id: 'monthly', label: 'Monthly', usedPercent: 99.9, resetsAt: null, windowMinutes: null},
            ],
          }),
        ],
        emptyDaily,
      ),
    );
    renderUsage();
    const card = await screen.findByRole('article', {name: 'OpenKodo'});
    expect(within(card).getByText(/0\.3% 使用/)).toBeTruthy();
    expect(within(card).getByText(/99\.9% 使用/)).toBeTruthy();
    expect(within(card).queryByRole('progressbar', {name: 'OpenKodo 月次枠'})).toBeTruthy();
  });

  it('shows pushed Oh My Pi Pass cards with device labels and marks stale numbers as minutes ago', async () => {
    const updatedAt = Date.now() - 45 * 60_000;
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'usage-push-Atlas-local',
            name: 'Oh My Pi Pass',
            hostName: 'Atlas',
            memoryOnly: true,
            pushed: true,
            updatedAt,
            windows: [{id: '5h', label: '5h window', usedPercent: 58.5, resetsAt: null}],
          }),
          makeProvider({
            id: 'usage-push-Scout-local',
            name: 'Oh My Pi Pass',
            hostName: 'Scout',
            memoryOnly: true,
            pushed: true,
            updatedAt: Date.now(),
            windows: [{id: '5h', label: '5h window', usedPercent: 41.2, resetsAt: null}],
          }),
        ],
        {todayUsd: 0, yesterdayUsd: 0, total28dUsd: 0, days: []},
      ),
    );
    renderUsage();
    const cards = await screen.findAllByRole('article', {name: 'Oh My Pi Pass'});
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByText('Atlas')).toBeTruthy();
    expect(within(cards[0]!).getByText('45分前の数字')).toBeTruthy();
    expect(within(cards[1]!).getByText('Scout')).toBeTruthy();
    expect(within(cards[1]!).queryByText(/分前の数字/)).toBeNull();
  });

  it('removes work-laptop entries from the usage cache', async () => {
    stubUsage(
      usagePayload(
        [
          makeProvider({id: 'local', name: 'Local', updatedAt: 1, windows: oldWindow}),
          makeProvider({
            id: 'remote',
            name: 'Remote',
            hostName: 'work-laptop',
            memoryOnly: true,
            updatedAt: 1,
            windows: oldWindow,
          }),
        ],
        {
          todayUsd: 12,
          yesterdayUsd: 4,
          total28dUsd: 30,
          days: [{date: '2026-12-27', totalUsd: 12, byProvider: {Local: 8, Remote: 4}}],
        },
      ),
    );
    renderUsage();
    await screen.findByRole('article', {name: 'Remote'});
    const stored = window.localStorage.getItem(USAGE_CACHE_KEY);
    expect(stored).not.toBeNull();
    const parsed = JSON.parse(stored ?? 'null') as {
      providers: Array<{name: string}>;
      dailyUsage: unknown;
    };
    expect(parsed.providers.map((p) => p.name)).toEqual(['Local']);
    expect(parsed.dailyUsage).toBeNull();
    expect(stored).not.toContain('Remote');
  });

  it('does not show internal English text on screen when loading fails', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ok: false, error: 'This operation was aborted'}), {
          status: 502,
          headers: {'content-type': 'application/json'},
        }),
    );
    renderUsage();
    expect(await screen.findByText('利用量を読み込めませんでした')).toBeTruthy();
    expect(document.body.textContent).not.toContain('This operation was aborted');
  });
});

describe('usage current-pace computation', () => {
  const now = 1_800_000_000_000;
  const mins = (m: number) => m * 60_000;

  it('warns only for usage past the line and turns red at 90% or more', () => {
    const over = computeUsagePace({
      usedPercent: 87,
      windowMinutes: 300,
      resetsAt: now + mins(84),
      nowMs: now,
      showRemaining: false,
    });
    expect(over.linePercent).toBeCloseTo(72, 5);
    expect(over.elapsedPercent).toBeCloseTo(72, 5);
    expect(over.fillPercent).toBe(87);
    expect(over.splitPercent).toBeCloseTo(72, 5);
    expect(over.alertPercent).toBeCloseTo(15, 5);
    expect(over.alertLevel).toBe('warning');

    const under = computeUsagePace({
      usedPercent: 72,
      windowMinutes: 10080,
      resetsAt: now + mins(10080 * 0.15),
      nowMs: now,
      showRemaining: false,
    });
    expect(under.linePercent).toBeCloseTo(85, 5);
    expect(under.elapsedPercent).toBeCloseTo(85, 5);
    expect(under.fillPercent).toBe(72);
    expect(under.splitPercent).toBe(72);
    expect(under.alertPercent).toBe(0);
    expect(under.alertLevel).toBe('none');

    const highUnder = computeUsagePace({
      usedPercent: 95,
      windowMinutes: 300,
      resetsAt: now + mins(6),
      nowMs: now,
      showRemaining: false,
    });
    expect(highUnder.linePercent).toBeCloseTo(98, 5);
    expect(highUnder.splitPercent).toBe(95);
    expect(highUnder.alertPercent).toBe(0);
    expect(highUnder.alertLevel).toBe('none');

    const critical = computeUsagePace({
      usedPercent: 95,
      windowMinutes: 300,
      resetsAt: now + mins(84),
      nowMs: now,
      showRemaining: false,
    });
    expect(critical.splitPercent).toBeCloseTo(72, 5);
    expect(critical.alertPercent).toBeCloseTo(23, 5);
    expect(critical.alertLevel).toBe('critical');
  });

  it('draws the line at remaining time in remaining view and colors under-line bars yellow or red', () => {
    const over = computeUsagePace({
      usedPercent: 87,
      windowMinutes: 300,
      resetsAt: now + mins(84),
      nowMs: now,
      showRemaining: true,
    });
    expect(over.linePercent).toBeCloseTo(28, 5);
    expect(over.elapsedPercent).toBeCloseTo(72, 5);
    expect(over.fillPercent).toBe(13);
    expect(over.splitPercent).toBe(0);
    expect(over.alertPercent).toBe(13);
    expect(over.alertLevel).toBe('warning');

    const under = computeUsagePace({
      usedPercent: 72,
      windowMinutes: 10080,
      resetsAt: now + mins(10080 * 0.15),
      nowMs: now,
      showRemaining: true,
    });
    expect(under.linePercent).toBeCloseTo(15, 5);
    expect(under.fillPercent).toBe(28);
    expect(under.splitPercent).toBe(28);
    expect(under.alertPercent).toBe(0);
    expect(under.alertLevel).toBe('none');

    const critical = computeUsagePace({
      usedPercent: 95,
      windowMinutes: 300,
      resetsAt: now + mins(150),
      nowMs: now,
      showRemaining: true,
    });
    expect(critical.linePercent).toBeCloseTo(50, 5);
    expect(critical.fillPercent).toBe(5);
    expect(critical.splitPercent).toBe(0);
    expect(critical.alertPercent).toBe(5);
    expect(critical.alertLevel).toBe('critical');
  });

  it('draws no line at 0%, 100%, after end time, remaining longer than length, or missing length or end time', () => {
    const start = computeUsagePace({
      usedPercent: 0,
      windowMinutes: 300,
      resetsAt: now + mins(300),
      nowMs: now,
      showRemaining: false,
    });
    expect(start.linePercent).toBeCloseTo(0, 5);
    expect(start.elapsedPercent).toBeCloseTo(0, 5);
    expect(start.fillPercent).toBe(0);
    expect(start.alertLevel).toBe('none');

    const end = computeUsagePace({
      usedPercent: 100,
      windowMinutes: 300,
      resetsAt: now,
      nowMs: now,
      showRemaining: false,
    });
    expect(end.linePercent).toBeCloseTo(100, 5);
    expect(end.elapsedPercent).toBeCloseTo(100, 5);
    expect(end.fillPercent).toBe(100);
    expect(end.alertLevel).toBe('none');

    const pastEnd = computeUsagePace({
      usedPercent: 40,
      windowMinutes: 300,
      resetsAt: now - mins(10),
      nowMs: now,
      showRemaining: true,
    });
    expect(pastEnd.linePercent).toBeCloseTo(0, 5);
    expect(pastEnd.elapsedPercent).toBeCloseTo(100, 5);
    expect(pastEnd.fillPercent).toBe(60);
    expect(pastEnd.alertLevel).toBe('none');

    const longerThanWindow = computeUsagePace({
      usedPercent: 40,
      windowMinutes: 300,
      resetsAt: now + mins(301),
      nowMs: now,
      showRemaining: false,
    });
    expect(longerThanWindow.linePercent).toBeNull();
    expect(longerThanWindow.elapsedPercent).toBeNull();
    expect(longerThanWindow.splitPercent).toBe(40);
    expect(longerThanWindow.alertLevel).toBe('none');

    const unknownLength = computeUsagePace({
      usedPercent: 95,
      windowMinutes: null,
      resetsAt: now + mins(10),
      nowMs: now,
      showRemaining: false,
    });
    expect(unknownLength.linePercent).toBeNull();
    expect(unknownLength.fillPercent).toBe(95);
    expect(unknownLength.alertLevel).toBe('none');

    const unknownReset = computeUsagePace({
      usedPercent: 95,
      windowMinutes: 300,
      resetsAt: null,
      nowMs: now,
      showRemaining: false,
    });
    expect(unknownReset.linePercent).toBeNull();
    expect(unknownReset.elapsedPercent).toBeNull();
    expect(unknownReset.alertLevel).toBe('none');
  });
});

describe('usage bar current-time line', () => {
  const mins = (m: number) => m * 60_000;
  const emptyDaily: DailyUsageSummary = {
    todayUsd: 0,
    yesterdayUsd: 0,
    total28dUsd: 0,
    days: [],
  };
  const stylePct = (el: Element | null, prop: 'left' | 'width') =>
    Number.parseFloat((el as HTMLElement).style[prop]);

  it('distinguishes 5-hour, weekly, and 30-day windows by line and color, inverting position and color for remaining view', async () => {
    vi.useFakeTimers();
    try {
      const now = 1_800_000_000_000;
      vi.setSystemTime(now);
      stubUsage(
        usagePayload(
          [
            makeProvider({
              id: 'claude',
              name: 'Claude',
              updatedAt: now,
              windows: [
                {
                  id: '5h',
                  label: '5h window',
                  usedPercent: 87,
                  resetsAt: now + mins(84),
                  windowMinutes: 300,
                },
                {
                  id: 'weekly',
                  label: 'Weekly',
                  usedPercent: 72,
                  resetsAt: now + mins(10080 * 0.15),
                  windowMinutes: 10080,
                },
              ],
            }),
            makeProvider({
              id: 'codex',
              name: 'Codex',
              updatedAt: now,
              windows: [
                {
                  id: 'monthly',
                  label: '30d window',
                  usedPercent: 73,
                  resetsAt: now + mins(43200 * 0.89),
                  windowMinutes: 43200,
                },
              ],
            }),
          ],
          emptyDaily,
        ),
      );
      await act(async () => {
        renderUsage();
        await Promise.resolve();
        await Promise.resolve();
      });

      const claude = screen.getByRole('article', {name: 'Claude'});
      const claudeBars = within(claude).getAllByRole('progressbar');
      expect(claudeBars[0]!.getAttribute('aria-valuetext')).toBe('87% 使用、時間は72%経過');
      expect(stylePct(claudeBars[0]!.querySelector('.usage-bar-now'), 'left')).toBeCloseTo(72, 2);
      expect(stylePct(claudeBars[0]!.querySelector('.usage-bar-fill'), 'width')).toBeCloseTo(72, 2);
      expect(stylePct(claudeBars[0]!.querySelector('.usage-bar-over'), 'width')).toBeCloseTo(15, 2);
      expect(within(claude).getByText(/87%/).className).toContain('usage-pct-warn');

      expect(claudeBars[1]!.getAttribute('aria-valuetext')).toBe('72% 使用、時間は85%経過');
      expect(stylePct(claudeBars[1]!.querySelector('.usage-bar-now'), 'left')).toBeCloseTo(85, 2);
      expect(stylePct(claudeBars[1]!.querySelector('.usage-bar-fill'), 'width')).toBeCloseTo(72, 2);
      expect(claudeBars[1]!.querySelector('.usage-bar-over')).toBeNull();
      expect(within(claude).getByText(/72%/).className).not.toContain('usage-pct-warn');
      expect(within(claude).getByText(/72%/).className).not.toContain('usage-pct-critical');

      const codex = screen.getByRole('article', {name: 'Codex'});
      const codexBar = within(codex).getByRole('progressbar');
      expect(codexBar.getAttribute('aria-valuetext')).toBe('73% 使用、時間は11%経過');
      expect(stylePct(codexBar.querySelector('.usage-bar-now'), 'left')).toBeCloseTo(11, 2);
      expect(stylePct(codexBar.querySelector('.usage-bar-fill'), 'width')).toBeCloseTo(11, 2);
      expect(stylePct(codexBar.querySelector('.usage-bar-over'), 'width')).toBeCloseTo(62, 2);
      expect(within(codex).getByText(/73%/).className).toContain('usage-pct-warn');

      act(() => {
        fireEvent.click(screen.getByRole('button', {name: '残り％表示に切り替え'}));
      });
      const remainingBars = within(claude).getAllByRole('progressbar');
      expect(remainingBars[0]!.getAttribute('aria-valuetext')).toBe('13% 残り、残り時間は28%');
      expect(stylePct(remainingBars[0]!.querySelector('.usage-bar-now'), 'left')).toBeCloseTo(28, 2);
      expect(remainingBars[0]!.querySelector('.usage-bar-fill')).toBeNull();
      expect(stylePct(remainingBars[0]!.querySelector('.usage-bar-over'), 'width')).toBeCloseTo(13, 2);
      expect(within(claude).getByText(/13%/).className).toContain('usage-pct-warn');

      expect(remainingBars[1]!.getAttribute('aria-valuetext')).toBe('28% 残り、残り時間は15%');
      expect(stylePct(remainingBars[1]!.querySelector('.usage-bar-now'), 'left')).toBeCloseTo(15, 2);
      expect(stylePct(remainingBars[1]!.querySelector('.usage-bar-fill'), 'width')).toBeCloseTo(28, 2);
      expect(remainingBars[1]!.querySelector('.usage-bar-over')).toBeNull();
      expect(within(claude).getByText(/28%/).className).not.toContain('warn');
    } finally {
      vi.useRealTimers();
    }
  });

  it('draws no line for unknown-length or missing-end windows or recent total, and does not color by arbitrary 90%', async () => {
    const now = Date.now();
    stubUsage(
      usagePayload(
        [
          makeProvider({
            id: 'unknown',
            name: 'Unknown',
            updatedAt: now,
            windows: [
              {id: 'monthly', label: 'Monthly', usedPercent: 95, resetsAt: now + mins(60)},
              {id: 'other', label: 'Custom window', usedPercent: 95, resetsAt: null, windowMinutes: 300},
            ],
          }),
        ],
        emptyDaily,
      ),
    );
    renderUsage();
    const card = await screen.findByRole('article', {name: 'Unknown'});
    const bars = within(card).getAllByRole('progressbar');
    for (const bar of bars) {
      expect(bar.querySelector('.usage-bar-now')).toBeNull();
      expect(bar.querySelector('.usage-bar-over')).toBeNull();
      expect(bar.getAttribute('aria-valuetext')).toBe('95% 使用');
    }
    for (const pct of within(card).getAllByText(/95% 使用/)) {
      expect(pct.className).not.toContain('usage-pct-warn');
      expect(pct.className).not.toContain('usage-pct-critical');
    }
  });

  it('moves the line every minute and does not show Updating during background fetch', async () => {
    vi.useFakeTimers();
    try {
      const now = 1_800_000_000_000;
      vi.setSystemTime(now);
      let calls = 0;
      vi.spyOn(window, 'fetch').mockImplementation(async () => {
        calls += 1;
        return new Response(
          JSON.stringify(
            usagePayload(
              [
                makeProvider({
                  id: 'claude',
                  name: 'Claude',
                  updatedAt: now,
                  windows: [
                    {
                      id: '5h',
                      label: '5h window',
                      usedPercent: 87,
                      resetsAt: now + mins(84),
                      windowMinutes: 300,
                    },
                  ],
                }),
              ],
              emptyDaily,
            ),
          ),
          {status: 200, headers: {'content-type': 'application/json'}},
        );
      });
      await act(async () => {
        renderUsage();
        await Promise.resolve();
        await Promise.resolve();
      });
      const card = screen.getByRole('article', {name: 'Claude'});
      const bar = within(card).getByRole('progressbar');
      expect(calls).toBe(1);
      expect(stylePct(bar.querySelector('.usage-bar-now'), 'left')).toBeCloseTo(72, 2);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      const moved = stylePct(
        within(card).getByRole('progressbar').querySelector('.usage-bar-now'),
        'left',
      );
      expect(moved).toBeCloseTo(72.33, 1);
      expect(screen.queryByText('更新中')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
