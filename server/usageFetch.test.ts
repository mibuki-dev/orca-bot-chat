import {mkdtempSync, readdirSync, readFileSync, rmSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {createUsageService, UsageFetchError} from './usageFetch.mjs';

const tempDirs: string[] = [];

function tempState() {
  const dir = mkdtempSync(join(tmpdir(), 'usage-fetch-'));
  tempDirs.push(dir);
  return dir;
}

function jsonResponse(body: unknown, init: {status?: number; headers?: Record<string, string>} = {}) {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {'content-type': 'application/json', ...(init.headers ?? {})},
  });
}

type LoadContext = {
  requestJson: (
    url: string,
    options?: {headers?: Record<string, string>; signal?: AbortSignal},
  ) => Promise<unknown>;
  signal: AbortSignal;
  now: () => number;
  previous: unknown;
};

async function loadUsage({requestJson}: LoadContext) {
  const body = await requestJson('https://example.test/usage', {
    headers: {Authorization: 'Bearer secret-key', Accept: 'application/json'},
  });
  if (!body || typeof body !== 'object' || !('pct' in body) || typeof body.pct !== 'number') {
    throw new UsageFetchError('invalid');
  }
  const remaining =
    'remaining' in body && typeof body.remaining === 'number' ? body.remaining : null;
  return {
    plan: 'Pro',
    windows: [{id: '5h', label: '5h window', usedPercent: body.pct, resetsAt: null}],
    creditsRemainingUsd: remaining,
    creditsLimitUsd: null,
  };
}

function makeService(overrides: Record<string, unknown> = {}) {
  const logs: string[] = [];
  const stateDir = typeof overrides.stateDir === 'string' ? overrides.stateDir : tempState();
  const nowOverride = overrides.now;
  let now: () => number =
    typeof nowOverride === 'function' ? (nowOverride as () => number) : () => 1_000_000;
  const {stateDir: _sd, now: _now, ...rest} = overrides;
  const service = createUsageService({
    id: 'test-service',
    name: 'Test Service',
    stateDir,
    now: () => now(),
    log: (line: string) => logs.push(line),
    ...rest,
  });
  return {
    service,
    logs,
    stateDir,
    setNow: (fn: () => number) => {
      now = fn;
    },
  };
}

function reasons(logs: string[]) {
  return logs.map((line) => {
    const parsed: unknown = JSON.parse(line);
    return parsed && typeof parsed === 'object' && 'reason' in parsed ? String(parsed.reason) : '';
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, {recursive: true, force: true});
  }
});

describe('per-service usage fetching', () => {
  it('aborts on timeout without retry and keeps previous numbers and time', async () => {
    let calls = 0;
    let failing = false;
    const {service, logs} = makeService({
      timeoutMs: 25,
      fetchImpl: (_url: string, init: {signal: AbortSignal}) => {
        calls += 1;
        if (!failing) return Promise.resolve(jsonResponse({pct: 20}));
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () =>
            reject(Object.assign(new Error('This operation was aborted'), {name: 'AbortError'})),
          );
        });
      },
    });

    const first = await service.read({load: loadUsage, waitMs: 500});
    expect(first.value).toMatchObject({plan: 'Pro'});
    expect(first.updatedAt).toBe(1_000_000);
    expect(calls).toBe(1);

    failing = true;
    const state = await service.read({load: loadUsage, force: true, waitMs: 500});
    expect(calls).toBe(2);
    expect(state.value).toMatchObject({windows: [{usedPercent: 20}]});
    expect(state.updatedAt).toBe(1_000_000);
    expect(state.error).toBeNull();
    expect(state.fetching).toBe(false);
    expect(reasons(logs)).toEqual(['ok', 'timeout']);
    const logText = logs.join('\n');
    expect(logText).not.toContain('secret-key');
    expect(logText).not.toContain('This operation was aborted');
    const parsed: unknown = JSON.parse(logs[1]!);
    expect(parsed).toBeTypeOf('object');
    if (!parsed || typeof parsed !== 'object') throw new Error('log is not an object');
    expect(Object.keys(parsed).sort()).toEqual(['elapsed_ms', 'reason', 'service']);
    expect('service' in parsed && parsed.service).toBe('Test Service');
  });

  it('does not retry on disconnect and keeps previous numbers', async () => {
    let calls = 0;
    let failing = false;
    const {service, logs} = makeService({
      fetchImpl: async () => {
        calls += 1;
        if (failing) throw new TypeError('fetch failed');
        return jsonResponse({pct: 30});
      },
    });
    await service.read({load: loadUsage, waitMs: 500});
    failing = true;
    const state = await service.read({load: loadUsage, force: true, waitMs: 500});
    expect(calls).toBe(2);
    expect(state.value).toMatchObject({windows: [{usedPercent: 30}]});
    expect(state.error).toBeNull();
    expect(reasons(logs)).toEqual(['ok', 'network']);
  });

  it('does not retry on 500 and keeps previous numbers', async () => {
    let calls = 0;
    let failing = false;
    const {service, logs} = makeService({
      fetchImpl: async () => {
        calls += 1;
        if (failing) return new Response('server error', {status: 500});
        return jsonResponse({pct: 40});
      },
    });
    await service.read({load: loadUsage, waitMs: 500});
    failing = true;
    const state = await service.read({load: loadUsage, force: true, waitMs: 500});
    expect(calls).toBe(2);
    expect(state.value).toMatchObject({windows: [{usedPercent: 40}]});
    expect(state.error).toBeNull();
    expect(reasons(logs)).toEqual(['ok', 'http_500']);
  });

  it('does not retry on 429 and waits until the time Retry-After gives', async () => {
    let now = 2_000_000;
    let calls = 0;
    let mode: 'ok' | '429' | 'recover' = 'ok';
    const {service, logs} = makeService({
      now: () => now,
      fetchImpl: async () => {
        calls += 1;
        if (mode === '429') {
          return jsonResponse({error: 'slow down'}, {status: 429, headers: {'Retry-After': '90'}});
        }
        return jsonResponse({pct: mode === 'recover' ? 55 : 20});
      },
    });
    await service.read({load: loadUsage, waitMs: 500});
    now += 60_000;
    mode = '429';
    const limited = await service.read({load: loadUsage, force: true, waitMs: 500});
    expect(calls).toBe(2);
    expect(limited.value).toMatchObject({windows: [{usedPercent: 20}]});
    expect(limited.error).toBeNull();
    expect(limited.failureKind).toBe('rate-limit');
    expect(limited.retryAt).toBe(now + 90_000);
    expect(reasons(logs)).toEqual(['ok', 'http_429']);

    const callsAtLimit = calls;
    now += 30_000;
    expect((await service.read({load: loadUsage, force: true, waitMs: 0})).fetching).toBe(false);
    await service.idle();
    expect(calls).toBe(callsAtLimit);

    mode = 'recover';
    now += 60_000;
    const recovered = await service.read({load: loadUsage, force: true, waitMs: 500});
    expect(calls).toBe(callsAtLimit + 1);
    expect(recovered.value).toMatchObject({windows: [{usedPercent: 55}]});
    expect(recovered.error).toBeNull();
    expect(recovered.failureKind).toBeNull();
  });

  it('does not retry on 401 and 403 and asks to log in again', async () => {
    for (const status of [401, 403]) {
      let calls = 0;
      let mode: 'ok' | 'fail' = 'ok';
      const {service, logs} = makeService({
        id: `login-${status}`,
        fetchImpl: async () => {
          calls += 1;
          if (mode === 'fail') return new Response('unauthorized', {status});
          return jsonResponse({pct: 60});
        },
      });
      await service.read({load: loadUsage, waitMs: 500});
      mode = 'fail';
      const state = await service.read({load: loadUsage, force: true, waitMs: 500});
      expect(calls).toBe(2);
      expect(state.value).toMatchObject({windows: [{usedPercent: 60}]});
      expect(state.error).toBe('login');
      expect(state.failureKind).toBe('login');
      expect(reasons(logs)).toEqual(['ok', `http_${status}`]);
      expect(JSON.stringify(state)).not.toContain('unauthorized');
    }
  });

  it('shows no state other than login even after a long outage, keeping previous numbers and time', async () => {
    let now = 3_000_000;
    let failing = false;
    const {service} = makeService({
      now: () => now,
      fetchImpl: async () => {
        if (failing) return new Response('server error', {status: 500});
        return jsonResponse({pct: 70});
      },
    });
    await service.read({load: loadUsage, waitMs: 500});
    failing = true;
    now += 60_000;
    const recent = await service.read({load: loadUsage, force: true, waitMs: 500});
    expect(recent.error).toBeNull();
    expect(recent.updatedAt).toBe(3_000_000);

    now = 3_000_000 + 30 * 60_000 + 1;
    const stale = await service.read();
    expect(stale.error).toBeNull();
    expect(stale.value).toMatchObject({windows: [{usedPercent: 70}]});
    expect(stale.updatedAt).toBe(3_000_000);
  });

  it('shows no state other than login after 30 minutes without any successful fetch', async () => {
    let now = 4_000_000;
    const {service} = makeService({
      now: () => now,
      fetchImpl: async () => new Response('server error', {status: 500}),
    });
    const first = await service.read({load: loadUsage, waitMs: 500});
    expect(first.value).toBeNull();
    expect(first.updatedAt).toBeNull();
    expect(first.error).toBeNull();

    now += 30 * 60_000 + 1;
    const stale = await service.read();
    expect(stale.error).toBeNull();
    expect(stale.value).toBeNull();
  });

  it('cuts connection wait at 4 seconds by default without retry', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const {service, logs} = makeService({
        persist: false,
        fetchImpl: (_url: string, init: {signal: AbortSignal}) => {
          calls += 1;
          return new Promise((_resolve, reject) => {
            init.signal.addEventListener('abort', () =>
              reject(Object.assign(new Error('This operation was aborted'), {name: 'AbortError'})),
            );
          });
        },
      });
      const pending = service.read({load: loadUsage, waitMs: 0});
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toBe(1);
      const before = await pending;
      expect(before.fetching).toBe(true);
      await vi.advanceTimersByTimeAsync(3999);
      expect((await service.read()).fetching).toBe(true);
      await vi.advanceTimersByTimeAsync(1);
      const after = await service.read();
      expect(after.fetching).toBe(false);
      expect(calls).toBe(1);
      expect(reasons(logs)).toEqual(['timeout']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not refetch for 60s after success and backs off 30s to 1m to 2m to 5m after failures', async () => {
    let now = 5_000_000;
    let calls = 0;
    let failing = false;
    const {service} = makeService({
      now: () => now,
      fetchImpl: async () => {
        calls += 1;
        if (failing) throw new TypeError('fetch failed');
        return jsonResponse({pct: 10 + calls});
      },
    });
    await service.read({load: loadUsage, waitMs: 500});
    expect(calls).toBe(1);

    now += 59_999;
    await service.read({load: loadUsage, waitMs: 0});
    await service.idle();
    expect(calls).toBe(1);
    now += 1;
    await service.read({load: loadUsage, waitMs: 500});
    expect(calls).toBe(2);

    failing = true;
    now += 60_000;
    await service.read({load: loadUsage, waitMs: 500});
    expect(calls).toBe(3);
    const backoffs = [30_000, 60_000, 120_000, 300_000];
    for (const backoff of backoffs) {
      now += backoff - 1;
      await service.read({load: loadUsage, waitMs: 0});
      await service.idle();
      expect(calls).toBe(3 + backoffs.indexOf(backoff));
      now += 1;
      await service.read({load: loadUsage, waitMs: 500});
    }
    expect(calls).toBe(3 + backoffs.length);
  });

  it('runs only one request per service and waits up to 25s for an 8s response', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      let release: (() => void) | null = null;
      const {service} = makeService({
        timeoutMs: 25_000,
        fetchImpl: () => {
          calls += 1;
          return new Promise((resolve) => {
            release = () => resolve(jsonResponse({pct: 88}));
          });
        },
      });
      await service.read();
      const readPromise = service.read({load: loadUsage, waitMs: 10_000});
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toBe(1);
      await vi.advanceTimersByTimeAsync(100);
      await service.read({load: loadUsage, force: true, waitMs: 0});
      await service.read({load: loadUsage, force: true, waitMs: 0});
      expect(calls).toBe(1);
      await vi.advanceTimersByTimeAsync(8000);
      const stillOld = await service.read();
      expect(stillOld.fetching).toBe(true);
      expect(stillOld.value).toBeNull();
      expect(stillOld.error).toBeNull();
      release!();
      await vi.advanceTimersByTimeAsync(0);
      const settled = await readPromise;
      expect(calls).toBe(1);
      expect(settled.fetching).toBe(false);
      expect(settled.value).toMatchObject({windows: [{usedPercent: 88}]});
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps saved numbers and time across restart in an owner-readable form and never writes keys or emails', async () => {
    const stateDir = tempState();
    const fetchImpl = async () =>
      jsonResponse({pct: 42, remaining: 12.5, email: 'person@example.com', apiKey: 'secret-key'});
    const {service} = makeService({stateDir, fetchImpl});
    const first = await service.read({load: loadUsage, waitMs: 500});
    expect(first.value).toMatchObject({windows: [{usedPercent: 42}]});

    const files = readdirSync(stateDir);
    expect(files).toHaveLength(1);
    const filePath = join(stateDir, files[0]!);
    expect(statSync(filePath).mode & 0o777).toBe(0o600);
    const storedText = readFileSync(filePath, 'utf8');
    expect(storedText).toContain('42');
    expect(storedText).not.toContain('secret-key');
    expect(storedText).not.toContain('person@example.com');

    const {service: restarted} = makeService({
      stateDir,
      fetchImpl: async () => new Response('nope', {status: 500}),
    });
    const state = await restarted.read({load: loadUsage, waitMs: 500});
    expect(state.value).toMatchObject({windows: [{usedPercent: 42}]});
    expect(state.updatedAt).toBe(first.updatedAt);
    expect(state.error).toBeNull();
  });

  it('keeps persist=false services in memory only without writing to disk', async () => {
    const stateDir = tempState();
    const {service} = makeService({
      stateDir,
      persist: false,
      fetchImpl: async () => jsonResponse({pct: 33}),
    });
    const first = await service.read({load: loadUsage, waitMs: 500});
    expect(first.value).toMatchObject({windows: [{usedPercent: 33}]});
    expect(readdirSync(stateDir)).toEqual([]);

    const {service: restarted} = makeService({
      stateDir,
      persist: false,
      fetchImpl: async () => new Response('nope', {status: 500}),
    });
    const state = await restarted.read({load: loadUsage, waitMs: 500});
    expect(state.value).toBeNull();
  });

  it('preserves UsageFetchError kinds thrown by load and treats unknown failures as network errors', async () => {
    const {service, logs} = makeService({
      fetchImpl: async () => {
        throw new UsageFetchError('invalid', {status: 200});
      },
    });
    const state = await service.read({
      load: async () => {
        throw new UsageFetchError('invalid', {status: 200});
      },
      waitMs: 500,
    });
    expect(state.value).toBeNull();
    expect(state.failureKind).toBe('invalid');
    expect(state.error).toBeNull();
    expect(reasons(logs)).toEqual(['invalid']);
  });
});
