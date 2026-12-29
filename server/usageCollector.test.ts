import {mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createElement} from 'react';
import {act, cleanup, render} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {UsageView} from '../src/features/usage/UsageView';
import {collectOmpPushPayload, createUsageCollector} from './providerUsage.mjs';
import {createUsagePushStore} from './usagePush.mjs';

const tempDirs: string[] = [];

type UsageWindow = {
  id: string;
  label: string;
  usedPercent: number;
  resetsAt: number | null;
  windowMinutes?: number | null;
  localCostUsd?: number | null;
};
type ProviderCard = {
  id: string;
  name: string;
  hostName?: string;
  memoryOnly?: boolean;
  error: string | null;
  plan: string | null;
  windows: UsageWindow[];
  creditsRemainingUsd: number | null;
  updatedAt?: number | null;
};
type UsageSnapshot = {pending: boolean; indexing?: boolean; providers: ProviderCard[]};
type UsagePushStore = {
  put(payload: {label: string; windows: UsageWindow[]}): unknown;
  list(): Array<{label: string; windows: UsageWindow[]; receivedAt: number}>;
};
type FakeFetch = typeof fetch;
type FakeRpc = {fetchOrcaUsage?: () => Promise<unknown[]>};
type RunOmpCommand = (
  args: string[],
  options: {homeDir?: string; signal?: AbortSignal},
) => Promise<string>;

function tempHome() {
  const root = mkdtempSync(join(tmpdir(), 'usage-provider-'));
  tempDirs.push(root);
  const home = join(root, 'home');
  const state = join(root, 'state');
  mkdirSync(join(home, '.pi', 'agent'), {recursive: true});
  mkdirSync(state, {recursive: true});
  return {root, home, state};
}

function writePiAuth(home: string, entries: Record<string, unknown>) {
  writeFileSync(join(home, '.pi', 'agent', 'auth.json'), JSON.stringify(entries));
}

function writeCodexRecord(
  home: string,
  nowMs: number,
  primary: unknown,
  secondary: unknown = null,
) {
  const dir = join(home, '.codex', 'sessions', '2026', '12', '27');
  mkdirSync(dir, {recursive: true});
  const lines = [
    JSON.stringify({timestamp: new Date(nowMs).toISOString(), type: 'session_meta', payload: {}}),
    JSON.stringify({
      timestamp: new Date(nowMs).toISOString(),
      type: 'event_msg',
      payload: {
        type: 'token_count',
        rate_limits: {limit_id: 'codex', primary, secondary, plan_type: 'free'},
      },
    }),
  ];
  writeFileSync(join(dir, 'rollout-test.jsonl'), lines.join('\n'));
}

function jsonResponse(body: unknown, init: {status?: number; headers?: Record<string, string>} = {}) {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {'content-type': 'application/json', ...(init.headers ?? {})},
  });
}

function logReason(line: string): string {
  const parsed: unknown = JSON.parse(line);
  return parsed && typeof parsed === 'object' && 'reason' in parsed ? String(parsed.reason) : '';
}

function provider(snapshot: UsageSnapshot, name: string): ProviderCard {
  const found = snapshot.providers.find((p) => p.name === name);
  if (!found) {
    throw new Error(`provider ${name} not found: ${snapshot.providers.map((p) => p.name).join(', ')}`);
  }
  return found;
}

function makeCollector(options: {
  home: string;
  state: string;
  now: {value: number};
  fetchImpl?: FakeFetch;
  rpcClient?: FakeRpc;
  runOmpCommand?: RunOmpCommand;
  loadOmpModels?: () => Promise<unknown>;
  log?: string[];
  timeoutMs?: number;
  ttlMs?: number;
  graceMs?: number;
  usagePushStore?: UsagePushStore;
}) {
  return createUsageCollector({
    rpcClient: options.rpcClient,
    homeDir: options.home,
    stateDir: options.state,
    platform: 'linux',
    xdgConfigHome: join(options.home, '.config'),
    fetchImpl: options.fetchImpl,
    now: () => options.now.value,
    hostName: 'work-laptop',
    log: (line: string) => options.log?.push(line),
    ...(options.runOmpCommand ? {runOmpCommand: options.runOmpCommand} : {}),
    ...(options.loadOmpModels ? {loadOmpModels: options.loadOmpModels} : {}),
    ...(options.timeoutMs != null ? {timeoutMs: options.timeoutMs} : {}),
    ...(options.ttlMs != null ? {ttlMs: options.ttlMs} : {}),
    ...(options.graceMs != null ? {graceMs: options.graceMs} : {}),
    ...(options.usagePushStore ? {usagePushStore: options.usagePushStore} : {}),
  }) as unknown as (options?: {fresh?: boolean}) => Promise<UsageSnapshot>;
}

async function waitForIdle(collect: () => Promise<UsageSnapshot>, attempts = 20) {
  for (let i = 0; i < attempts; i += 1) {
    const snapshot = await collect();
    if (!snapshot.pending) return snapshot;
  }
  throw new Error('collector did not become idle');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, {recursive: true, force: true});
  }
});

describe('Usage collector keeping previous numbers and refreshing in the background', () => {
  it('shows other cards within a second when one service is slow, keeps the slow card previous until refreshed', async () => {
    const {home, state} = tempHome();
    writePiAuth(home, {
      openkodo: {type: 'api_key', key: 'ok-secret'},
      ollama: {type: 'api_key', key: 'ollama-secret'},
    });
    const now = {value: 1_800_000_000_000};
    let phase: 'seed' | 'slow' = 'seed';
    let slowStarted = false;
    let releaseSlow: (() => void) | null = null;
    let openKodoPct = 20;
    let ollamaUsedUsd = 5;
    const fetchImpl: FakeFetch = async (input) => {
      const url = String(input);
      if (url.includes('openkodo.ai')) {
        if (phase === 'slow') {
          slowStarted = true;
          await new Promise<void>((resolve) => {
            releaseSlow = resolve;
          });
        }
        return jsonResponse({
          plan: 'Pro',
          window_5h_used_pct: openKodoPct,
          resets_5h_at: '2026-12-28T00:00:00Z',
        });
      }
      if (url.includes('ollama.com')) {
        return jsonResponse({totals: {usage_usd: ollamaUsedUsd}, buckets: []});
      }
      throw new Error(`unexpected URL ${url}`);
    };
    const logs: string[] = [];
    const collect = makeCollector({home, state, now, fetchImpl, log: logs});

    const seeded = await collect();
    expect(seeded.pending).toBe(false);
    expect(provider(seeded, 'OpenKodo').windows[0]!.usedPercent).toBe(20);
    expect(provider(seeded, 'Ollama Cloud').windows[0]!.label).toBe('7d spend ($5.00)');
    const oldUpdatedAt = provider(seeded, 'OpenKodo').updatedAt;

    now.value += 10 * 60_000;
    openKodoPct = 80;
    ollamaUsedUsd = 12;
    phase = 'slow';

    const startedAt = Date.now();
    const slowSnapshot = await collect();
    const elapsed = Date.now() - startedAt;
    expect(elapsed).toBeLessThan(1000);
    expect(slowStarted).toBe(true);
    expect(slowSnapshot.pending).toBe(true);
    expect(provider(slowSnapshot, 'OpenKodo').windows[0]!.usedPercent).toBe(20);
    expect(provider(slowSnapshot, 'OpenKodo').updatedAt).toBe(oldUpdatedAt);
    expect(provider(slowSnapshot, 'OpenKodo').error).toBeNull();
    expect(provider(slowSnapshot, 'Ollama Cloud').windows[0]!.label).toBe('7d spend ($12.00)');

    releaseSlow!();
    const updated = await waitForIdle(collect);
    expect(updated.pending).toBe(false);
    expect(provider(updated, 'OpenKodo').windows[0]!.usedPercent).toBe(80);
    expect(provider(updated, 'Ollama Cloud').windows[0]!.label).toBe('7d spend ($12.00)');
    expect(provider(updated, 'OpenKodo').updatedAt).toBe(now.value);
    expect(logs.some((line) => logReason(line) === 'ok')).toBe(true);
  });

  it('manual refresh returns other cards fresh before the deadline while waiting for a slow Orca', async () => {
    const {home, state} = tempHome();
    writePiAuth(home, {openkodo: {type: 'api_key', key: 'ok-secret'}});
    const now = {value: 1_800_000_000_000};
    let openKodoPct = 20;
    const fetchImpl: FakeFetch = async (input) => {
      const url = String(input);
      if (url.includes('openkodo.ai')) {
        return jsonResponse({
          plan: 'Pro',
          window_5h_used_pct: openKodoPct,
          resets_5h_at: '2026-12-28T00:00:00Z',
        });
      }
      throw new Error(`unexpected URL ${url}`);
    };
    const rpcClient: FakeRpc = {
      fetchOrcaUsage: async () => [
        {
          id: 'orca-claude-local',
          name: 'Claude',
          source: 'orca',
          hostName: 'Local',
          windows: [
            {id: '5h', label: '5h window', usedPercent: 10, resetsAt: null, windowMinutes: 300},
          ],
          updatedAt: now.value,
        },
      ],
    };
    const collect = makeCollector({home, state, now, fetchImpl, rpcClient});
    const seeded = await waitForIdle(collect);
    expect(provider(seeded, 'OpenKodo').windows[0]!.usedPercent).toBe(20);
    openKodoPct = 80;
    rpcClient.fetchOrcaUsage = () => new Promise(() => {});
    const startedAt = Date.now();
    const snapshot = await collect({fresh: true});
    expect(Date.now() - startedAt).toBeLessThan(3500);
    expect(provider(snapshot, 'OpenKodo').windows[0]!.usedPercent).toBe(80);
    expect(provider(snapshot, 'Claude').windows[0]!.usedPercent).toBe(10);
  });

  it('determines previous values and UI state for timeout, disconnect, 500, 429, and 401', async () => {
    const {home, state} = tempHome();
    writePiAuth(home, {openkodo: {type: 'api_key', key: 'ok-secret'}});
    const now = {value: 1_700_000_000_000};
    type Mode = 'ok' | 'timeout' | 'disconnect' | '500' | '429' | '401';
    let mode: Mode = 'ok';
    let calls = 0;
    const fetchImpl: FakeFetch = (_input, init) => {
      calls += 1;
      if (mode === 'ok') {
        return Promise.resolve(jsonResponse({plan: 'Pro', window_5h_used_pct: 25}));
      }
      if (mode === 'timeout') {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('This operation was aborted'), {name: 'AbortError'})),
          );
        });
      }
      if (mode === 'disconnect') return Promise.reject(new TypeError('fetch failed'));
      if (mode === '500') return Promise.resolve(new Response('oops', {status: 500}));
      if (mode === '429') {
        return Promise.resolve(
          jsonResponse({error: 'slow down'}, {status: 429, headers: {'Retry-After': '5'}}),
        );
      }
      return Promise.resolve(new Response('unauthorized', {status: 401}));
    };
    const logs: string[] = [];
    const collect = makeCollector({home, state, now, fetchImpl, timeoutMs: 20, log: logs});

    const seeded = await collect();
    const old = provider(seeded, 'OpenKodo');
    expect(old.windows[0]!.usedPercent).toBe(25);
    expect(old.updatedAt).toBe(now.value);

    const expected: Array<{mode: Mode; error: string | null; retries: number}> = [
      {mode: 'timeout', error: null, retries: 1},
      {mode: 'disconnect', error: null, retries: 1},
      {mode: '500', error: null, retries: 1},
      {mode: '429', error: null, retries: 1},
      {mode: '401', error: 'login', retries: 1},
    ];
    for (const item of expected) {
      mode = item.mode;
      now.value += 300_000;
      const before = calls;
      const snapshot = await collect();
      expect(calls - before).toBe(item.retries);
      const card = provider(snapshot, 'OpenKodo');
      expect(card.windows[0]!.usedPercent).toBe(25);
      expect(card.updatedAt).toBe(old.updatedAt);
      expect(card.error).toBe(item.error);
      expect(snapshot.pending).toBe(false);
      expect(JSON.stringify(snapshot)).not.toContain('This operation was aborted');
      expect(JSON.stringify(snapshot)).not.toContain('fetch failed');
      expect(JSON.stringify(snapshot)).not.toContain('unauthorized');
    }
  });

  it('keeps previous values and timestamps after 30 minutes without data and shows only login, not other states', async () => {
    const {home, state} = tempHome();
    writePiAuth(home, {openkodo: {type: 'api_key', key: 'ok-secret'}});
    const now = {value: 1_710_000_000_000};
    let failing = false;
    const fetchImpl: FakeFetch = async () =>
      failing
        ? new Response('oops', {status: 500})
        : jsonResponse({plan: 'Pro', window_5h_used_pct: 31});
    const collect = makeCollector({home, state, now, fetchImpl});
    const seeded = await collect();
    const old = provider(seeded, 'OpenKodo');
    failing = true;
    now.value += 60_000;
    const recent = await collect();
    expect(provider(recent, 'OpenKodo').error).toBeNull();
    expect(provider(recent, 'OpenKodo').updatedAt).toBe(old.updatedAt);

    now.value = old.updatedAt! + 30 * 60_000 + 1;
    const stale = await collect();
    expect(provider(stale, 'OpenKodo').error).toBeNull();
    expect(provider(stale, 'OpenKodo').windows[0]!.usedPercent).toBe(31);
    expect(provider(stale, 'OpenKodo').updatedAt).toBe(old.updatedAt);
  });

  it('keeps previous values and timestamps across restarts and stores no keys or emails', async () => {
    const {home, state} = tempHome();
    writePiAuth(home, {openkodo: {type: 'api_key', key: 'ok-secret'}});
    const now = {value: 1_820_000_000_000};
    const firstCollect = makeCollector({
      home,
      state,
      now,
      fetchImpl: async () =>
        jsonResponse({plan: 'Pro', window_5h_used_pct: 44, plan_used_pct: 12, period_end: '2027-01-10T00:00:00Z'}),
    });
    const seeded = await firstCollect();
    const old = provider(seeded, 'OpenKodo');
    expect(old.windows[0]!.usedPercent).toBe(44);
    expect(old.updatedAt).toBe(now.value);
    expect(old.plan).toBe('Pro');

    const files = readdirSync(state).filter((name) => name.endsWith('.json'));
    const cacheFiles = files.filter((name) => name.startsWith('usage-') && name !== 'usage-ledger-v1.json');
    expect(cacheFiles.length).toBeGreaterThan(0);
    for (const name of cacheFiles) {
      const filePath = join(state, name);
      expect(statSync(filePath).mode & 0o777).toBe(0o600);
      const text = readFileSync(filePath, 'utf8');
      expect(text).not.toContain('ok-secret');
      expect(text).not.toContain('@example');
    }

    now.value += 10 * 60_000;
    const restarted = makeCollector({
      home,
      state,
      now,
      fetchImpl: async () => new Response('oops', {status: 500}),
    });
    const snapshot = await restarted();
    const card = provider(snapshot, 'OpenKodo');
    expect(card.windows[0]!.usedPercent).toBe(44);
    expect(card.updatedAt).toBe(old.updatedAt);
    expect(card.error).toBeNull();
  });

  it('hides the monthly reset date for annual OpenKodo and shows period_end for monthly', async () => {
    const {home, state} = tempHome();
    writePiAuth(home, {openkodo: {type: 'api_key', key: 'ok-secret'}});
    const now = {value: Date.parse('2026-12-27T22:00:00+09:00')};
    let periodEndMs = now.value + 364 * 86400_000;
    const collect = makeCollector({
      home,
      state,
      now,
      fetchImpl: async () =>
        jsonResponse({
          plan: 'Pro',
          window_5h_used_pct: 1,
          resets_5h_at: new Date(now.value + 3600_000).toISOString(),
          window_7d_used_pct: 2,
          resets_7d_at: new Date(now.value + 86400_000).toISOString(),
          plan_used_pct: 3,
          period_end: new Date(periodEndMs).toISOString(),
        }),
    });
    const annual = await collect();
    const monthlyAnnual = provider(annual, 'OpenKodo').windows.find((w) => w.id === 'monthly');
    expect(monthlyAnnual?.resetsAt).toBeNull();

    periodEndMs = now.value + 20 * 86400_000;
    now.value += 60_000;
    await collect();
    const updated = await waitForIdle(collect);
    const monthly = provider(updated, 'OpenKodo').windows.find((w) => w.id === 'monthly');
    expect(monthly?.resetsAt).toBe(periodEndMs);
  });

  it('keeps Orca cards on failed fetches and does not write other-host numbers or accounts to disk', async () => {
    const {home, state} = tempHome();
    const now = {value: 1_830_000_000_000};
    const claude = {
      id: 'orca-claude-local',
      name: 'Claude',
      source: 'orca',
      hostName: 'Local · work-laptop',
      memoryOnly: true,
      configured: true,
      error: null,
      plan: 'MAX 20x',
      email: 'claude@example.com',
      accountFingerprint: 'fp-secret',
      windows: [{id: '5h', label: '5h window', usedPercent: 18, resetsAt: now.value + 3600_000}],
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
      updatedAt: now.value - 1000,
    };
    const codex = {
      id: 'orca-codex-local',
      name: 'Codex',
      source: 'orca',
      hostName: 'Local',
      configured: true,
      error: null,
      plan: 'PLUS',
      windows: [{id: 'weekly', label: 'Weekly', usedPercent: 42, resetsAt: null}],
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
      updatedAt: now.value - 2000,
    };
    let mode: 'all' | 'partial' | 'throw' = 'all';
    let calls = 0;
    let fetchedAt = now.value - 1000;
    const rpcClient: FakeRpc = {
      fetchOrcaUsage: async () => {
        calls += 1;
        if (mode === 'throw') throw new Error('This operation was aborted');
        if (mode === 'partial') {
          return [
            {
              ...claude,
              updatedAt: fetchedAt,
              windows: [{...claude.windows[0], usedPercent: 28}],
            },
          ];
        }
        return [{...claude}, {...codex}];
      },
    };
    const collect = makeCollector({home, state, now, rpcClient});

    const seeded = await collect();
    expect(provider(seeded, 'Claude').windows[0]!.usedPercent).toBe(18);
    expect(provider(seeded, 'Claude').memoryOnly).toBe(true);
    expect(provider(seeded, 'Codex').windows[0]!.usedPercent).toBe(42);
    expect(JSON.stringify(seeded)).not.toContain('claude@example.com');
    expect(JSON.stringify(seeded)).not.toContain('fp-secret');
    const oldClaudeUpdatedAt = provider(seeded, 'Claude').updatedAt!;

    const cacheTexts = readdirSync(state)
      .filter((name) => name.endsWith('.json'))
      .map((name) => readFileSync(join(state, name), 'utf8'));
    expect(cacheTexts.join('\n')).not.toContain('work-laptop');
    expect(cacheTexts.join('\n')).not.toContain('claude@example.com');
    expect(cacheTexts.join('\n')).not.toContain('fp-secret');
    expect(cacheTexts.join('\n')).not.toContain('MAX 20x');
    expect(cacheTexts.join('\n')).not.toContain('Claude');
    expect(cacheTexts.join('\n')).toContain('Codex');

    mode = 'partial';
    now.value += 60_000;
    fetchedAt = now.value;
    const partial = await collect();
    expect(provider(partial, 'Claude').windows[0]!.usedPercent).toBe(28);
    expect(provider(partial, 'Claude').updatedAt).toBe(now.value);
    expect(provider(partial, 'Codex').windows[0]!.usedPercent).toBe(42);

    mode = 'throw';
    now.value += 60_000;
    const failed = await collect();
    expect(calls).toBe(3);
    expect(provider(failed, 'Claude').windows[0]!.usedPercent).toBe(28);
    expect(provider(failed, 'Claude').updatedAt).toBe(provider(partial, 'Claude').updatedAt);
    expect(provider(failed, 'Codex').windows[0]!.usedPercent).toBe(42);
    expect(provider(failed, 'Claude').error).toBeNull();
    expect(JSON.stringify(failed)).not.toContain('This operation was aborted');

    now.value += 30 * 60_000 + 1;
    const stale = await collect();
    expect(provider(stale, 'Claude').error).toBeNull();
    expect(provider(stale, 'Claude').windows[0]!.usedPercent).toBe(28);
    expect(provider(stale, 'Codex').error).toBeNull();
  });

  it('drops a stale duplicate card after the same account merges across hosts', async () => {
    const {home, state} = tempHome();
    const now = {value: 1_830_000_000_000};
    const windows = (usedPercent: number) => [
      {
        id: 'gemini-weekly',
        label: 'Weekly',
        usedPercent,
        resetsAt: now.value + 7 * 86_400_000,
        windowMinutes: 10080,
      },
    ];
    const local = {
      id: 'orca-antigravity-local',
      name: 'Antigravity',
      source: 'orca',
      hostName: 'Local',
      configured: true,
      error: null,
      plan: null,
      accountFingerprint: 'fp-same-account',
      windows: windows(48),
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
      updatedAt: now.value,
    };
    const remote = {
      ...local,
      id: 'orca-antigravity-laptop',
      hostName: 'work-laptop',
      memoryOnly: true,
      windows: windows(47),
    };
    let phase = 0;
    const rpcClient: FakeRpc = {
      fetchOrcaUsage: async () => {
        if (phase === 0) {
          phase = 1;
          return [local, remote];
        }
        return [{...local, hostName: 'Local · work-laptop', memoryOnly: true}];
      },
    };
    const collect = makeCollector({home, state, now, rpcClient});

    const first = await collect();
    expect(
      first.providers
        .filter((p) => p.name === 'Antigravity')
        .map((p) => `${p.hostName}:${p.windows[0]!.usedPercent}`),
    ).toEqual(['Local:48', 'work-laptop:47']);

    now.value += 60_000;
    const second = await collect();
    const cards = second.providers.filter((p) => p.name === 'Antigravity');
    expect(cards.map((p) => p.hostName)).toEqual(['Local · work-laptop']);
    expect(JSON.stringify(second)).not.toContain('fp-same-account');

    const cacheTexts = readdirSync(state)
      .filter((name) => name.endsWith('.json'))
      .map((name) => readFileSync(join(state, name), 'utf8'));
    expect(cacheTexts.join('\n')).not.toContain('fp-same-account');
  });

  it('drops a stale card when the fingerprint changes and a fresh card covers its host', async () => {
    const {home, state} = tempHome();
    const now = {value: 1_830_000_000_000};
    const windows = (usedPercent: number) => [
      {
        id: 'gemini-weekly',
        label: 'Weekly',
        usedPercent,
        resetsAt: now.value + 7 * 86_400_000,
        windowMinutes: 10080,
      },
    ];
    const local = {
      id: 'orca-antigravity-local',
      name: 'Antigravity',
      source: 'orca',
      hostName: 'Local',
      configured: true,
      error: null,
      plan: null,
      accountFingerprint: 'fp-host-local',
      windows: windows(48),
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
      updatedAt: now.value,
    };
    const remote = {
      ...local,
      id: 'orca-antigravity-laptop',
      hostName: 'work-laptop',
      memoryOnly: true,
      accountFingerprint: 'fp-host-remote',
      windows: windows(47),
    };
    let phase = 0;
    const rpcClient: FakeRpc = {
      fetchOrcaUsage: async () => {
        if (phase === 0) {
          phase = 1;
          return [local, remote];
        }
        return [
          {
            ...local,
            hostName: 'Local · work-laptop',
            memoryOnly: true,
            accountFingerprint: 'fp-shared-email',
          },
        ];
      },
    };
    const collect = makeCollector({home, state, now, rpcClient});

    const first = await collect();
    expect(
      first.providers.filter((p) => p.name === 'Antigravity').map((p) => p.hostName),
    ).toEqual(['Local', 'work-laptop']);

    now.value += 60_000;
    const second = await collect();
    const cards = second.providers.filter((p) => p.name === 'Antigravity');
    expect(cards.map((p) => p.hostName)).toEqual(['Local · work-laptop']);
  });
});

describe('Codex window lengths and names', () => {
  it('names the Codex 30-day window from local window_minutes and does not use Orca 300 minutes', async () => {
    const {home, state} = tempHome();
    const now = {value: Date.parse('2026-12-27T12:00:00.000Z')};
    const resetsAt = now.value + 84 * 60_000;
    writeCodexRecord(
      home,
      now.value,
      {used_percent: 73, window_minutes: 43200, resets_at: Math.floor(resetsAt / 1000)},
      null,
    );
    const rpcClient: FakeRpc = {
      fetchOrcaUsage: async () => [
        {
          id: 'orca-codex-local',
          name: 'Codex',
          source: 'orca',
          hostName: 'work-laptop',
          configured: true,
          error: null,
          plan: 'FREE',
          windows: [
            {
              id: '5h',
              label: '5h window',
              usedPercent: 73,
              resetsAt,
              windowMinutes: 300,
            },
          ],
          creditsRemainingUsd: null,
          creditsLimitUsd: null,
          updatedAt: now.value,
        },
      ],
    };
    const collect = makeCollector({home, state, now, rpcClient});
    const snapshot = await waitForIdle(collect);
    const card = provider(snapshot, 'Codex');
    expect(card.windows).toHaveLength(1);
    expect(card.windows[0]!.label).toBe('30d window');
    expect(card.windows[0]!.windowMinutes).toBe(43200);
    expect(card.windows[0]!.usedPercent).toBe(73);
  });

  it('omits length when Codex records are unavailable and takes other provider lengths from Orca', async () => {
    const {home, state} = tempHome();
    const now = {value: Date.parse('2026-12-27T12:00:00.000Z')};
    const resetsAt = now.value + 84 * 60_000;
    const rpcClient: FakeRpc = {
      fetchOrcaUsage: async () => [
        {
          id: 'orca-codex-local',
          name: 'Codex',
          source: 'orca',
          hostName: 'work-laptop',
          configured: true,
          error: null,
          plan: 'FREE',
          windows: [
            {
              id: '5h',
              label: '5h window',
              usedPercent: 73,
              resetsAt,
              windowMinutes: 300,
            },
          ],
          creditsRemainingUsd: null,
          creditsLimitUsd: null,
          updatedAt: now.value,
        },
        {
          id: 'orca-claude-local',
          name: 'Claude',
          source: 'orca',
          hostName: 'work-laptop',
          configured: true,
          error: null,
          plan: 'MAX',
          windows: [
            {
              id: '5h',
              label: '5h window',
              usedPercent: 87,
              resetsAt,
              windowMinutes: 300,
            },
          ],
          creditsRemainingUsd: null,
          creditsLimitUsd: null,
          updatedAt: now.value,
        },
      ],
    };
    const collect = makeCollector({home, state, now, rpcClient});
    const snapshot = await waitForIdle(collect);
    expect(provider(snapshot, 'Codex').windows[0]!.windowMinutes ?? null).toBeNull();
    expect(provider(snapshot, 'Claude').windows[0]!.windowMinutes).toBe(300);
  });

  it('passes 10080 minutes when adding the Codex weekly window from records', async () => {
    const {home, state} = tempHome();
    const now = {value: Date.parse('2026-12-27T12:00:00.000Z')};
    const resetsAt = now.value + 84 * 60_000;
    writeCodexRecord(
      home,
      now.value,
      {used_percent: 73, window_minutes: 43200, resets_at: Math.floor(resetsAt / 1000)},
      {used_percent: 42, window_minutes: 10080, resets_at: Math.floor(resetsAt / 1000)},
    );
    const rpcClient: FakeRpc = {
      fetchOrcaUsage: async () => [
        {
          id: 'orca-codex-local',
          name: 'Codex',
          source: 'orca',
          hostName: 'work-laptop',
          configured: true,
          error: null,
          plan: 'FREE',
          windows: [
            {
              id: '5h',
              label: '5h window',
              usedPercent: 73,
              resetsAt,
              windowMinutes: 300,
            },
          ],
          creditsRemainingUsd: null,
          creditsLimitUsd: null,
          updatedAt: now.value,
        },
      ],
    };
    const collect = makeCollector({home, state, now, rpcClient});
    const snapshot = await waitForIdle(collect);
    const windows = provider(snapshot, 'Codex').windows;
    const weekly = windows.find((w) => w.id === 'weekly');
    expect(weekly).toMatchObject({
      label: 'Weekly',
      usedPercent: 42,
      windowMinutes: 10080,
    });
    expect(windows.find((w) => w.id === '5h')).toMatchObject({
      label: '30d window',
      windowMinutes: 43200,
    });
  });
});

const OMP_SECRETS = [
  'owner-secret@example.com',
  'acct-secret-account',
  'wrk-secret-workspace',
  'claude-secret@example.com',
  'acct-claude-secret',
  'codex-secret@example.com',
  'acct-codex-secret',
];

function ompPassFixture(overrides: {used5h?: number} = {}) {
  const used5h = overrides.used5h ?? 0.5849;
  return {
    generatedAt: 1798400258967,
    reports: [
      {
        provider: 'stencil',
        fetchedAt: 1798400059939,
        limits: [
          {
            id: 'stencil:5h',
            label: 'omp pass',
            scope: {provider: 'stencil', windowId: '5h', shared: true},
            window: {id: '5h', label: '5 Hour', durationMs: 18_000_000, resetsAt: 1798405762000},
            amount: {
              used: 58.49,
              limit: 100,
              remaining: 41.51,
              usedFraction: used5h,
              remainingFraction: 1 - used5h,
              unit: 'percent',
            },
            status: 'ok',
          },
          {
            id: 'stencil:7d',
            label: 'omp pass',
            scope: {provider: 'stencil', windowId: '7d', shared: true},
            window: {id: '7d', label: 'Weekly', durationMs: 604_800_000, resetsAt: 1798878925000},
            amount: {
              used: 36.06,
              limit: 100,
              remaining: 63.94,
              usedFraction: 0.3606,
              remainingFraction: 0.6394,
              unit: 'percent',
            },
            status: 'ok',
          },
        ],
        resetCredits: {availableCount: 0, redeemableCount: 0, credits: []},
        metadata: {
          endpoint: 'https://cloud.stencil.so/v1/usage',
          etag: 'W/"test"',
          pollAfterMs: 15000,
          workspaceId: 'wrk-secret-workspace',
          subscriptionPlan: 'Core',
          planStatus: 'active',
          accountId: 'acct-secret-account',
          email: 'owner-secret@example.com',
          credentialId: 2,
        },
      },
      {
        provider: 'anthropic',
        fetchedAt: 1798400059900,
        limits: [
          {
            id: 'anthropic:5h',
            label: 'Claude 5 Hour',
            scope: {provider: 'anthropic', windowId: '5h'},
            window: {id: '5h', label: 'Claude 5 Hour', durationMs: 18_000_000, resetsAt: 1798406000000},
            amount: {used: 25, limit: 100, usedFraction: 0.25, remainingFraction: 0.75, unit: 'percent'},
            status: 'ok',
          },
        ],
        metadata: {
          subscriptionPlan: 'Max 20x',
          email: 'claude-secret@example.com',
          accountId: 'acct-claude-secret',
        },
      },
    ],
    accountsWithoutUsage: [
      {provider: 'openai-codex', email: 'codex-secret@example.com', accountId: 'acct-codex-secret'},
    ],
    disabledCredentials: [],
    capacity: {},
  };
}

function touchOmpAgentDb(home: string) {
  mkdirSync(join(home, '.omp', 'agent'), {recursive: true});
  writeFileSync(join(home, '.omp', 'agent', 'agent.db'), '');
}

describe('omp remaining quota (Oh My Pi Pass)', () => {
  it('returns omp pass and non-duplicate provider windows without identifiers in responses or storage', async () => {
    const {home, state} = tempHome();
    touchOmpAgentDb(home);
    const now = {value: Date.parse('2026-12-27T12:00:00.000Z')};
    const calls: Array<{args: string[]; homeDir?: string}> = [];
    const runOmpCommand: RunOmpCommand = async (args, options) => {
      calls.push({args, homeDir: options.homeDir});
      return JSON.stringify(ompPassFixture());
    };
    const collect = makeCollector({home, state, now, runOmpCommand});
    const snapshot = await waitForIdle(collect);

    expect(calls).toEqual([{args: ['usage', '--json', '--redact'], homeDir: home}]);
    const pass = provider(snapshot, 'Oh My Pi Pass');
    expect(pass).toMatchObject({
      id: 'omp-stencil-work-laptop',
      hostName: 'work-laptop',
      plan: 'Core',
      error: null,
      windows: [
        {
          id: '5h',
          label: '5h window',
          usedPercent: 58.5,
          resetsAt: 1798405762000,
          windowMinutes: 300,
        },
        {
          id: '7d',
          label: 'Weekly',
          usedPercent: 36.1,
          resetsAt: 1798878925000,
          windowMinutes: 10080,
        },
      ],
    });
    const claude = provider(snapshot, 'Claude');
    expect(claude).toMatchObject({
      id: 'omp-anthropic-work-laptop',
      plan: 'Max 20x',
      windows: [
        {
          id: '5h',
          label: '5h window',
          usedPercent: 25,
          resetsAt: 1798406000000,
          windowMinutes: 300,
        },
      ],
    });

    const snapshotText = JSON.stringify(snapshot);
    const cacheText = readdirSync(state)
      .filter((name) => name.endsWith('.json'))
      .map((name) => readFileSync(join(state, name), 'utf8'))
      .join('\n');
    expect(cacheText).toContain('Oh My Pi Pass');
    for (const secret of OMP_SECRETS) {
      expect(snapshotText, secret).not.toContain(secret);
      expect(cacheText, secret).not.toContain(secret);
    }
  });

  it('adds per-window device spend accumulated from local omp records', async () => {
    const {home, state} = tempHome();
    touchOmpAgentDb(home);
    const now = {value: Date.parse('2026-12-28T12:00:00.000Z')};
    const payload = ompPassFixture();
    payload.reports[0]!.limits[0]!.window.resetsAt = now.value + 3600_000;
    payload.reports[0]!.limits[1]!.window.resetsAt = now.value + 2 * 86400_000;
    const turn = (id: string, epochMs: number, total: number) => ({
      type: 'message',
      id,
      timestamp: new Date(epochMs).toISOString(),
      message: {
        role: 'assistant',
        provider: 'stencil',
        model: 'deepseek/deepseek-v4.1-flash',
        usage: {input: 1, output: 1, cacheRead: 0, cacheWrite: 0, cost: {total}},
        stopReason: 'stop',
      },
    });
    const sessionFile = join(home, '.omp', 'agent', 'sessions', 'proj', 's.jsonl');
    mkdirSync(join(home, '.omp', 'agent', 'sessions', 'proj'), {recursive: true});
    writeFileSync(
      sessionFile,
      `${[
        turn('s1', now.value - 3600_000, 2),
        turn('s2', now.value - 3 * 3600_000, 1),
        turn('s3', now.value - 2 * 86400_000, 0.5),
        turn('s4', now.value - 9 * 86400_000, 9),
      ]
        .map((line) => JSON.stringify(line))
        .join('\n')}\n`,
    );
    const stamp = new Date(now.value - 60_000);
    utimesSync(sessionFile, stamp, stamp);
    const runOmpCommand: RunOmpCommand = async () => JSON.stringify(payload);
    const collect = makeCollector({
      home,
      state,
      now,
      runOmpCommand,
      loadOmpModels: async () => ({models: []}),
    });
    let snapshot = await waitForIdle(collect);
    for (let i = 0; i < 50 && snapshot.indexing; i += 1) {
      await new Promise((r) => setTimeout(r, 10));
      snapshot = await waitForIdle(collect);
    }
    expect(snapshot.indexing).toBe(false);
    const pass = provider(snapshot, 'Oh My Pi Pass');
    expect(pass.windows.find((w) => w.id === '5h')?.localCostUsd).toBe(3);
    expect(pass.windows.find((w) => w.id === '7d')?.localCostUsd).toBe(3.5);
  });

  it('does not call omp and adds nothing when omp is not installed', async () => {
    const {home, state} = tempHome();
    const now = {value: Date.parse('2026-12-27T12:00:00.000Z')};
    let called = 0;
    const runOmpCommand: RunOmpCommand = async () => {
      called += 1;
      return JSON.stringify(ompPassFixture());
    };
    const collect = makeCollector({home, state, now, runOmpCommand});
    const snapshot = await waitForIdle(collect);
    expect(called).toBe(0);
    expect(snapshot.providers).toEqual([]);
  });

  it('does not duplicate an omp provider whose name Orca already returned', async () => {
    const {home, state} = tempHome();
    touchOmpAgentDb(home);
    const now = {value: Date.parse('2026-12-27T12:00:00.000Z')};
    const rpcClient: FakeRpc = {
      fetchOrcaUsage: async () => [
        {
          id: 'orca-claude-local',
          name: 'Claude',
          source: 'orca',
          hostName: 'Local',
          configured: true,
          error: null,
          plan: 'MAX 20x',
          windows: [{id: '5h', label: '5h window', usedPercent: 18, resetsAt: now.value + 3600_000}],
          creditsRemainingUsd: null,
          creditsLimitUsd: null,
          updatedAt: now.value,
        },
      ],
    };
    const runOmpCommand: RunOmpCommand = async () => JSON.stringify(ompPassFixture());
    const collect = makeCollector({home, state, now, rpcClient, runOmpCommand});
    const snapshot = await waitForIdle(collect);
    expect(snapshot.providers.filter((p) => p.name === 'Claude')).toHaveLength(1);
    expect(provider(snapshot, 'Claude').windows[0]!.usedPercent).toBe(18);
    expect(provider(snapshot, 'Oh My Pi Pass').windows[0]!.usedPercent).toBe(58.5);
  });

  it('matches omp provider ids to the same display names as existing cards', async () => {
    const {home, state} = tempHome();
    touchOmpAgentDb(home);
    const now = {value: Date.parse('2026-12-27T12:00:00.000Z')};
    const report = (provider: string) => ({
      provider,
      fetchedAt: 1798400059900,
      limits: [
        {
          id: `${provider}:5h`,
          scope: {provider, windowId: '5h'},
          window: {id: '5h', label: '5 Hour', durationMs: 18_000_000},
          amount: {usedFraction: 0.5},
          status: 'ok',
        },
      ],
      metadata: {},
    });
    const runOmpCommand: RunOmpCommand = async () =>
      JSON.stringify({
        reports: [
          report('commandcode'),
          report('cursor'),
          report('github-copilot'),
          report('xai-oauth'),
          report('xai'),
        ],
      });
    const collect = makeCollector({home, state, now, runOmpCommand});
    const snapshot = await waitForIdle(collect);
    expect(snapshot.providers.map((p) => p.name).sort()).toEqual([
      'Command Code',
      'Cursor',
      'GitHub Copilot',
      'Grok',
    ]);
    expect(snapshot.providers.filter((p) => p.name === 'Grok')).toHaveLength(1);
  });

  it('shows other cards immediately with a slow omp, keeps previous values, updates later, and survives restart', async () => {
    const {home, state} = tempHome();
    touchOmpAgentDb(home);
    const now = {value: Date.parse('2026-12-27T12:00:00.000Z')};
    const rpcClient: FakeRpc = {
      fetchOrcaUsage: async () => [
        {
          id: 'orca-claude-local',
          name: 'Claude',
          source: 'orca',
          hostName: 'Local',
          configured: true,
          error: null,
          plan: 'MAX 20x',
          windows: [{id: '5h', label: '5h window', usedPercent: 18, resetsAt: now.value + 3600_000}],
          creditsRemainingUsd: null,
          creditsLimitUsd: null,
          updatedAt: now.value,
        },
      ],
    };
    let phase: 'seed' | 'slow' | 'fail' = 'seed';
    let releaseSlow: (() => void) | null = null;
    const runOmpCommand: RunOmpCommand = async () => {
      if (phase === 'slow') {
        await new Promise<void>((resolve) => {
          releaseSlow = resolve;
        });
        return JSON.stringify(ompPassFixture({used5h: 0.7}));
      }
      if (phase === 'fail') throw new Error('omp failed');
      return JSON.stringify(ompPassFixture());
    };
    const collect = makeCollector({home, state, now, rpcClient, runOmpCommand});
    const seeded = await waitForIdle(collect);
    expect(provider(seeded, 'Oh My Pi Pass').windows[0]!.usedPercent).toBe(58.5);
    const oldUpdatedAt = provider(seeded, 'Oh My Pi Pass').updatedAt;

    now.value += 10 * 60_000;
    phase = 'slow';
    const startedAt = Date.now();
    const slow = await collect();
    expect(Date.now() - startedAt).toBeLessThan(1000);
    expect(slow.pending).toBe(true);
    expect(provider(slow, 'Oh My Pi Pass').windows[0]!.usedPercent).toBe(58.5);
    expect(provider(slow, 'Oh My Pi Pass').updatedAt).toBe(oldUpdatedAt);
    expect(provider(slow, 'Claude').windows[0]!.usedPercent).toBe(18);

    releaseSlow!();
    const updated = await waitForIdle(collect);
    expect(updated.pending).toBe(false);
    expect(provider(updated, 'Oh My Pi Pass').windows[0]!.usedPercent).toBe(70);
    expect(provider(updated, 'Oh My Pi Pass').updatedAt).toBe(now.value);

    phase = 'fail';
    now.value += 60_000;
    const failed = await waitForIdle(collect);
    expect(provider(failed, 'Oh My Pi Pass').windows[0]!.usedPercent).toBe(70);
    expect(provider(failed, 'Oh My Pi Pass').updatedAt).toBe(now.value - 60_000);
    expect(provider(failed, 'Oh My Pi Pass').error).toBeNull();

    const restarted = makeCollector({home, state, now, rpcClient, runOmpCommand});
    const afterRestart = await waitForIdle(restarted);
    expect(provider(afterRestart, 'Oh My Pi Pass').windows[0]!.usedPercent).toBe(70);
  });

  it('shows pushed Oh My Pi Pass cards from two devices, keeps stale numbers, and drops them after 6 hours', async () => {
    const {home, state} = tempHome();
    const now = {value: Date.parse('2026-12-29T00:00:00.000Z')};
    const t0 = now.value;
    const pushStore = createUsagePushStore({now: () => now.value});
    const windows = (usedPercent: number, localCostUsd: number) => [
      {
        id: '5h',
        label: '5h window',
        usedPercent,
        resetsAt: t0 + 3600_000,
        windowMinutes: 300,
        localCostUsd,
      },
    ];
    pushStore.put({label: 'Atlas', windows: windows(58.5, 12.34)});
    pushStore.put({label: 'Scout', windows: windows(36.1, 2.5)});
    const collect = makeCollector({home, state, now, usagePushStore: pushStore});

    const first = await waitForIdle(collect);
    const cards = first.providers.filter((p) => p.name === 'Oh My Pi Pass');
    expect(
      cards.map((p) => ({
        host: p.hostName,
        pct: p.windows[0]!.usedPercent,
        cost: p.windows[0]!.localCostUsd,
        memoryOnly: p.memoryOnly,
        updatedAt: p.updatedAt,
      })),
    ).toEqual([
      {host: 'Atlas', pct: 58.5, cost: 12.34, memoryOnly: true, updatedAt: t0},
      {host: 'Scout', pct: 36.1, cost: 2.5, memoryOnly: true, updatedAt: t0},
    ]);

    const stateText = readdirSync(state)
      .filter((name) => name.endsWith('.json'))
      .map((name) => readFileSync(join(state, name), 'utf8'))
      .join('\n');
    expect(stateText).not.toContain('Atlas');
    expect(stateText).not.toContain('Scout');
    expect(stateText).not.toContain('12.34');
    expect(stateText).not.toContain('58.5');

    now.value = t0 + 30 * 60_000;
    const stale = await waitForIdle(collect);
    const staleCards = stale.providers.filter((p) => p.name === 'Oh My Pi Pass');
    expect(staleCards.map((p) => p.hostName)).toEqual(['Atlas', 'Scout']);
    expect(staleCards[0]!.windows[0]!.usedPercent).toBe(58.5);
    expect(staleCards[0]!.updatedAt).toBe(t0);

    now.value = t0 + 31 * 60_000;
    pushStore.put({label: 'Scout', windows: windows(40, 3)});
    now.value = t0 + 6 * 60 * 60_000 + 1;
    const expired = await waitForIdle(collect);
    const remaining = expired.providers.filter((p) => p.name === 'Oh My Pi Pass');
    expect(remaining.map((p) => p.hostName)).toEqual(['Scout']);
    expect(remaining[0]!.windows[0]!.usedPercent).toBe(40);
  });

  it('shows the local card and a pushed card together without duplicating the same device', async () => {
    const {home, state} = tempHome();
    touchOmpAgentDb(home);
    const now = {value: Date.parse('2026-12-29T00:00:00.000Z')};
    const pushStore = createUsagePushStore({now: () => now.value});
    const windows = (usedPercent: number) => [
      {id: '5h', label: '5h window', usedPercent, resetsAt: now.value + 3600_000, windowMinutes: 300},
    ];
    pushStore.put({label: 'Scout', windows: windows(42)});
    pushStore.put({label: 'work-laptop', windows: windows(99)});
    const runOmpCommand: RunOmpCommand = async () => JSON.stringify(ompPassFixture());
    const collect = makeCollector({home, state, now, runOmpCommand, usagePushStore: pushStore});
    const snapshot = await waitForIdle(collect);
    const cards = snapshot.providers.filter((p) => p.name === 'Oh My Pi Pass');
    expect(cards.map((p) => p.hostName)).toEqual(['work-laptop', 'Scout']);
    expect(cards[0]!.memoryOnly).toBeUndefined();
    expect(cards[1]!.memoryOnly).toBe(true);
    expect(cards[0]!.windows[0]!.usedPercent).toBe(58.5);
    expect(cards[1]!.windows[0]!.usedPercent).toBe(42);
  });

  it('builds a push payload with only numbers and device label plus per-window device cost', async () => {
    const {home, state} = tempHome();
    touchOmpAgentDb(home);
    const now = Date.parse('2026-12-28T12:00:00.000Z');
    const payload = ompPassFixture();
    payload.reports[0]!.limits[0]!.window.resetsAt = now + 3600_000;
    payload.reports[0]!.limits[1]!.window.resetsAt = now + 2 * 86400_000;
    const turn = (id: string, epochMs: number, total: number) => ({
      type: 'message',
      id,
      timestamp: new Date(epochMs).toISOString(),
      message: {
        role: 'assistant',
        provider: 'stencil',
        model: 'deepseek/deepseek-v4.1-flash',
        usage: {input: 1, output: 1, cacheRead: 0, cacheWrite: 0, cost: {total}},
        stopReason: 'stop',
      },
    });
    const sessionFile = join(home, '.omp', 'agent', 'sessions', 'proj', 's.jsonl');
    mkdirSync(join(home, '.omp', 'agent', 'sessions', 'proj'), {recursive: true});
    writeFileSync(
      sessionFile,
      `${[turn('s1', now - 3600_000, 2), turn('s2', now - 2 * 86400_000, 0.5)]
        .map((line) => JSON.stringify(line))
        .join('\n')}\n`,
    );
    const stamp = new Date(now - 60_000);
    utimesSync(sessionFile, stamp, stamp);
    const result = await collectOmpPushPayload({
      label: 'Scout',
      homeDir: home,
      stateDir: state,
      now: () => now,
      timeZone: 'Asia/Tokyo',
      runOmpCommand: async () => JSON.stringify(payload),
      loadOmpModels: async () => ({models: []}),
    });
    expect(result).toEqual({
      label: 'Scout',
      windows: [
        {
          id: '5h',
          label: '5h window',
          usedPercent: 58.5,
          resetsAt: now + 3600_000,
          windowMinutes: 300,
          localCostUsd: 2,
        },
        {
          id: '7d',
          label: 'Weekly',
          usedPercent: 36.1,
          resetsAt: now + 2 * 86400_000,
          windowMinutes: 10080,
          localCostUsd: 2.5,
        },
      ],
    });
    const text = JSON.stringify(result);
    for (const secret of OMP_SECRETS) expect(text).not.toContain(secret);
  });
});

describe('Five-minute usage screen stability (fast, 15s, unreachable, occasional failure)', () => {
  it('refreshes at most once a minute, never shows Updating, and keeps cards, order, and numbers stable', async () => {
    const {home, state} = tempHome();
    writePiAuth(home, {
      openkodo: {type: 'api_key', key: 'ok-secret'},
      'opencode-go': {type: 'api_key', key: 'oc-secret'},
      ollama: {type: 'api_key', key: 'ollama-secret'},
      opendesign: {type: 'api_key', key: 'od-secret'},
    });
    mkdirSync(join(home, '.amr'), {recursive: true});
    writeFileSync(
      join(home, '.amr', 'config.json'),
      JSON.stringify({controlKey: 'od-control', workspaceId: 'ws-1'}),
    );
    const start = 1_800_000_000_000;
    vi.useFakeTimers({now: start});
    window.localStorage.clear();

    const upstream = {openkodo: 0, opencode: 0, ollama: 0, opendesign: 0};
    let okSuccesses = 0;
    let designAttempts = 0;
    const fetchImpl: FakeFetch = async (input, init) => {
      const url = String(input);
      if (url.includes('api.openkodo.ai')) {
        upstream.openkodo += 1;
        okSuccesses += 1;
        return jsonResponse({
          plan: 'Pro',
          window_5h_used_pct: Math.min(95, 10 + okSuccesses * 5),
          resets_5h_at: new Date(Date.now() + 3 * 3600_000).toISOString(),
        });
      }
      if (url.includes('opencode.ai')) {
        upstream.opencode += 1;
        return new Promise((resolve, reject) => {
          const timer = setTimeout(
            () => resolve(jsonResponse({usage: {fiveHour: {used: 1, limit: 10}}})),
            15_000,
          );
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(Object.assign(new Error('This operation was aborted'), {name: 'AbortError'}));
          });
        });
      }
      if (url.includes('ollama.com')) {
        upstream.ollama += 1;
        throw new TypeError('fetch failed');
      }
      if (url.includes('amr-api.open-design.ai')) {
        upstream.opendesign += 1;
        designAttempts += 1;
        if (designAttempts % 3 === 0) {
          return new Response('oops', {status: 500});
        }
        return jsonResponse({
          codingPlan: {
            windows: [
              {
                durationSeconds: 18000,
                usedCredits: Math.min(9, designAttempts),
                limitCredits: 10,
                resetsAt: new Date(Date.now() + 2 * 3600_000).toISOString(),
              },
            ],
          },
          balanceUsd: 90,
        });
      }
      throw new Error(`unexpected URL ${url}`);
    };
    const collect = createUsageCollector({
      homeDir: home,
      stateDir: state,
      platform: 'linux',
      xdgConfigHome: join(home, '.config'),
      fetchImpl,
      now: () => Date.now(),
      hostName: 'work-laptop',
      log: () => {},
    });
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      const snapshot = await collect({fresh: url.includes('fresh=1')});
      return new Response(
        JSON.stringify({
          ok: true,
          updatedAt: Date.now(),
          indexing: Boolean(snapshot.indexing),
          pending: Boolean(snapshot.pending),
          dailyUsage: snapshot.dailyUsage,
          providers: snapshot.providers,
        }),
        {status: 200, headers: {'content-type': 'application/json'}},
      );
    });

    let updatingShown = 0;
    let updatingVisible = false;
    const observer = new MutationObserver(() => {
      const visible = (document.body.textContent ?? '').includes('Updating');
      if (visible && !updatingVisible) updatingShown += 1;
      updatingVisible = visible;
    });
    observer.observe(document.body, {subtree: true, childList: true, characterData: true});

    try {
      await act(async () => {
        render(createElement(UsageView, {isActive: true, onOpenSettings: () => {}}));
      });
      const seen = new Set<string>();
      let previousOrder: string[] = [];
      let disappeared = 0;
      let orderChanges = 0;
      let backwards = 0;
      const maxPct = new Map<string, number>();
      const regressions: string[] = [];

      for (let step = 0; step < 120; step += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(2500);
        });
        const cards = [...document.querySelectorAll<HTMLElement>('article.usage-card')];
        const names = cards.map((card) => card.getAttribute('aria-label') ?? '');
        for (const name of seen) {
          if (!names.includes(name)) disappeared += 1;
        }
        for (const name of names) seen.add(name);
        if (previousOrder.length > 0 && names.join('|') !== previousOrder.join('|')) {
          orderChanges += 1;
        }
        previousOrder = names;
        for (const card of cards) {
          const name = card.getAttribute('aria-label') ?? '';
          const pctText = card.querySelector('.usage-pct')?.textContent ?? '';
          const match = pctText.match(/(\d+(?:\.\d+)?)%/);
          if (!match) continue;
          const value = Number(match[1]);
          const previousMax = maxPct.get(name);
          if (previousMax !== undefined && value < previousMax - 0.001) {
            backwards += 1;
            if (regressions.length < 6) regressions.push(`${step}:${name}:${value}<${previousMax}`);
          }
          maxPct.set(name, Math.max(previousMax ?? 0, value));
        }
      }

      expect([...seen].sort()).toEqual([
        'Ollama Cloud',
        'OpenCode Go',
        'OpenDesign',
        'OpenKodo',
      ]);
      expect(updatingShown).toBe(0);
      expect(disappeared).toBe(0);
      expect(orderChanges).toBe(0);
      expect(backwards, regressions.join(', ')).toBe(0);
      expect(upstream.openkodo).toBeGreaterThanOrEqual(4);
      expect(upstream.openkodo).toBeLessThanOrEqual(6);
      expect(upstream.opencode).toBeGreaterThanOrEqual(3);
      expect(upstream.opencode).toBeLessThanOrEqual(6);
      expect(upstream.ollama).toBeGreaterThanOrEqual(4);
      expect(upstream.ollama).toBeLessThanOrEqual(10);
      expect(upstream.opendesign).toBeGreaterThanOrEqual(4);
      expect(upstream.opendesign).toBeLessThanOrEqual(8);
    } finally {
      observer.disconnect();
      cleanup();
      vi.clearAllTimers();
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });
});
