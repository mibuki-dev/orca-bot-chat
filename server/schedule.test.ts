import {mkdtempSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {createDemoRpcClient} from './demo.mjs';
import {createInboxHttpServer} from './index.mjs';
import {SCHEDULE_MEMO_HEADING} from './messages.mjs';
import {OrcaMultiHostClient, OrcaPairedRpcClient} from './orcaRpc.mjs';
import {
  appendOwnerMemo,
  buildFinishedSchedule,
  findWorktreeAgentDetail,
  normalizeHostSchedule,
  parseScheduleTarget,
  parseScheduleUpdate,
} from './schedule.mjs';

const tempDirs: string[] = [];
const localMidnight = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

afterEach(() => {
  vi.useRealTimers();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, {recursive: true, force: true});
  }
});

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function startServer(rpcClient: Record<string, unknown>, options: {demo?: boolean} = {}) {
  const stateDir = makeTempDir('orca-schedule-state-');
  const distDir = makeTempDir('orca-schedule-dist-');
  writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>schedule</title>');
  const publicOrigin = 'http://localhost:9900';
  const server = createInboxHttpServer({
    distDir,
    stateDir,
    publicOrigin,
    checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
    rpcClient,
    ...(options.demo ? {demo: true} : {}),
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const base = `http://127.0.0.1:${port}`;
  const post = (path: string, body: unknown, origin = publicOrigin) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: {'content-type': 'application/json', origin},
      body: JSON.stringify(body),
    });
  return {
    server,
    base,
    stateDir,
    publicOrigin,
    post,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const SAMPLE_BOT = {id: 'bot-atlas', name: 'Atlas'};

describe('Schedule normalization and memo formatting', () => {
  it('builds running workers, one-time reservations, and recurring reservations with repo, bot, time, and paused state', () => {
    const normalized = normalizeHostSchedule({
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      bots: [SAMPLE_BOT],
      repos: [{id: 'repo-1', displayName: 'coast-guide'}],
      worktrees: [
        {
          worktreeId: 'wt-1',
          displayName: 'worker-branch',
          repo: 'coast-guide',
          bot: 'Atlas',
          agents: [
            {
              state: 'working',
              paneKey: 'pane-1',
              stateStartedAt: 2000,
              activity: {title: 'Plan the route'},
            },
            {state: 'done', paneKey: 'pane-2', stateStartedAt: 1000},
            {state: 'waiting', paneKey: 'pane-3', stateStartedAt: 3000},
          ],
        },
        {
          worktreeId: 'wt-2',
          displayName: 'nightly-ops',
          repo: 'ops',
          bot: null,
          agents: [
            {
              state: 'working',
              paneKey: 'pane-4',
              stateStartedAt: 1000,
              activity: {title: 'Check the inbox'},
            },
          ],
        },
        {
          worktreeId: 'wt-3',
          displayName: 'raw',
          repo: 'ops',
          bot: null,
          agents: [
            {
              state: 'working',
              paneKey: 'pane-5',
              stateStartedAt: 4000,
              activity: {title: '──── From: someone'},
            },
          ],
        },
      ],
      automations: [
        {
          id: 'a2',
          name: 'Send route plan',
          prompt: 'See https://github.com/example/coast-guide/issues/2',
          once: {by: 5000},
          enabled: true,
          nextRunAt: null,
          bot: {botId: 'bot-atlas'},
          timezone: 'UTC',
        },
        {
          id: 'a1',
          name: 'Paused follow-up',
          prompt: 'Follow up',
          once: {by: 3000},
          enabled: false,
          nextRunAt: null,
          bot: null,
          sourceContext: {providerIdentity: {repo: 'ops'}},
        },
        {
          id: 'a3',
          name: 'Hourly check',
          prompt: 'Check',
          once: null,
          enabled: true,
          nextRunAt: 6000,
          rrule: 'FREQ=HOURLY',
          bot: {botId: 'bot-atlas'},
          runContext: {repoId: 'repo-1', path: '/work/coast-guide'},
        },
        {
          id: 'a4',
          name: 'Event wait',
          prompt: 'Wait',
          once: {},
          enabled: true,
          nextRunAt: null,
          bot: null,
          projectId: 'github:example/ops',
        },
      ],
    });

    expect(
      normalized.running.map((row) => ({
        title: row.title,
        repo: row.repo,
        bot: row.bot,
        startedAt: row.startedAt,
        hostId: row.hostId,
        hostName: row.hostName,
      })),
    ).toEqual([
      {
        title: 'Check the inbox',
        repo: 'ops',
        bot: null,
        startedAt: 1000,
        hostId: 'work-laptop',
        hostName: 'work-laptop',
      },
      {
        title: 'Plan the route',
        repo: 'coast-guide',
        bot: 'Atlas',
        startedAt: 2000,
        hostId: 'work-laptop',
        hostName: 'work-laptop',
      },
      {
        title: 'raw',
        repo: 'ops',
        bot: null,
        startedAt: 4000,
        hostId: 'work-laptop',
        hostName: 'work-laptop',
      },
    ]);

    expect(
      normalized.once.map((row) => ({
        id: row.id,
        repo: row.repo,
        bot: row.bot,
        enabled: row.enabled,
        dueAt: row.dueAt,
        prompt: row.prompt,
      })),
    ).toEqual([
      {
        id: 'a1',
        repo: 'ops',
        bot: null,
        enabled: false,
        dueAt: 3000,
        prompt: 'Follow up',
      },
      {
        id: 'a2',
        repo: 'coast-guide',
        bot: 'Atlas',
        enabled: true,
        dueAt: 5000,
        prompt: 'See https://github.com/example/coast-guide/issues/2',
      },
      {
        id: 'a4',
        repo: 'ops',
        bot: null,
        enabled: true,
        dueAt: null,
        prompt: 'Wait',
      },
    ]);

    expect(
      normalized.recurring.map((row) => ({
        id: row.id,
        repo: row.repo,
        bot: row.bot,
        enabled: row.enabled,
        nextRunAt: row.nextRunAt,
      })),
    ).toEqual([
      {
        id: 'a3',
        repo: 'coast-guide',
        bot: 'Atlas',
        enabled: true,
        nextRunAt: 6000,
      },
    ]);
  });

  it('appends and replaces the owner memo block without touching the rest of the prompt', () => {
    expect(SCHEDULE_MEMO_HEADING).toBe(
      `## ${String.fromCodePoint(0x672c, 0x4eba, 0x304b, 0x3089, 0x306e, 0x8ecc, 0x9053, 0x4fee, 0x6b63, 0x30e1, 0x30e2)}`,
    );
    expect(appendOwnerMemo('Base prompt', 'Keep it short')).toBe(
      `Base prompt\n\n${SCHEDULE_MEMO_HEADING}\nKeep it short`,
    );
    const existing = `Base\n\n${SCHEDULE_MEMO_HEADING}\nOld note\n\n## Details\nMore`;
    expect(appendOwnerMemo(existing, 'New note')).toBe(
      `Base\n\n${SCHEDULE_MEMO_HEADING}\nNew note\n\n## Details\nMore`,
    );
    const once = appendOwnerMemo('Base', 'Same note');
    expect(appendOwnerMemo(once, 'Same note')).toBe(once);
  });

  it('validates schedule targets and updates before calling Orca', () => {
    const now = 1_800_000_000_000;
    expect(parseScheduleTarget({id: ' a1 ', hostId: ' work-laptop '})).toEqual({
      ok: true,
      value: {hostId: 'work-laptop', id: 'a1'},
    });
    expect(parseScheduleTarget({id: ''})).toEqual({ok: false, error: 'id is missing'});
    expect(parseScheduleTarget({id: 'a1', hostId: ' '})).toEqual({
      ok: false,
      error: 'hostId must be a non-empty string',
    });
    expect(parseScheduleUpdate({id: 'a1'}, now)).toEqual({
      ok: false,
      error: 'No schedule changes requested',
    });
    expect(parseScheduleUpdate({id: 'a1', dueAt: now - 1}, now)).toEqual({
      ok: false,
      error: 'dueAt must be a future timestamp',
    });
    expect(parseScheduleUpdate({id: 'a1', enabled: 'no'}, now)).toEqual({
      ok: false,
      error: 'enabled must be a boolean',
    });
    expect(parseScheduleUpdate({id: 'a1', memo: '   '}, now)).toEqual({
      ok: false,
      error: 'memo must be a non-empty string',
    });
    expect(
      parseScheduleUpdate({id: 'a1', dueAt: now + 60000, enabled: false, memo: ' note '}, now),
    ).toEqual({
      ok: true,
      value: {hostId: 'local', id: 'a1', dueAt: now + 60000, enabled: false, memo: 'note'},
    });
  });
});

describe('Finished tasks and task details', () => {
  it('builds a sorted finished list from worktree agents and automation runs without duplicates or private fields', () => {
    const now = new Date(2026, 11, 29, 12, 0, 0).getTime();
    const yesterdayStart = localMidnight(new Date(now - 24 * 3600_000));
    const bots = [{id: 'bot-atlas', name: 'Atlas'}, {id: 'bot-scout', name: 'Scout'}];
    const automations = [
      {id: 'auto-1', name: 'Report A', bot: {botId: 'bot-atlas'}, sourceContext: {providerIdentity: {repo: 'coast-guide'}}},
      {id: 'auto-2', name: 'Nightly report', bot: {botId: 'bot-scout'}, projectId: 'github:example/ops-tools'},
      {id: 'auto-3', name: 'Deploy check', bot: {botId: 'bot-atlas'}},
      {id: 'auto-4', name: 'Skipped check', bot: {botId: 'bot-atlas'}},
    ];
    const worktrees = [
      {
        worktreeId: 'wt-1',
        displayName: 'Report A',
        repo: 'coast-guide',
        bot: 'Atlas',
        agents: [
          {
            state: 'done',
            paneKey: 'pane-1',
            stateStartedAt: now - 1000,
            orcaSessionId: 'sess-dup',
            lastAssistantMessage: 'Finished worktree result that must stay out of the list',
            prompt: 'Long prompt that must stay out of the list',
          },
        ],
      },
      {
        worktreeId: 'wt-failed',
        displayName: 'Deploy check',
        repo: 'ops-tools',
        bot: 'Scout',
        agents: [
          {
            state: 'failed',
            paneKey: 'pane-2',
            stateStartedAt: now - 2000,
            failure: {message: 'Build failed'},
          },
        ],
      },
      {
        worktreeId: 'wt-home',
        displayName: 'Home',
        repo: 'coast-guide',
        bot: 'Atlas',
        agents: [{state: 'done', paneKey: 'pane-3', stateStartedAt: now - 500}],
      },
      {
        worktreeId: 'wt-bot-name',
        displayName: 'Atlas',
        repo: 'coast-guide',
        bot: 'Atlas',
        agents: [{state: 'done', paneKey: 'pane-4', stateStartedAt: now - 400}],
      },
      {
        worktreeId: 'wt-old',
        displayName: 'Old work',
        repo: 'ops-tools',
        bot: 'Scout',
        agents: [{state: 'done', paneKey: 'pane-5', stateStartedAt: yesterdayStart - 1}],
      },
    ];
    const runs = [
      {
        id: 'r-dup',
        automationId: 'auto-1',
        status: 'completed',
        createdAt: now - 900,
        startedAt: now - 800,
        chatSessionId: 'sess-dup',
        workspaceId: 'wt-1',
        outputSnapshot: {content: 'Finished worktree result that must stay out of the list', capturedAt: now - 1000},
      },
      {
        id: 'r-completed',
        automationId: 'auto-2',
        status: 'completed',
        createdAt: now - 600,
        startedAt: now - 500,
        chatSessionId: 'sess-run-2',
        outputSnapshot: {content: 'Nightly finished summary', capturedAt: now - 400},
      },
      {
        id: 'r-failed',
        automationId: 'auto-3',
        status: 'dispatch_failed',
        createdAt: now - 700,
        startedAt: now - 650,
        error: 'Worker did not answer',
      },
      {
        id: 'r-skipped',
        automationId: 'auto-4',
        status: 'skipped_precheck',
        createdAt: now - 300,
        startedAt: now - 300,
      },
      {
        id: 'r-old',
        automationId: 'auto-2',
        status: 'completed',
        createdAt: yesterdayStart - 10,
        outputSnapshot: {content: 'Old summary', capturedAt: yesterdayStart - 5},
      },
    ];

    const finished = buildFinishedSchedule({
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      worktrees,
      bots,
      automations,
      runs,
      now,
    });

    expect(finished.map((row) => ({title: row.title, outcome: row.outcome, endedAt: row.endedAt, bot: row.bot, repo: row.repo, hostId: row.hostId}))).toEqual([
      {title: 'Nightly report', outcome: 'success', endedAt: now - 400, bot: 'Scout', repo: 'ops-tools', hostId: 'work-laptop'},
      {title: 'Deploy check', outcome: 'failure', endedAt: now - 650, bot: 'Atlas', repo: null, hostId: 'work-laptop'},
      {title: 'Report A', outcome: 'success', endedAt: now - 1000, bot: 'Atlas', repo: 'coast-guide', hostId: 'work-laptop'},
      {title: 'Deploy check', outcome: 'failure', endedAt: now - 2000, bot: 'Scout', repo: 'ops-tools', hostId: 'work-laptop'},
    ]);
    expect(finished.map((row) => row.id)).not.toContain('run:auto-1:r-dup');
    expect(finished.some((row) => row.id.includes('wt-home') || row.id.includes('wt-bot-name') || row.id.includes('wt-old'))).toBe(false);
    const raw = JSON.stringify(finished);
    expect(raw).not.toContain('Finished worktree result');
    expect(raw).not.toContain('Nightly finished summary');
    expect(raw).not.toContain('Long prompt');
    expect(raw).not.toContain('sess-dup');
    expect(raw).not.toContain('sess-run-2');
    expect(Object.keys(finished[0] as object).sort()).toEqual([
      'bot',
      'endedAt',
      'hostId',
      'hostName',
      'id',
      'kind',
      'outcome',
      'repo',
      'title',
    ]);
  });

  it('marks finished worktree work as failed when Orca records a failure outcome or interruption', () => {
    const now = new Date(2026, 11, 29, 12, 0, 0).getTime();
    const worktrees = [
      {
        worktreeId: 'wt-failure',
        displayName: 'Check invoices',
        repo: 'ops-tools',
        bot: 'Atlas',
        agents: [
          {
            state: 'done',
            paneKey: 'pane-1',
            stateStartedAt: now - 3000,
            failure: {message: 'Stopped early'},
          },
        ],
      },
      {
        worktreeId: 'wt-interrupted',
        displayName: 'Check weather',
        repo: 'coast-guide',
        bot: 'Scout',
        agents: [{state: 'done', paneKey: 'pane-2', stateStartedAt: now - 2000, interrupted: true}],
      },
      {
        worktreeId: 'wt-outcome',
        displayName: 'Check route',
        repo: 'coast-guide',
        bot: 'Nova',
        agents: [
          {
            state: 'done',
            paneKey: 'pane-3',
            stateStartedAt: now - 1000,
            mainAgent: {outcome: 'failed'},
          },
        ],
      },
      {
        worktreeId: 'wt-ok',
        displayName: 'Check supplies',
        repo: 'coast-guide',
        bot: 'Nova',
        agents: [
          {
            state: 'done',
            paneKey: 'pane-4',
            stateStartedAt: now - 500,
            mainAgent: {outcome: 'success'},
          },
        ],
      },
    ];
    const bots = [
      {id: 'bot-atlas', name: 'Atlas'},
      {id: 'bot-scout', name: 'Scout'},
      {id: 'bot-nova', name: 'Nova'},
    ];
    const finished = buildFinishedSchedule({
      hostId: 'local',
      hostName: 'local',
      worktrees,
      bots,
      now,
    });
    expect(finished.map((row) => [row.title, row.outcome])).toEqual([
      ['Check supplies', 'success'],
      ['Check route', 'failure'],
      ['Check weather', 'failure'],
      ['Check invoices', 'failure'],
    ]);
    expect(
      findWorktreeAgentDetail({
        id: finished[1]!.id,
        hostId: 'local',
        hostName: 'local',
        worktrees,
        bots,
      })?.outcome,
    ).toBe('failure');
  });

  it('includes finished worktree agents in the schedule preview but excludes ordinary bot conversations and old work', () => {
    const now = new Date(2026, 11, 29, 12, 0, 0).getTime();
    const yesterdayStart = localMidnight(new Date(now - 24 * 3600_000));
    const normalized = normalizeHostSchedule({
      hostId: 'local',
      hostName: 'local',
      now,
      bots: [{id: 'bot-atlas', name: 'Atlas'}],
      worktrees: [
        {
          worktreeId: 'wt-done',
          displayName: 'Plan the route',
          repo: 'coast-guide',
          bot: 'Atlas',
          agents: [{state: 'done', paneKey: 'pane-1', stateStartedAt: now - 1000}],
        },
        {
          worktreeId: 'wt-failed',
          displayName: 'Nightly check',
          repo: 'ops-tools',
          bot: 'Scout',
          agents: [{state: 'failed', paneKey: 'pane-2', stateStartedAt: now - 2000}],
        },
        {
          worktreeId: 'wt-home',
          displayName: 'Home',
          repo: 'coast-guide',
          bot: 'Atlas',
          agents: [{state: 'done', paneKey: 'pane-3', stateStartedAt: now - 500}],
        },
        {
          worktreeId: 'wt-old',
          displayName: 'Old task',
          repo: 'ops-tools',
          bot: null,
          agents: [{state: 'done', paneKey: 'pane-4', stateStartedAt: yesterdayStart - 1}],
        },
      ],
    });
    expect(normalized.finished).toMatchObject([
      {
        id: expect.stringMatching(/^worktree:/),
        kind: 'worktree',
        title: 'Plan the route',
        bot: 'Atlas',
        repo: 'coast-guide',
        outcome: 'success',
        endedAt: now - 1000,
      },
      {
        id: expect.stringMatching(/^worktree:/),
        kind: 'worktree',
        title: 'Nightly check',
        bot: 'Scout',
        repo: 'ops-tools',
        outcome: 'failure',
        endedAt: now - 2000,
      },
    ]);
    expect(normalized.finished).toHaveLength(2);
  });
});

describe('Schedule Orca RPC client', () => {
  it('reads automations, worktree workers, bots, and repos and mutates with the standard automation methods', async () => {
    const client = new OrcaPairedRpcClient('/unused', {
      hostId: 'local',
      hostName: 'local',
      isLocal: true,
    });
    const calls: Array<[string, Record<string, unknown>]> = [];
    const rawAutomation = {
      id: 'a1',
      name: 'Send packing list',
      prompt: 'Base prompt',
      once: {by: 9000},
      enabled: true,
      nextRunAt: null,
      bot: {botId: 'bot-atlas'},
    };
    Object.assign(client, {
      withSession: async (fn: (call: (method: string, params?: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>) =>
        fn(async (method, params = {}) => {
          calls.push([method, params]);
          if (method === 'automation.list') {
            return {ok: true, result: {automations: [rawAutomation], items: [], orphanCount: 0}};
          }
          if (method === 'worktree.ps') {
            return {ok: true, result: {worktrees: []}};
          }
          if (method === 'bots.list') return {ok: true, result: {bots: [SAMPLE_BOT]}};
          if (method === 'repo.list') return {ok: true, result: {repos: []}};
          if (method === 'automation.show') {
            return {
              ok: true,
              result: {automation: rawAutomation, owner: {selector: {kind: 'self'}}},
            };
          }
          if (method === 'automation.update') {
            return {ok: true, result: {automation: rawAutomation}};
          }
          if (method === 'automation.runNow') {
            return {ok: true, result: {run: {id: 'run-1', status: 'pending'}}};
          }
          if (method === 'automation.delete') return {ok: true, result: {removed: true, id: 'a1'}};
          throw new Error(`unexpected ${method}`);
        }),
    });

    const hostData = await client.fetchScheduleHostData();
    expect(hostData.automations).toHaveLength(1);
    expect(hostData.worktrees).toEqual([]);
    expect(hostData.bots).toEqual([SAMPLE_BOT]);
    expect(hostData.botProfiles.Atlas).toMatchObject({
      id: 'Atlas',
      orcaBotId: 'bot-atlas',
      name: 'Atlas',
      monogram: 'At',
    });
    expect(hostData.repos).toEqual([]);
    expect(calls.map(([method]) => method).sort()).toEqual(
      ['automation.list', 'bots.list', 'repo.list', 'worktree.ps'].sort(),
    );

    await client.updateScheduleAutomation({
      id: 'a1',
      dueAt: 9000,
      enabled: false,
      memo: 'Shorten the list',
    });
    const updateCall = calls.find(([method]) => method === 'automation.update');
    expect(updateCall?.[1]).toEqual({
      id: 'a1',
      expectedOwner: {selector: {kind: 'self'}},
      updates: {
        once: {by: 9000},
        enabled: false,
        prompt: `Base prompt\n\n${SCHEDULE_MEMO_HEADING}\nShorten the list`,
      },
    });

    await client.runScheduleAutomation({id: 'a1'});
    expect(calls.find(([method]) => method === 'automation.runNow')?.[1]).toEqual({
      id: 'a1',
      expectedOwner: {selector: {kind: 'self'}},
    });

    const removed = await client.removeScheduleAutomation({id: 'a1'});
    expect(removed).toEqual({removed: true, id: 'a1'});
    expect(calls.find(([method]) => method === 'automation.delete')?.[1]).toEqual({
      id: 'a1',
      expectedOwner: {selector: {kind: 'self'}},
    });
  });

  it('reads finished runs in pages only for finished tasks, stops before yesterday, and keeps automation.runs out of the schedule poll', async () => {
    const now = new Date(2026, 11, 29, 12, 0, 0).getTime();
    const yesterdayStart = localMidnight(new Date(now - 24 * 3600_000));
    const calls: Array<[string, Record<string, unknown>]> = [];
    const pages = [
      {
        runs: [
          {id: 'r-new', automationId: 'auto-1', status: 'completed', createdAt: now - 100, startedAt: now - 90, outputSnapshot: {content: 'New result', capturedAt: now - 50}},
          {id: 'r-dup', automationId: 'auto-1', status: 'completed', createdAt: now - 200, chatSessionId: 'sess-done', outputSnapshot: {content: 'Done', capturedAt: now - 150}},
        ],
        nextCursor: 'page-2',
      },
      {
        runs: [
          {id: 'r-fail', automationId: 'auto-2', status: 'dispatch_failed', createdAt: now - 300, startedAt: now - 250, error: 'Failed to dispatch'},
          {id: 'r-skipped', automationId: 'auto-3', status: 'skipped_precheck', createdAt: now - 350},
          {id: 'r-old', automationId: 'auto-1', status: 'completed', createdAt: yesterdayStart - 1, outputSnapshot: {content: 'Old', capturedAt: yesterdayStart - 1}},
        ],
        nextCursor: 'page-3',
      },
    ];
    const client = new OrcaPairedRpcClient('/unused', {hostId: 'local', hostName: 'local', isLocal: true});
    Object.assign(client, {
      withSession: async (fn: (call: (method: string, params?: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>) =>
        fn(async (method, params = {}) => {
          calls.push([method, params]);
          if (method === 'automation.list') {
            return {
              ok: true,
              result: {
                automations: [
                  {id: 'auto-1', name: 'Report', bot: {botId: 'bot-atlas'}},
                  {id: 'auto-2', name: 'Nightly report', bot: {botId: 'bot-scout'}},
                  {id: 'auto-3', name: 'Watched check', bot: {botId: 'bot-atlas'}},
                ],
              },
            };
          }
          if (method === 'worktree.ps') {
            return {
              ok: true,
              result: {
                worktrees: [
                  {
                    worktreeId: 'wt-1',
                    displayName: 'Report',
                    repo: 'coast-guide',
                    bot: 'Atlas',
                    agents: [{state: 'done', paneKey: 'pane-1', stateStartedAt: now - 180, orcaSessionId: 'sess-done'}],
                  },
                  {
                    worktreeId: 'wt-home',
                    displayName: 'Home',
                    repo: 'coast-guide',
                    bot: 'Atlas',
                    agents: [{state: 'done', paneKey: 'pane-2', stateStartedAt: now - 170}],
                  },
                ],
              },
            };
          }
          if (method === 'bots.list') {
            return {ok: true, result: {bots: [SAMPLE_BOT, {id: 'bot-scout', name: 'Scout'}]}};
          }
          if (method === 'repo.list') return {ok: true, result: {repos: []}};
          if (method === 'automation.runs') {
            const cursor = typeof params.cursor === 'string' ? params.cursor : null;
            if (cursor === 'page-3') throw new Error('should stop before old page');
            const page = pages[cursor === 'page-2' ? 1 : 0];
            return {ok: true, result: page};
          }
          throw new Error(`unexpected ${method}`);
        }),
    });
    const multi = new OrcaMultiHostClient({});
    const entries = [{cfg: {hostId: 'local', hostName: 'local', isLocal: true}, client}];
    Object.assign(multi, {refreshClients: () => entries, clientsByHost: new Map(entries.map((entry) => [entry.cfg.hostId, entry]))});

    const schedule = await multi.fetchSchedule();
    expect(schedule.finished).toHaveLength(1);
    expect(schedule.finished[0]).toMatchObject({title: 'Report', bot: 'Atlas', outcome: 'success', endedAt: now - 180});
    expect(schedule.finished[0]).not.toHaveProperty('lastReport');
    expect(calls.some(([method]) => method === 'automation.runs')).toBe(false);

    const finished = await multi.fetchScheduleFinished({now});
    expect(finished.offlineHosts).toEqual([]);
    expect(finished.finished.map((row: {title: string; outcome: string}) => [row.title, row.outcome])).toEqual([
      ['Report', 'success'],
      ['Report', 'success'],
      ['Nightly report', 'failure'],
    ]);
    expect(finished.finished.some((row: {id: string}) => row.id.includes('r-dup') || row.id.includes('r-skipped') || row.id.includes('r-old'))).toBe(false);
    const runCalls = calls.filter(([method]) => method === 'automation.runs');
    expect(runCalls).toHaveLength(2);
    expect(runCalls[0]?.[1].limit).toBeGreaterThan(0);
    expect(runCalls[0]?.[1].limit).toBeLessThanOrEqual(25);
    expect(runCalls[0]?.[1].cursor).toBeUndefined();
    expect(runCalls[1]?.[1].cursor).toBe('page-2');
  });

  it('opens one running or finished worktree detail and one automation run detail from Orca records', async () => {
    const client = new OrcaPairedRpcClient('/unused', {hostId: 'local', hostName: 'local', isLocal: true});
    const calls: Array<[string, Record<string, unknown>]> = [];
    const now = 1_800_000_000_000;
    let agentState = 'working';
    let runStatus = 'completed';
    const row = {
      worktreeId: 'wt-detail',
      displayName: 'Plan the route',
      repo: 'coast-guide',
      bot: 'Atlas',
      linkedPR: {number: 22, url: 'https://github.com/example/coast-guide/pull/22'},
      agents: [
        {
          paneKey: 'pane-1',
          state: agentState,
          stateStartedAt: now - 600_000,
          updatedAt: now - 300_000,
          prompt: 'Plan the route in detail',
          lastAssistantMessage: 'Checking the map now',
          orcaSessionId: 'sess-worktree',
        },
      ],
    };
    Object.assign(client, {
      withSession: async (fn: (call: (method: string, params?: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>) =>
        fn(async (method, params = {}) => {
          calls.push([method, params]);
          if (method === 'worktree.ps') {
            row.agents[0]!.state = agentState;
            row.agents[0]!.stateStartedAt = agentState === 'done' ? now - 5000 : now - 600_000;
            row.agents[0]!.lastAssistantMessage = agentState === 'done' ? 'Route is ready' : 'Checking the map now';
            return {ok: true, result: {worktrees: [row]}};
          }
          if (method === 'bots.list') return {ok: true, result: {bots: [SAMPLE_BOT, {id: 'bot-scout', name: 'Scout'}]}};
          if (method === 'repo.list') return {ok: true, result: {repos: [{id: 'repo-1', displayName: 'coast-guide'}]}};
          if (method === 'automation.show') {
            return {
              ok: true,
              result: {
                automation: {
                  id: 'auto-1',
                  name: 'Send packing list',
                  bot: {botId: 'bot-atlas'},
                  sourceContext: {providerIdentity: {repo: 'coast-guide'}},
                },
                owner: {selector: {kind: 'self'}},
              },
            };
          }
          if (method === 'automation.runs') {
            expect(params).toEqual({automationId: 'auto-1', runId: 'run-7'});
            if (runStatus === 'completed') {
              return {
                ok: true,
                result: {
                  run: {
                    id: 'run-7',
                    automationId: 'auto-1',
                    status: 'completed',
                    createdAt: now - 120_000,
                    startedAt: now - 110_000,
                    chatSessionId: 'sess-run-7',
                    workspaceId: 'wt-detail',
                    outputSnapshot: {content: 'Packed list is ready', capturedAt: now - 1234},
                  },
                },
              };
            }
            return {
              ok: true,
              result: {
                run: {
                  id: 'run-7',
                  automationId: 'auto-1',
                  status: 'dispatch_failed',
                  createdAt: now - 120_000,
                  startedAt: now - 110_000,
                  error: 'Could not start the bot',
                  chatSessionId: 'sess-run-7',
                },
              },
            };
          }
          throw new Error(`unexpected ${method}`);
        }),
    });

    const running = await client.fetchScheduleItemDetail({id: 'worktree:wt-detail::pane-1'});
    expect(running).toMatchObject({
      id: 'worktree:wt-detail::pane-1',
      kind: 'worktree',
      state: 'running',
      outcome: null,
      title: 'Plan the route',
      repo: 'coast-guide',
      bot: 'Atlas',
      startedAt: now - 600_000,
      endedAt: null,
      lastReport: 'Checking the map now',
      prompt: 'Plan the route in detail',
      pr: {number: 22, url: 'https://github.com/example/coast-guide/pull/22'},
      conversation: {sessionId: 'sess-worktree', bot: 'Atlas', orcaBotId: 'bot-atlas'},
    });
    expect(calls.every(([method]) => method === 'worktree.ps' || method === 'bots.list')).toBe(true);
    expect(calls.some(([method, params]) => method === 'automation.runs' || (method === 'worktree.ps' && Object.keys(params).length > 0))).toBe(false);

    agentState = 'done';
    const finishedWorktree = await client.fetchScheduleItemDetail({id: 'worktree:wt-detail::pane-1'});
    expect(finishedWorktree).toMatchObject({
      state: 'finished',
      outcome: 'success',
      endedAt: now - 5000,
      lastReport: 'Route is ready',
    });

    const completedRun = await client.fetchScheduleItemDetail({id: 'run:auto-1:run-7'});
    expect(completedRun).toMatchObject({
      id: 'run:auto-1:run-7',
      kind: 'run',
      state: 'finished',
      outcome: 'success',
      title: 'Send packing list',
      repo: 'coast-guide',
      bot: 'Atlas',
      endedAt: now - 1234,
      lastReport: 'Packed list is ready',
      pr: {number: 22, url: 'https://github.com/example/coast-guide/pull/22'},
      conversation: {sessionId: 'sess-run-7', bot: 'Atlas', orcaBotId: 'bot-atlas'},
    });
    expect(completedRun?.endedAt).not.toBe(Date.now());

    runStatus = 'dispatch_failed';
    const failedRun = await client.fetchScheduleItemDetail({id: 'run:auto-1:run-7'});
    expect(failedRun).toMatchObject({
      state: 'finished',
      outcome: 'failure',
      endedAt: now - 110_000,
      lastReport: 'Could not start the bot',
    });
  });

  it('merges local and remote schedule data and does not hold local display while a paired host is slow', async () => {
    vi.useFakeTimers();
    const {promise: remoteResult, resolve: resolveRemote} = Promise.withResolvers<unknown>();
    let remoteReads = 0;
    const localClient = {
      fetchScheduleHostData: async () => ({
        automations: [
          {
            id: 'local-1',
            name: 'Local task',
            prompt: 'Local prompt',
            once: {by: Date.now() + 2 * 3600_000},
            enabled: true,
            bot: null,
            sourceContext: {providerIdentity: {repo: 'coast-guide'}},
          },
        ],
        worktrees: [],
        bots: [{id: 'bot-atlas', name: 'Atlas'}],
        repos: [],
        botProfiles: {
          Atlas: {
            id: 'Atlas',
            orcaBotId: 'bot-atlas',
            hostId: 'local',
            hostName: 'local',
            name: 'Atlas',
            role: 'Bot',
            monogram: 'At',
            toneClass: 'bot-tone-slate',
          },
        },
        avatarPathsByBot: new Map(),
        remoteAvatarBots: new Map([['Atlas', {hostId: 'local', orcaBotId: 'bot-atlas', rev: '1'}]]),
      }),
    };
    const remoteClient = {
      fetchScheduleHostData: () => {
        remoteReads += 1;
        return remoteResult;
      },
      updateScheduleAutomation: vi.fn(async () => ({})),
    };
    const multi = new OrcaMultiHostClient({});
    const entries = [
      {cfg: {hostId: 'local', hostName: 'local', isLocal: true}, client: localClient},
      {cfg: {hostId: 'work-laptop', hostName: 'work-laptop', isLocal: false}, client: remoteClient},
    ];
    Object.assign(multi, {
      refreshClients: () => entries,
      clientsByHost: new Map(entries.map((entry) => [entry.cfg.hostId, entry])),
    });

    const firstPending = multi.fetchSchedule();
    await vi.advanceTimersByTimeAsync(600);
    const first = await firstPending;
    expect(first.once.map((row: {title: string}) => row.title)).toEqual(['Local task']);
    expect(first.offlineHosts).toEqual(['work-laptop']);
    expect(first.bots.Atlas.name).toBe('Atlas');
    expect(first.remoteAvatarBots.get('Atlas')).toMatchObject({
      hostId: 'local',
      orcaBotId: 'bot-atlas',
      rev: '1',
    });

    resolveRemote({
      automations: [
        {
          id: 'remote-1',
          name: 'Remote task',
          prompt: 'Remote prompt',
          once: {by: Date.now() + 3600_000},
          enabled: true,
          bot: null,
          sourceContext: {providerIdentity: {repo: 'ops-tools'}},
        },
      ],
      worktrees: [],
      bots: [{id: 'bot-juno', name: 'Juno'}],
      repos: [],
      botProfiles: {
        Juno: {
          id: 'Juno',
          orcaBotId: 'bot-juno',
          hostId: 'work-laptop',
          hostName: 'work-laptop',
          name: 'Juno',
          role: 'Bot',
          monogram: 'Ju',
          toneClass: 'bot-tone-teal',
          avatarUrl: './api/bots/Juno/avatar?rev=2',
        },
      },
      avatarPathsByBot: new Map(),
      remoteAvatarBots: new Map([['Juno', {hostId: 'work-laptop', orcaBotId: 'bot-juno', rev: '2'}]]),
    });
    await vi.advanceTimersByTimeAsync(0);

    const second = await multi.fetchSchedule();
    expect(second.once.map((row: {title: string}) => row.title)).toEqual([
      'Remote task',
      'Local task',
    ]);
    expect(second.offlineHosts).toEqual([]);
    expect(remoteReads).toBe(1);
    expect(second.bots.Juno.avatarUrl).toBe('./api/bots/Juno/avatar?rev=2');
    expect(second.remoteAvatarBots.get('Juno')).toMatchObject({
      hostId: 'work-laptop',
      orcaBotId: 'bot-juno',
      rev: '2',
    });

    await multi.updateScheduleAutomation({hostId: 'work-laptop', id: 'remote-1', enabled: false});
    expect(remoteClient.updateScheduleAutomation).toHaveBeenCalledWith({
      id: 'remote-1',
      enabled: false,
    });
  });

  it('keeps cached remote schedule data but reports the paired host as offline when a refresh fails', async () => {
    let offline = false;
    const remoteClient = {
      fetchScheduleHostData: async () => {
        if (offline) throw new Error('work-laptop connection timeout');
        return {
          automations: [
            {
              id: 'remote-1',
              name: 'Remote task',
              prompt: 'Remote prompt',
              once: {by: Date.now() + 3600_000},
              enabled: true,
              bot: null,
              sourceContext: {providerIdentity: {repo: 'ops-tools'}},
            },
          ],
          worktrees: [],
          bots: [],
          repos: [],
        };
      },
    };
    const multi = new OrcaMultiHostClient({});
    Object.assign(multi, {
      refreshClients: () => [
        {cfg: {hostId: 'work-laptop', hostName: 'work-laptop', isLocal: false}, client: remoteClient},
      ],
      clientsByHost: new Map([
        [
          'work-laptop',
          {cfg: {hostId: 'work-laptop', hostName: 'work-laptop', isLocal: false}, client: remoteClient},
        ],
      ]),
    });

    const first = await multi.fetchSchedule();
    expect(first.once.map((row: {title: string}) => row.title)).toEqual(['Remote task']);
    expect(first.offlineHosts).toEqual([]);

    offline = true;
    const second = await multi.fetchSchedule({fresh: true});
    expect(second.once.map((row: {title: string}) => row.title)).toEqual(['Remote task']);
    expect(second.offlineHosts).toEqual(['work-laptop']);

    offline = false;
    const third = await multi.fetchSchedule({fresh: true});
    expect(third.once.map((row: {title: string}) => row.title)).toEqual(['Remote task']);
    expect(third.offlineHosts).toEqual([]);
  });
});

describe('Schedule HTTP API', () => {
  it('returns schedule rows with no-store and sends validated update, run, and remove operations to Orca', async () => {
    const rows = {
      running: [
        {
          id: 'run-1',
          title: 'Plan the route',
          repo: 'coast-guide',
          bot: 'Atlas',
          hostId: 'local',
          hostName: 'local',
          startedAt: 1000,
        },
      ],
      once: [
        {
          id: 'auto-1',
          title: 'Send packing list',
          prompt: 'Body text',
          repo: 'coast-guide',
          bot: 'Atlas',
          hostId: 'work-laptop',
          hostName: 'work-laptop',
          dueAt: 1_800_000_360_000,
          nextRunAt: null,
          enabled: true,
          timezone: null,
        },
      ],
      recurring: [],
      offlineHosts: ['work-laptop'],
    };
    const rpcClient = {
      needsPairing: () => false,
      fetchSchedule: vi.fn(async () => rows),
      updateScheduleAutomation: vi.fn(async () => ({})),
      runScheduleAutomation: vi.fn(async () => ({runId: 'run-1'})),
      removeScheduleAutomation: vi.fn(async () => ({removed: true, id: 'auto-1'})),
    };
    const server = await startServer(rpcClient);
    try {
      const listRes = await fetch(`${server.base}/api/schedule?lang=en`);
      expect(listRes.status).toBe(200);
      expect(listRes.headers.get('cache-control')).toContain('no-store');
      expect(await listRes.json()).toMatchObject({
        ok: true,
        mode: 'live',
        running: rows.running,
        once: rows.once,
        recurring: [],
        offlineHosts: ['work-laptop'],
      });
      expect(rpcClient.fetchSchedule).toHaveBeenLastCalledWith({fresh: false, locale: 'en'});
      await fetch(`${server.base}/api/schedule?fresh=1&lang=ja`);
      expect(rpcClient.fetchSchedule).toHaveBeenLastCalledWith({fresh: true, locale: 'ja'});
      expect(readdirSync(server.stateDir)).toEqual([]);

      const dueAt = Date.now() + 3600_000;
      const updateRes = await server.post('/api/schedule/update', {
        hostId: 'work-laptop',
        id: 'auto-1',
        dueAt,
        enabled: false,
        memo: ' Focus on the harbor clues ',
      });
      expect(updateRes.status).toBe(200);
      expect((await updateRes.json()).ok).toBe(true);
      expect(rpcClient.updateScheduleAutomation).toHaveBeenCalledWith({
        hostId: 'work-laptop',
        id: 'auto-1',
        dueAt,
        enabled: false,
        memo: 'Focus on the harbor clues',
      });

      for (const [body, error] of [
        [{}, 'id is missing'],
        [{id: 'auto-1'}, 'No schedule changes requested'],
        [{id: 'auto-1', dueAt: 1}, 'dueAt must be a future timestamp'],
        [{id: 'auto-1', enabled: 'yes'}, 'enabled must be a boolean'],
        [{id: 'auto-1', memo: ''}, 'memo must be a non-empty string'],
        [{id: 'auto-1', hostId: 5, dueAt}, 'hostId must be a non-empty string'],
      ] as const) {
        const res = await server.post('/api/schedule/update', body);
        expect(res.status).toBe(400);
        expect((await res.json()).error).toBe(error);
      }
      expect(rpcClient.updateScheduleAutomation).toHaveBeenCalledTimes(1);

      const runRes = await server.post('/api/schedule/run', {
        hostId: 'work-laptop',
        id: 'auto-1',
      });
      expect(runRes.status).toBe(200);
      expect(rpcClient.runScheduleAutomation).toHaveBeenCalledWith({
        hostId: 'work-laptop',
        id: 'auto-1',
      });

      const removeRes = await server.post('/api/schedule/remove', {
        hostId: 'work-laptop',
        id: 'auto-1',
      });
      expect(removeRes.status).toBe(200);
      expect(await removeRes.json()).toMatchObject({ok: true, removed: true});
      expect(rpcClient.removeScheduleAutomation).toHaveBeenCalledWith({
        hostId: 'work-laptop',
        id: 'auto-1',
      });

      const wrongOrigin = await server.post('/api/schedule/run', {id: 'auto-1'}, 'https://evil.example');
      expect(wrongOrigin.status).toBe(403);
      expect(readdirSync(server.stateDir)).toEqual([]);
    } finally {
      await server.close();
    }
  });

  it('returns bot profiles with schedule rows and serves their remote avatars without loading Needs You', async () => {
    const png = Buffer.from([137, 80, 78, 71, 1, 2, 3, 4]);
    const readRemoteBotAvatar = vi.fn(async () => png);
    const fetchAllInbox = vi.fn(async () => {
      throw new Error('should not load inbox');
    });
    const rpcClient = {
      needsPairing: () => false,
      fetchSchedule: vi.fn(async () => ({
        running: [],
        once: [],
        recurring: [],
        offlineHosts: [],
        bots: {
          Juno: {
            id: 'Juno',
            orcaBotId: 'bot-juno',
            hostId: 'work-laptop',
            hostName: 'work-laptop',
            name: 'Juno',
            role: 'Bot',
            monogram: 'Ju',
            toneClass: 'bot-tone-teal',
            avatarUrl: './api/bots/Juno/avatar?rev=2',
          },
        },
        avatarPathsByBot: new Map(),
        remoteAvatarBots: new Map([
          ['Juno', {hostId: 'work-laptop', orcaBotId: 'bot-juno', rev: '2'}],
        ]),
      })),
      readRemoteBotAvatar,
      fetchAllInbox,
      updateScheduleAutomation: vi.fn(async () => ({})),
      runScheduleAutomation: vi.fn(async () => ({})),
      removeScheduleAutomation: vi.fn(async () => ({})),
    };
    const server = await startServer(rpcClient);
    try {
      const res = await fetch(`${server.base}/api/schedule?lang=en`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.bots.Juno.avatarUrl).toBe('./api/bots/Juno/avatar?rev=2');

      const avatarRes = await fetch(`${server.base}/api/bots/Juno/avatar?rev=2`);
      expect(avatarRes.status).toBe(200);
      expect(avatarRes.headers.get('content-type')).toBe('image/png');
      expect(avatarRes.headers.get('cache-control')).toBe('no-store');
      expect(Buffer.from(await avatarRes.arrayBuffer())).toEqual(png);
      expect(readRemoteBotAvatar).toHaveBeenCalledWith({
        hostId: 'work-laptop',
        orcaBotId: 'bot-juno',
        rev: '2',
      });
      expect(fetchAllInbox).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it('serves finished tasks and one task detail without reading automation.runs from the schedule list or storing served text on disk', async () => {
    const finishedRow = {
      id: 'run:auto-1:run-7',
      kind: 'run',
      title: 'Send packing list',
      repo: 'coast-guide',
      bot: 'Atlas',
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      outcome: 'failure',
      endedAt: 1_800_000_000_000,
    };
    const detail = {
      id: 'run:auto-1:run-7',
      kind: 'run',
      state: 'finished',
      outcome: 'failure',
      title: 'Send packing list',
      repo: 'coast-guide',
      bot: 'Atlas',
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      startedAt: 1_799_999_900_000,
      endedAt: 1_800_000_000_000,
      lastReport: 'Private remote report body',
      prompt: 'Private remote prompt body',
      pr: {number: 9, url: 'https://github.com/example/coast-guide/pull/9'},
      conversation: {sessionId: 'sess-remote-7', bot: 'Atlas', orcaBotId: 'bot-atlas'},
    };
    let itemResult: unknown = detail;
    const rpcClient = {
      needsPairing: () => false,
      fetchSchedule: vi.fn(async () => ({
        running: [],
        once: [],
        recurring: [],
        finished: [finishedRow],
        bots: {},
        offlineHosts: [],
      })),
      fetchScheduleFinished: vi.fn(async () => ({finished: [finishedRow], offlineHosts: ['work-laptop']})),
      fetchScheduleItemDetail: vi.fn(async () => itemResult),
    };
    const server = await startServer(rpcClient);
    const logs: string[] = [];
    const spies = ['log', 'info', 'warn', 'error'].map((name) =>
      vi.spyOn(console, name as 'log').mockImplementation((...args: unknown[]) => {
        logs.push(args.map(String).join(' '));
      }),
    );
    try {
      const listRes = await fetch(`${server.base}/api/schedule?lang=en`);
      expect(listRes.status).toBe(200);
      const list = await listRes.json();
      expect(list.finished).toEqual([finishedRow]);
      expect(JSON.stringify(list)).not.toContain('Private remote');
      expect(rpcClient.fetchScheduleFinished).not.toHaveBeenCalled();
      expect(rpcClient.fetchScheduleItemDetail).not.toHaveBeenCalled();

      const finishedRes = await fetch(`${server.base}/api/schedule/finished?lang=en`);
      expect(finishedRes.status).toBe(200);
      expect(finishedRes.headers.get('cache-control')).toContain('no-store');
      expect(await finishedRes.json()).toMatchObject({ok: true, finished: [finishedRow], offlineHosts: ['work-laptop']});
      expect(rpcClient.fetchScheduleFinished).toHaveBeenCalledWith({locale: 'en'});

      const detailRes = await fetch(`${server.base}/api/schedule/item?hostId=work-laptop&id=run%3Aauto-1%3Arun-7&lang=ja`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.headers.get('cache-control')).toContain('no-store');
      expect(await detailRes.json()).toEqual({ok: true, item: detail});
      expect(rpcClient.fetchScheduleItemDetail).toHaveBeenCalledWith({
        hostId: 'work-laptop',
        id: 'run:auto-1:run-7',
        locale: 'ja',
      });

      itemResult = null;
      const notFound = await fetch(`${server.base}/api/schedule/item?hostId=local&id=run%3Aauto-1%3Arun-7`);
      expect(notFound.status).toBe(404);
      const missing = await fetch(`${server.base}/api/schedule/item?hostId=local`);
      expect(missing.status).toBe(400);
      expect(readdirSync(server.stateDir)).toEqual([]);
      expect(logs.join('\n')).not.toContain('Private remote');
    } finally {
      spies.forEach((spy) => spy.mockRestore());
      await server.close();
    }
  });

  it('maps finished list and detail load errors to 502', async () => {
    const rpcClient = {
      needsPairing: () => false,
      fetchSchedule: vi.fn(async () => ({running: [], once: [], recurring: [], bots: {}, offlineHosts: []})),
      fetchScheduleFinished: vi.fn(async () => {
        throw new Error('finished unavailable');
      }),
      fetchScheduleItemDetail: vi.fn(async () => {
        throw new Error('detail unavailable');
      }),
    };
    const server = await startServer(rpcClient);
    try {
      const finishedRes = await fetch(`${server.base}/api/schedule/finished`);
      expect(finishedRes.status).toBe(502);
      expect(await finishedRes.json()).toMatchObject({ok: false, error: 'finished unavailable'});
      const detailRes = await fetch(`${server.base}/api/schedule/item?hostId=local&id=run%3Aauto-1%3Arun-7`);
      expect(detailRes.status).toBe(502);
      expect(await detailRes.json()).toMatchObject({ok: false, error: 'detail unavailable'});
    } finally {
      await server.close();
    }
  });

  it('returns needsPairing without calling Orca and maps schedule load errors to 502', async () => {
    const unpaired = {
      needsPairing: () => true,
      fetchSchedule: vi.fn(async () => {
        throw new Error('should not be called');
      }),
    };
    const server = await startServer(unpaired);
    try {
      const res = await fetch(`${server.base}/api/schedule`);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        ok: true,
        needsPairing: true,
        running: [],
        once: [],
        recurring: [],
        offlineHosts: [],
      });
      expect(unpaired.fetchSchedule).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }

    const failing = {
      needsPairing: () => false,
      fetchSchedule: vi.fn(async () => {
        throw new Error('Orca unavailable');
      }),
    };
    const failingServer = await startServer(failing);
    try {
      const res = await fetch(`${failingServer.base}/api/schedule`);
      expect(res.status).toBe(502);
      expect(await res.json()).toMatchObject({ok: false, error: 'Orca unavailable'});
    } finally {
      await failingServer.close();
    }
  });
});

describe('Demo schedule client', () => {
  it('keeps schedule data and operations in memory, with English default and Japanese translations', async () => {
    const clock = 1_800_000_000_000;
    const demo = createDemoRpcClient({now: () => clock});
    const en = await demo.fetchSchedule({locale: 'en'});
    expect(en.running.length).toBeGreaterThan(0);
    expect(en.once.length).toBeGreaterThan(0);
    expect(en.recurring.length).toBeGreaterThan(0);
    expect(en.finished.length).toBeGreaterThan(0);
    expect(JSON.stringify(en)).not.toMatch(/[\u3040-\u30ff]/);
    expect(JSON.stringify(en.finished)).not.toContain('prompt');
    expect(JSON.stringify(en.finished)).not.toContain('lastReport');
    const demoFinished = await demo.fetchScheduleFinished({locale: 'en'});
    expect(demoFinished.finished.length).toBeGreaterThanOrEqual(en.finished.length);
    expect(demoFinished.finished.some((row: {outcome: string}) => row.outcome === 'failure')).toBe(true);
    expect(demoFinished.finished.some((row: {outcome: string}) => row.outcome === 'success')).toBe(true);
    expect(JSON.stringify(demoFinished)).not.toMatch(/[\u3040-\u30ff]/);
    const demoBots = new Set(['Atlas', 'Nova', 'Scout', null]);
    for (const row of demoFinished.finished as Array<{bot: string | null; hostName?: string}>) {
      expect(demoBots.has(row.bot)).toBe(true);
      expect(['local', 'work-laptop']).toContain(row.hostName);
    }
    const runningDetail = await demo.fetchScheduleItemDetail({
      hostId: en.running[0].hostId,
      id: en.running[0].id,
    });
    expect(runningDetail).toMatchObject({id: en.running[0].id, state: 'running'});
    expect(runningDetail?.prompt.length).toBeGreaterThan(0);
    expect(runningDetail?.lastReport.length).toBeGreaterThan(0);
    const finishedDetail = await demo.fetchScheduleItemDetail({
      hostId: demoFinished.finished[0].hostId,
      id: demoFinished.finished[0].id,
    });
    expect(finishedDetail).toMatchObject({id: demoFinished.finished[0].id, state: 'finished'});
    expect(finishedDetail?.lastReport.length).toBeGreaterThan(0);
    expect(en.once.map((row: {dueAt: number}) => row.dueAt)).toEqual(
      [...en.once].map((row: {dueAt: number}) => row.dueAt).sort((a, b) => a - b),
    );

    const ja = await demo.fetchSchedule({locale: 'ja'});
    expect(JSON.stringify(ja)).toMatch(/[\u3040-\u30ff]/);

    const target = en.once[1] as {id: string; hostId: string};
    await demo.updateScheduleAutomation({
      hostId: target.hostId,
      id: target.id,
      dueAt: clock + 9 * 3600_000,
      enabled: false,
      memo: 'Shorten the checklist',
    });
    const afterUpdate = await demo.fetchSchedule({locale: 'en'});
    const updated = afterUpdate.once.find((row: {id: string}) => row.id === target.id) as {
      dueAt: number;
      enabled: boolean;
      prompt: string;
    };
    expect(updated.dueAt).toBe(clock + 9 * 3600_000);
    expect(updated.enabled).toBe(false);
    expect(updated.prompt).toContain(SCHEDULE_MEMO_HEADING);
    expect(updated.prompt).toContain('Shorten the checklist');

    const run = await demo.runScheduleAutomation({hostId: target.hostId, id: target.id});
    expect(run.runId).toBeTruthy();
    const removed = await demo.removeScheduleAutomation({hostId: target.hostId, id: target.id});
    expect(removed.removed).toBe(true);
    const afterRemove = await demo.fetchSchedule({locale: 'en'});
    expect(afterRemove.once.some((row: {id: string}) => row.id === target.id)).toBe(false);
  });
});
