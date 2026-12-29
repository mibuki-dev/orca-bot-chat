import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {createUsageCollector, fetchOllamaProvider} from './providerUsage.mjs';

const tempDirs: string[] = [];
const originalOpendesignKey = process.env.OPENDESIGN_CONTROL_KEY;

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, {recursive: true, force: true});
  }
  if (originalOpendesignKey === undefined) delete process.env.OPENDESIGN_CONTROL_KEY;
  else process.env.OPENDESIGN_CONTROL_KEY = originalOpendesignKey;
});

function makeHome() {
  const homeDir = mkdtempSync(join(tmpdir(), 'provider-usage-test-'));
  tempDirs.push(homeDir);
  return {homeDir, stateDir: join(homeDir, 'state')};
}

function writeFile(homeDir: string, relPath: string, content: string) {
  const full = join(homeDir, relPath);
  mkdirSync(dirname(full), {recursive: true});
  writeFileSync(full, content);
}

function writeJson(homeDir: string, relPath: string, value: unknown) {
  writeFile(homeDir, relPath, JSON.stringify(value));
}

type FetchCall = {url: string; auth: string | null};

function makeFakeFetch(
  calls: FetchCall[],
  ollamaBuckets: unknown[] = [],
  ollamaTotals = {week: 12, month: 12},
  openCodeBody: unknown = {usage: {fiveHour: {used: 1, limit: 10}}},
) {
  return async (input: unknown, init?: {headers?: Record<string, string>}) => {
    const url = String(input);
    const authHeader =
      init?.headers?.Authorization ?? init?.headers?.authorization ?? null;
    calls.push({url, auth: authHeader});
    let body: unknown = {};
    if (url.includes('api.commandcode.ai/alpha/whoami')) {
      body = {org: {id: 'org-1'}};
    } else if (url.includes('api.commandcode.ai/v1/billing/credits')) {
      body = {credits: {monthlyCredits: 10}, windowLimits: {limited: false}};
    } else if (url.includes('api.commandcode.ai/alpha/billing/subscriptions')) {
      body = {data: {planId: 'individual-pro', currentPeriodEnd: '2027-01-01T00:00:00Z'}};
    } else if (url.includes('api.commandcode.ai/v1/usage/summary')) {
      body = {totalMonthlyCredits: 0};
    } else if (url.includes('api.openkodo.ai')) {
      body = {window_5h_used_pct: 15, window_7d_used_pct: 30, plan_used_pct: 40};
    } else if (url.includes('opencode.ai')) {
      body = openCodeBody;
    } else if (url.includes('ollama.com/api/usage')) {
      const isMonth = url.includes('range=30d');
      body = {
        totals: {usage_usd: isMonth ? ollamaTotals.month : ollamaTotals.week},
        buckets: ollamaBuckets,
      };
    } else if (url.includes('amr-api.open-design.ai/api/v1/workspaces/current')) {
      body = {activeWorkspaceId: 'ws-1'};
    } else if (url.includes('amr-api.open-design.ai')) {
      body = {
        codingPlan: {
          windows: [
            {durationSeconds: 18000, usedCredits: 1, limitCredits: 10, resetsAt: '2026-12-28T00:00:00Z'},
          ],
        },
        balanceUsd: 100,
      };
    }
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: {'content-type': 'application/json'},
    });
  };
}

const ORCA_EMPTY = {fetchOrcaUsage: async () => []};

function makeCollector({
  homeDir,
  stateDir,
  calls,
  ollamaBuckets,
  ollamaTotals,
  openCodeBody,
  nowMs,
  timeZone,
}: {
  homeDir: string;
  stateDir: string;
  calls: FetchCall[];
  ollamaBuckets?: unknown[];
  ollamaTotals?: {week: number; month: number};
  openCodeBody?: unknown;
  nowMs: number;
  timeZone?: string;
}) {
  return createUsageCollector({
    rpcClient: ORCA_EMPTY,
    homeDir,
    stateDir,
    platform: 'linux',
    xdgConfigHome: join(homeDir, '.config'),
    fetchImpl: makeFakeFetch(calls, ollamaBuckets, ollamaTotals, openCodeBody) as never,
    now: () => nowMs,
    hostName: 'work-laptop',
    ...(timeZone ? {timeZone} : {}),
  });
}

describe('Usage collector key loading, destinations, and time zones', () => {
  it('does not query without a controlKey and reports only key presence without unknown amounts or balances', async () => {
    delete process.env.OPENDESIGN_CONTROL_KEY;
    const {homeDir, stateDir} = makeHome();
    writeJson(homeDir, '.pi/agent/auth.json', {
      opendesign: {type: 'api_key', key: 'active-od'},
    });
    const calls: FetchCall[] = [];
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    const collect = makeCollector({homeDir, stateDir, calls, nowMs});
    const snapshot = await collect({fresh: true});

    expect(calls).toHaveLength(0);
    const openDesign = snapshot.providers.find((p: {name: string}) => p.name === 'OpenDesign');
    expect(openDesign).toMatchObject({
      id: 'opendesign-work-laptop',
      hostName: 'work-laptop',
      plan: null,
      note: 'API key configured',
      windows: [],
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
    });
  });

  it('Ollama reports only the spend returned by the service without inventing limits or balances', async () => {
    const {homeDir, stateDir} = makeHome();
    writeJson(homeDir, '.pi/agent/auth.json', {
      ollama: {type: 'api_key', key: 'ollama-key'},
    });
    const calls: FetchCall[] = [];
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    const collect = makeCollector({
      homeDir,
      stateDir,
      calls,
      ollamaTotals: {week: 13.5, month: 15.75},
      nowMs,
    });
    const snapshot = await collect({fresh: true});
    const ollama = snapshot.providers.find((p: {name: string}) => p.name === 'Ollama Cloud');
    expect(ollama).toMatchObject({
      plan: null,
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
    });
    expect(ollama.windows).toEqual([
      {
        id: '7d',
        label: '7d spend ($13.50)',
        usedPercent: null,
        resetsAt: null,
        windowMinutes: null,
      },
      {
        id: 'monthly',
        label: '30d spend ($15.75)',
        usedPercent: null,
        resetsAt: null,
        windowMinutes: null,
      },
    ]);
  });

  it('reads plan and credit limit overrides from usage.json plans without breaking other keys', async () => {
    const {homeDir, stateDir} = makeHome();
    writeJson(homeDir, '.pi/agent/auth.json', {
      opendesign: {type: 'api_key', key: 'active-od'},
    });
    writeJson(homeDir, '.config/orca-bot-chat/usage.json', {
      plans: {OpenDesign: {plan: 'Team', creditsLimitUsd: 250}},
      modelCompanies: {'deepseek-example': 'OpenKodo'},
    });
    delete process.env.OPENDESIGN_CONTROL_KEY;
    const calls: FetchCall[] = [];
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    const collect = makeCollector({homeDir, stateDir, calls, nowMs});
    const snapshot = await collect({fresh: true});

    const openDesign = snapshot.providers.find((p: {name: string}) => p.name === 'OpenDesign');
    expect(openDesign).toMatchObject({
      plan: 'Team',
      creditsLimitUsd: 250,
      note: 'API key configured',
    });
  });

  it('OpenCode Go reads rolling, weekly, and monthly percentages from the service', async () => {
    const {homeDir, stateDir} = makeHome();
    writeJson(homeDir, '.pi/agent/auth.json', {
      'opencode-go': {type: 'api_key', key: 'active-oc'},
    });
    const calls: FetchCall[] = [];
    const nowMs = Date.parse('2026-12-28T04:00:00.000Z');
    const collect = makeCollector({
      homeDir,
      stateDir,
      calls,
      nowMs,
      openCodeBody: {
        usage: {
          rolling: {status: 'ok', percent: 5, resetsAt: '2026-12-28T05:01:49.000Z'},
          weekly: {status: 'ok', percent: 2, resetsAt: '2026-12-29T00:00:00.000Z'},
          monthly: {status: 'ok', percent: 51, resetsAt: '2027-01-01T00:00:14.000Z'},
        },
      },
    });
    const snapshot = (await collect({fresh: true})) as {
      providers: Array<{
        name: string;
        windows: Array<{
          id: string;
          label: string;
          usedPercent: number;
          resetsAt: number | null;
          windowMinutes?: number | null;
        }>;
      }>;
    };
    const oc = snapshot.providers.find((p) => p.name === 'OpenCode Go');
    expect(oc?.windows).toEqual([
      {
        id: 'rolling',
        label: '5h window',
        usedPercent: 5,
        resetsAt: Date.parse('2026-12-28T05:01:49.000Z'),
        windowMinutes: 300,
      },
      {
        id: 'weekly',
        label: 'Weekly',
        usedPercent: 2,
        resetsAt: Date.parse('2026-12-29T00:00:00.000Z'),
        windowMinutes: 10080,
      },
      {
        id: 'monthly',
        label: 'Monthly',
        usedPercent: 51,
        resetsAt: Date.parse('2027-01-01T00:00:14.000Z'),
        windowMinutes: 43200,
      },
    ]);
  });

  it('reads keys from the same files and sends them to the same destinations with the running host name', async () => {
    const {homeDir, stateDir} = makeHome();
    writeJson(homeDir, '.commandcode/auth.json', {apiKey: 'active-cmd'});
    writeJson(homeDir, '.config/openkodo/config.json', {api_key: 'active-ok'});
    writeJson(homeDir, '.pi/agent/auth.json', {
      'opencode-go': {type: 'api_key', key: 'active-oc'},
      opendesign: {type: 'api_key', key: 'active-od'},
      ollama: {type: 'api_key', key: 'active-ollama'},
    });
    writeJson(homeDir, '.amr/config.json', {
      controlKey: 'active-control',
      workspaceId: 'ws-1',
    });
    const calls: FetchCall[] = [];
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    const collect = makeCollector({homeDir, stateDir, calls, nowMs});
    const snapshot = await collect({fresh: true});

    const hosts = [...new Set(calls.map((call) => new URL(call.url).host))].sort();
    expect(hosts).toEqual([
      'amr-api.open-design.ai',
      'api.commandcode.ai',
      'api.openkodo.ai',
      'ollama.com',
      'opencode.ai',
    ]);
    expect(
      calls
        .filter((call) => call.url.includes('api.commandcode.ai'))
        .every((call) => call.auth === 'Bearer active-cmd'),
    ).toBe(true);
    expect(
      calls
        .filter((call) => call.url.includes('api.openkodo.ai'))
        .every((call) => call.auth === 'Bearer active-ok'),
    ).toBe(true);
    expect(
      calls
        .filter((call) => call.url.includes('opencode.ai'))
        .every((call) => call.auth === 'Bearer active-oc'),
    ).toBe(true);
    expect(
      calls
        .filter((call) => call.url.includes('ollama.com'))
        .every((call) => call.auth === 'Bearer active-ollama'),
    ).toBe(true);
    expect(
      calls
        .filter((call) => call.url.includes('amr-api.open-design.ai'))
        .every((call) => call.auth === 'Bearer active-control'),
    ).toBe(true);

    const ids = snapshot.providers.map((p: {id: string}) => p.id).sort();
    expect(ids).toEqual([
      'command-code-work-laptop',
      'ollama-work-laptop',
      'opencode-go-work-laptop',
      'opendesign-work-laptop',
      'openkodo-work-laptop',
    ]);
    expect(
      snapshot.providers.every((p: {hostName?: string}) => p.hostName === 'work-laptop'),
    ).toBe(true);
  });

  it('passes window lengths in minutes and omits them for totals-derived windows', async () => {
    const {homeDir, stateDir} = makeHome();
    writeJson(homeDir, '.config/openkodo/config.json', {api_key: 'active-ok'});
    writeJson(homeDir, '.pi/agent/auth.json', {
      'opencode-go': {type: 'api_key', key: 'active-oc'},
      opendesign: {type: 'api_key', key: 'active-od'},
      ollama: {type: 'api_key', key: 'active-ollama'},
    });
    writeJson(homeDir, '.amr/config.json', {
      controlKey: 'active-control',
      workspaceId: 'ws-1',
    });
    const calls: FetchCall[] = [];
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    const collect = makeCollector({homeDir, stateDir, calls, nowMs});
    const snapshot = (await collect({fresh: true})) as {
      providers: Array<{
        name: string;
        windows: Array<{id: string; windowMinutes?: number | null}>;
      }>;
    };
    const windowsFor = (name: string) =>
      snapshot.providers.find((p) => p.name === name)?.windows ?? [];

    const openKodo = Object.fromEntries(
      windowsFor('OpenKodo').map((w) => [w.id, w.windowMinutes ?? null]),
    );
    expect(openKodo).toEqual({'5h': 300, weekly: 10080, monthly: null});
    expect(windowsFor('OpenCode Go')[0]!.windowMinutes).toBe(300);
    expect(windowsFor('OpenDesign')[0]!.windowMinutes).toBe(300);
    expect(windowsFor('Ollama Cloud').length).toBeGreaterThan(0);
    expect(windowsFor('Ollama Cloud').every((w) => (w.windowMinutes ?? null) === null)).toBe(
      true,
    );
  });

  it('uses .dsh/.env keys as a fallback', async () => {
    const {homeDir, stateDir} = makeHome();
    writeFile(
      homeDir,
      '.dsh/.env',
      'COMMAND_CODE_API_KEY=env-cmd\nOPENCODE_GO_API_KEY=env-oc\n',
    );
    writeJson(homeDir, '.pi/agent/auth.json', {});
    const calls: FetchCall[] = [];
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    const collect = makeCollector({homeDir, stateDir, calls, nowMs});
    await collect({fresh: true});

    const commandCalls = calls.filter((call) => call.url.includes('api.commandcode.ai'));
    const openCodeCalls = calls.filter((call) => call.url.includes('opencode.ai'));
    expect(commandCalls.length).toBeGreaterThan(0);
    expect(openCodeCalls.length).toBeGreaterThan(0);
    expect(commandCalls.every((call) => call.auth === 'Bearer env-cmd')).toBe(true);
    expect(openCodeCalls.every((call) => call.auth === 'Bearer env-oc')).toBe(true);
  });

  it('assigns Ollama daily buckets to Tokyo, San Francisco, and London dates across UTC boundaries', async () => {
    const nowMs = Date.parse('2026-12-27T18:00:00.000Z');
    const keysFor = async (buckets: unknown[]) => {
      const out: Record<string, string[]> = {};
      for (const tz of ['Asia/Tokyo', 'America/Los_Angeles', 'Europe/London']) {
        const res = await fetchOllamaProvider(
          'ollama-key',
          'work-laptop',
          null,
          makeFakeFetch([], buckets) as never,
          nowMs,
          tz,
        );
        out[tz] = Object.keys(res.dailyBuckets);
      }
      return out;
    };

    const fullDay = [
      {from: '2026-12-27T00:00:00.000Z', until: '2026-12-28T00:00:00.000Z', usage_usd: 2.5},
    ];
    expect(await keysFor(fullDay)).toEqual({
      'Asia/Tokyo': ['2026-12-27'],
      'America/Los_Angeles': ['2026-12-27'],
      'Europe/London': ['2026-12-27'],
    });

    const partialDay = [
      {from: '2026-12-27T00:00:00.000Z', until: '2026-12-27T06:30:00.000Z', usage_usd: 1.2},
    ];
    expect(await keysFor(partialDay)).toEqual({
      'Asia/Tokyo': ['2026-12-27'],
      'America/Los_Angeles': ['2026-12-26'],
      'Europe/London': ['2026-12-27'],
    });
  });
});
