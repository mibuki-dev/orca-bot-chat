import {execFileSync} from 'node:child_process';
import {appendFileSync, closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync, writeSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {afterEach, describe, expect, it} from 'vitest';
import {classifyAndPriceTurn, createUsageLedger, dateKeyAt, localDateKeys} from './usageLedger.mjs';

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, {recursive: true, force: true});
  }
});

const LEDGER_MODULE_URL = pathToFileURL(join(process.cwd(), 'server', 'usageLedger.mjs')).href;

function makeHome() {
  const homeDir = mkdtempSync(join(tmpdir(), 'usage-ledger-test-'));
  tempDirs.push(homeDir);
  const stateDir = join(homeDir, 'state');
  return {homeDir, stateDir};
}

type TurnFixture = {
  id: string;
  model: string;
  requestedModel?: string;
  timestamp: string;
  inputTokens: number;
  cacheRead?: number;
  cacheWrite?: number;
  outputTokens: number;
};

function writeOmpSession(homeDir: string, relPath: string, lines: unknown[], mtimeMs: number) {
  const file = join(homeDir, '.omp', relPath);
  mkdirSync(dirname(file), {recursive: true});
  writeFileSync(
    file,
    `${lines.map((line) => (typeof line === 'string' ? line : JSON.stringify(line))).join('\n')}\n`,
  );
  const stamp = new Date(mtimeMs);
  utimesSync(file, stamp, stamp);
  return file;
}

function writeTurnsHome(homeDir: string, turns: TurnFixture[], mtimeMs: number) {
  const dir = join(homeDir, '.claude', 'projects', 'sample-project');
  mkdirSync(dir, {recursive: true});
  const file = join(dir, 'session.jsonl');
  const lines = turns.map((turn) =>
    JSON.stringify({
      type: 'assistant',
      message: {
        id: turn.id,
        model: turn.model,
        usage: {
          input_tokens: turn.inputTokens,
          cache_read_input_tokens: turn.cacheRead ?? 0,
          cache_creation_input_tokens: turn.cacheWrite ?? 0,
          output_tokens: turn.outputTokens,
        },
      },
      ...(turn.requestedModel ? {requestedModel: turn.requestedModel} : {}),
      timestamp: turn.timestamp,
    }),
  );
  writeFileSync(file, `${lines.join('\n')}\n`);
  const stamp = new Date(mtimeMs);
  utimesSync(file, stamp, stamp);
  return file;
}

describe('usage ledger dates and company classification', () => {
  it('uses the running machine time zone for day boundaries and differs for Tokyo, San Francisco, and London', () => {
    const nowMs = Date.parse('2026-12-27T17:00:00.000Z');
    const turnAt = Date.parse('2026-12-27T08:30:00.000Z');
    const cases = [
      {tz: 'Asia/Tokyo', todayKey: '2026-12-28', yesterdayKey: '2026-12-27', todayUsd: 0, yesterdayUsd: 4},
      {tz: 'America/Los_Angeles', todayKey: '2026-12-27', yesterdayKey: '2026-12-26', todayUsd: 4, yesterdayUsd: 0},
      {tz: 'Europe/London', todayKey: '2026-12-27', yesterdayKey: '2026-12-26', todayUsd: 4, yesterdayUsd: 0},
    ];

    for (const c of cases) {
      const {homeDir, stateDir} = makeHome();
      writeTurnsHome(
        homeDir,
        [
          {
            id: 'msg_tz',
            model: 'claude-opus-5-6',
            timestamp: new Date(turnAt).toISOString(),
            inputTokens: 1_000_000,
            outputTokens: 0,
          },
        ],
        nowMs - 3600_000,
      );
      const script = `
        import {createUsageLedger, localDateKeys} from ${JSON.stringify(LEDGER_MODULE_URL)};
        const homeDir = process.env.TEST_HOME;
        const stateDir = process.env.TEST_STATE;
        const nowMs = Number(process.env.TEST_NOW);
        const ledger = createUsageLedger({homeDir, stateDir, now: () => nowMs});
        await ledger.warmUp();
        const snap = await ledger.getSnapshot({nowMs});
        console.log(JSON.stringify({
          todayKey: snap.todayKey,
          yesterdayKey: snap.yesterdayKey,
          todayUsd: snap.dailyUsage.todayUsd,
          yesterdayUsd: snap.dailyUsage.yesterdayUsd,
          keys: localDateKeys(nowMs, 3),
        }));
      `;
      const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
        env: {
          ...process.env,
          TZ: c.tz,
          TEST_HOME: homeDir,
          TEST_STATE: stateDir,
          TEST_NOW: String(nowMs),
        },
        encoding: 'utf8',
      });
      const result = JSON.parse(stdout.trim().split('\n').at(-1) ?? '{}');
      expect(result, c.tz).toMatchObject({
        todayKey: c.todayKey,
        yesterdayKey: c.yesterdayKey,
        todayUsd: c.todayUsd,
        yesterdayUsd: c.yesterdayUsd,
      });
      expect(result.keys, c.tz).toHaveLength(3);
      expect(result.keys.at(-1), c.tz).toBe(c.todayKey);
      expect(new Set(result.keys).size, c.tz).toBe(3);
    }
  });

  it('changes date keys by chosen time zone and stays consecutive across DST', () => {
    const epoch = Date.parse('2026-12-27T16:30:00.000Z');
    expect(dateKeyAt(epoch, 'Asia/Tokyo')).toBe('2026-12-28');
    expect(dateKeyAt(epoch, 'America/Los_Angeles')).toBe('2026-12-27');
    expect(dateKeyAt(epoch, 'Europe/London')).toBe('2026-12-27');
    expect(localDateKeys(epoch, 3, 'Asia/Tokyo')).toEqual([
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
    ]);

    for (const [nowIso, tz] of [
      ['2026-03-15T12:00:00.000Z', 'America/Los_Angeles'],
      ['2026-04-05T12:00:00.000Z', 'Europe/London'],
    ] as const) {
      const keys = localDateKeys(Date.parse(nowIso), 28, tz);
      expect(keys).toHaveLength(28);
      expect(new Set(keys).size).toBe(28);
      for (let i = 1; i < keys.length; i += 1) {
        const prev = Date.parse(`${keys[i - 1]}T00:00:00.000Z`);
        const curr = Date.parse(`${keys[i]}T00:00:00.000Z`);
        expect(curr - prev, `${tz} ${keys[i - 1]} -> ${keys[i]}`).toBe(86400_000);
      }
    }
  });

  it('does not infer company from time and labels unknown-company models by model name', () => {
    const tokens = {inp: 1_000_000, cr: 0, cw: 0, out: 0};
    const times = [
      '2026-12-28T01:00:00.000Z',
      '2026-12-28T11:00:00.000Z',
      '2026-12-27T01:00:00.000Z',
      '2026-12-23T01:00:00.000Z',
    ];
    for (const iso of times) {
      const priced = classifyAndPriceTurn(
        {model: 'deepseek-v4.1-flash-1214', epochMs: Date.parse(iso), ...tokens},
        'Asia/Tokyo',
      );
      expect(priced, iso).not.toBeNull();
      expect(priced?.provider, iso).toBe('DeepSeek V4.1 Flash (company unknown)');
      expect(priced?.costUsd, iso).toBeCloseTo(0.3, 12);
      expect(priced?.dateKey, iso).toBe(dateKeyAt(Date.parse(iso), 'Asia/Tokyo'));
    }
    const withCacheInInput = classifyAndPriceTurn(
      {
        model: 'deepseek-v4.1-flash-1214',
        epochMs: Date.parse('2026-12-28T01:00:00.000Z'),
        inp: 1_500_000,
        cr: 1_000_000,
        cw: 0,
        out: 0,
      },
      'Asia/Tokyo',
    );
    expect(withCacheInInput?.costUsd).toBeCloseTo(0.156, 12);

    const epoch = Date.parse('2026-12-27T08:30:00.000Z');
    const priced = (model: string) =>
      classifyAndPriceTurn({model, epochMs: epoch, ...tokens}, 'Asia/Tokyo')?.provider ?? null;
    expect(priced('opendesign/deepseek-v4.1-flash-1214')).toBe('OpenDesign');
    expect(priced('deepseek-v4.1-flash:1214')).toBe('Ollama Cloud');
    expect(priced('deepseek-v4.1-flash')).toBe('OpenCode Go');
    expect(priced('deepseek/deepseek-v4.1-flash')).toBe('Command Code');
    expect(priced('claude-opus-5-6')).toBe('Claude');
    expect(priced('gpt-6.3-astra')).toBe('Codex');
    expect(priced('gemini-helium')).toBe('Antigravity');
  });

  it('classifies unfamiliar claude models as Claude and keeps unknown models in Other models', async () => {
    const epoch = Date.parse('2026-12-28T01:00:00.000Z');
    const tokens = {inp: 1_000_000, cr: 0, cw: 0, out: 0};
    const claude = classifyAndPriceTurn(
      {model: 'claude-example-9', epochMs: epoch, ...tokens},
      'Asia/Tokyo',
    );
    expect(claude?.provider).toBe('Claude');
    expect(claude?.costUsd).toBeCloseTo(2, 12);

    const unknown = classifyAndPriceTurn(
      {model: 'example-model-9', epochMs: epoch, ...tokens},
      'Asia/Tokyo',
    );
    expect(unknown?.provider).toBe('Other models');
    expect(unknown?.costUsd).toBeCloseTo(0.3, 12);

    const prefixedClaude = classifyAndPriceTurn(
      {model: 'anthropic/claude-opus-5.6', epochMs: epoch, ...tokens},
      'Asia/Tokyo',
    );
    expect(prefixedClaude?.provider).toBe('Claude');
    expect(prefixedClaude?.costUsd).toBeCloseTo(4, 12);
    const regionClaude = classifyAndPriceTurn(
      {model: 'us.anthropic.claude-sonnet-5-6', epochMs: epoch, ...tokens},
      'Asia/Tokyo',
    );
    expect(regionClaude?.provider).toBe('Claude');
    expect(regionClaude?.costUsd).toBeCloseTo(2, 12);
    expect(
      classifyAndPriceTurn(
        {model: 'google/gemini-3-pro', epochMs: epoch, ...tokens},
        'Asia/Tokyo',
      )?.provider,
    ).toBe('Antigravity');

    expect(
      classifyAndPriceTurn({model: 'claude-saga-6-1', epochMs: epoch, ...tokens}, 'Asia/Tokyo')
        ?.provider,
    ).toBe('Claude');
    expect(
      classifyAndPriceTurn(
        {model: 'claude-3-5-sonnet-20241022', epochMs: epoch, ...tokens},
        'Asia/Tokyo',
      )?.provider,
    ).toBe('Claude');
    expect(
      classifyAndPriceTurn({model: 'claude-instant-1.2', epochMs: epoch, ...tokens}, 'Asia/Tokyo')
        ?.provider,
    ).toBe('Claude');
    const relay = classifyAndPriceTurn(
      {model: 'claude-relay', epochMs: epoch, ...tokens},
      'Asia/Tokyo',
    );
    expect(relay?.provider).toBe('Other models');
    expect(relay?.costUsd).toBeCloseTo(0.3, 12);

    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-28T13:00:00.000Z');
    writeTurnsHome(
      homeDir,
      [
        {
          id: 'msg_claude_unknown',
          model: 'claude-example-9',
          timestamp: '2026-12-28T01:00:00.000Z',
          inputTokens: 1_000_000,
          outputTokens: 0,
        },
        {
          id: 'msg_other_unknown',
          model: 'example-model-9',
          timestamp: '2026-12-28T02:00:00.000Z',
          inputTokens: 1_000_000,
          outputTokens: 0,
        },
      ],
      nowMs - 3600_000,
    );
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
    });
    await ledger.warmUp();
    const snapshot = await ledger.getSnapshot({nowMs});
    const today = snapshot.dailyUsage.days.at(-1);
    expect(today?.byProvider).toEqual({Claude: 2, 'Other models': 0.3});
    expect(today?.totalUsd).toBe(2.3);
    expect(snapshot.dailyUsage.total28dUsd).toBe(2.3);
  });

  it('prices current Claude families from the official list prices', () => {
    const epoch = Date.parse('2026-12-28T01:00:00.000Z');
    const cost = (model: string, inp = 0, cr = 0, cw = 0, out = 0) =>
      classifyAndPriceTurn({model, epochMs: epoch, inp, cr, cw, out}, 'Asia/Tokyo')?.costUsd ?? null;
    const full = (model: string) => cost(model, 1_000_000, 1_000_000, 1_000_000, 1_000_000);

    expect(full('claude-fable-5-2')).toBeCloseTo(8 + 0.2 + 10 + 40, 12);
    expect(full('claude-opus-5-6')).toBeCloseTo(4 + 0.2 + 5 + 20, 12);
    expect(full('claude-opus-5-5')).toBeCloseTo(4 + 0.2 + 5 + 20, 12);
    expect(full('claude-opus-4-5')).toBeCloseTo(5 + 0.5 + 6.25 + 25, 12);
    expect(full('claude-sonnet-5-6')).toBeCloseTo(2 + 0.1 + 2.5 + 10, 12);
    expect(full('claude-sonnet-5-5')).toBeCloseTo(2 + 0.1 + 2.5 + 10, 12);
    expect(full('claude-sonnet-5')).toBeCloseTo(2 + 0.2 + 2.5 + 10, 12);
    expect(full('claude-sonnet-4-6')).toBeCloseTo(3 + 0.3 + 3.75 + 15, 12);
    expect(full('claude-haiku-4-5')).toBeCloseTo(1 + 0.1 + 1.25 + 5, 12);

    expect(cost('claude-haiku-5-5', 100_000, 0, 0, 0)).toBeCloseTo(0.01, 12);
    expect(cost('claude-haiku-5-5', 0, 100_000, 0, 0)).toBeCloseTo(0.001, 12);
    expect(cost('claude-haiku-5-5', 0, 0, 100_000, 0)).toBeCloseTo(0.0125, 12);
    expect(cost('claude-haiku-5-5', 0, 0, 0, 1_000_000)).toBeCloseTo(0.5, 10);
    expect(cost('claude-haiku-5-5', 100_001, 0, 0, 1_000_000)).toBeCloseTo(2.5500005, 12);
    // Unknown claude-* models use the Sonnet 5.6 list price ($2 input / $0.10 cache read / $2.50 cache write / $10 output).
    expect(full('claude-example-9')).toBeCloseTo(2 + 0.1 + 2.5 + 10, 12);
  });

  it('uses requestedModel prefixes and modelCompanies to identify the company and its price', () => {
    const epoch = Date.parse('2026-12-28T01:00:00.000Z');
    const tokens = {inp: 1_000_000, cr: 0, cw: 0, out: 0};
    const priced = (
      requestedModel: string | null,
      model = 'deepseek-v4.1-flash-1214',
      modelCompanies: Record<string, string> | null = null,
    ) => classifyAndPriceTurn(
      {
        model,
        requestedModel,
        epochMs: epoch,
        ...tokens,
      },
      'Asia/Tokyo',
      modelCompanies,
    );

    const openDesign = priced('opendesign/deepseek-v4.1-flash-1214');
    expect(openDesign?.provider).toBe('OpenDesign');
    expect(openDesign?.costUsd).toBeCloseTo(0.15, 12);

    const omPass = priced('stencil/deepseek/deepseek-v4.1-flash');
    expect(omPass?.provider).toBe('Oh My Pi Pass');
    expect(omPass?.costUsd).toBeCloseTo(0.15, 12);

    const openKodo = priced('deepseek-v4.1-flash-1214', 'deepseek-v4.1-flash-1214', {
      'deepseek-v4.1-flash-1214': 'OpenKodo',
    });
    expect(openKodo?.provider).toBe('OpenKodo');
    expect(openKodo?.costUsd).toBeCloseTo(0.3, 12);

    const unmappedDraw = priced('draw-model');
    expect(unmappedDraw?.provider).toBe('DeepSeek V4.1 Flash (company unknown)');
    expect(unmappedDraw?.costUsd).toBeCloseTo(0.3, 12);

    const mappedDraw = priced('draw-model', 'deepseek-v4.1-flash-1214', {
      'draw-model': 'OpenCode Go',
    });
    expect(mappedDraw?.provider).toBe('OpenCode Go');
    expect(mappedDraw?.costUsd).toBeCloseTo(0.15, 12);

    const returnedModelWins = priced('draw-model', 'deepseek-v4.1-flash:1214');
    expect(returnedModelWins?.provider).toBe('Ollama Cloud');

    expect(priced('anthropic/unlisted-model', 'unlisted-model')?.provider).toBe('Other models');
    expect(priced('xai/unlisted-model', 'unlisted-model')?.provider).toBe('Other models');
  });

  it('aggregates unknown-company models into one model-named bucket in the daily breakdown and includes them in totals', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-28T13:00:00.000Z');
    writeTurnsHome(
      homeDir,
      [
        {
          id: 'msg_am',
          model: 'deepseek-v4.1-flash-1214',
          timestamp: '2026-12-28T01:00:00.000Z',
          inputTokens: 1_000_000,
          outputTokens: 0,
        },
        {
          id: 'msg_pm',
          model: 'deepseek-v4.1-flash-1214',
          timestamp: '2026-12-28T11:00:00.000Z',
          inputTokens: 1_000_000,
          outputTokens: 0,
        },
      ],
      nowMs - 3600_000,
    );
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
    });
    await ledger.warmUp();
    const snapshot = await ledger.getSnapshot({nowMs});
    expect(snapshot.todayKey).toBe('2026-12-28');
    const today = snapshot.dailyUsage.days.at(-1);
    expect(today?.byProvider).toEqual({'DeepSeek V4.1 Flash (company unknown)': 0.6});
    expect(today?.totalUsd).toBe(0.6);
    expect(snapshot.dailyUsage.total28dUsd).toBe(0.6);
  });

  it('reads requestedModel and modelCompanies from usage.json to split the daily breakdown', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-28T13:00:00.000Z');
    const configPath = join(homeDir, '.config', 'orca-bot-chat', 'usage.json');
    mkdirSync(dirname(configPath), {recursive: true});
    writeFileSync(
      configPath,
      JSON.stringify({
        plans: {OpenDesign: {plan: 'GO', creditsLimitUsd: 250}},
        modelCompanies: {'deepseek-v4.1-flash-1214': 'OpenKodo'},
      }),
    );
    writeTurnsHome(
      homeDir,
      [
        {
          id: 'msg_kodo',
          model: 'deepseek-v4.1-flash-1214',
          requestedModel: 'deepseek-v4.1-flash-1214',
          timestamp: '2026-12-28T01:00:00.000Z',
          inputTokens: 1_000_000,
          outputTokens: 0,
        },
        {
          id: 'msg_od',
          model: 'deepseek-v4.1-flash-1214',
          requestedModel: 'opendesign/deepseek-v4.1-flash-1214',
          timestamp: '2026-12-28T02:00:00.000Z',
          inputTokens: 1_000_000,
          outputTokens: 0,
        },
        {
          id: 'msg_omp',
          model: 'deepseek-v4.1-flash-1214',
          requestedModel: 'stencil/deepseek/deepseek-v4.1-flash',
          timestamp: '2026-12-28T03:00:00.000Z',
          inputTokens: 1_000_000,
          outputTokens: 0,
        },
        {
          id: 'msg_draw',
          model: 'deepseek-v4.1-flash-1214',
          requestedModel: 'draw-model',
          timestamp: '2026-12-28T04:00:00.000Z',
          inputTokens: 1_000_000,
          outputTokens: 0,
        },
      ],
      nowMs - 3600_000,
    );
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
      usageConfigPath: configPath,
    });
    await ledger.warmUp();
    const snapshot = await ledger.getSnapshot({nowMs});
    const today = snapshot.dailyUsage.days.at(-1);
    expect(today?.byProvider).toEqual({
      OpenKodo: 0.3,
      OpenDesign: 0.15,
      'Oh My Pi Pass': 0.15,
      'DeepSeek V4.1 Flash (company unknown)': 0.3,
    });
    expect(today?.totalUsd).toBe(0.9);
  });

  it('keeps previous totals available while rebuilding an old ledger cache', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-28T13:00:00.000Z');
    writeTurnsHome(
      homeDir,
      [
        {
          id: 'msg_cached',
          model: 'deepseek-v4.1-flash-1214',
          requestedModel: 'deepseek-v4.1-flash-1214',
          timestamp: '2026-12-28T01:00:00.000Z',
          inputTokens: 1_000_000,
          outputTokens: 0,
        },
      ],
      nowMs - 3600_000,
    );
    const first = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
    });
    await first.warmUp();
    expect((await first.getSnapshot({nowMs})).dailyUsage.total28dUsd).toBe(0.3);

    const configPath = join(homeDir, '.config', 'orca-bot-chat', 'usage.json');
    mkdirSync(dirname(configPath), {recursive: true});
    writeFileSync(
      configPath,
      JSON.stringify({modelCompanies: {'deepseek-v4.1-flash-1214': 'OpenKodo'}}),
    );
    const cachePath = join(stateDir, 'usage-ledger-v2.json');
    const cached = JSON.parse(readFileSync(cachePath, 'utf8'));
    for (const rec of Object.values(cached.files) as Array<{classifierTag?: string}>) {
      delete rec.classifierTag;
    }
    writeFileSync(cachePath, JSON.stringify(cached));

    const rebuilding = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
      usageConfigPath: configPath,
    });
    const warming = rebuilding.warmUp();
    const during = await rebuilding.getSnapshot({nowMs});
    expect(during.dailyUsage.total28dUsd).toBeGreaterThan(0);
    expect(during.dailyUsage.todayUsd).toBeGreaterThan(0);
    await warming;
    const after = await rebuilding.getSnapshot({nowMs});
    expect(after.dailyUsage.days.at(-1)?.byProvider).toEqual({OpenKodo: 0.3});
    const rewritten = JSON.parse(readFileSync(cachePath, 'utf8'));
    expect(
      (Object.values(rewritten.files) as Array<{classifierTag?: string}>).every(
        (rec) => typeof rec.classifierTag === 'string',
      ),
    ).toBe(true);
  });

  it('reads only appended bytes and does not double count a partial line or previous duplicates', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-28T04:00:00.000Z');
    const turnLine = (turn: TurnFixture) =>
      JSON.stringify({
        type: 'assistant',
        message: {
          id: turn.id,
          model: turn.model,
          usage: {
            input_tokens: turn.inputTokens,
            cache_read_input_tokens: turn.cacheRead ?? 0,
            cache_creation_input_tokens: turn.cacheWrite ?? 0,
            output_tokens: turn.outputTokens,
          },
        },
        timestamp: turn.timestamp,
      });
    const ts = '2026-12-28T01:00:00.000Z';
    const file = writeTurnsHome(
      homeDir,
      [{id: 'msg_a', model: 'claude-haiku-4-5', timestamp: ts, inputTokens: 1_000_000, outputTokens: 0}],
      nowMs - 3600_000,
    );
    const ledger = createUsageLedger({homeDir, stateDir, now: () => nowMs, timeZone: 'Asia/Tokyo'});
    await ledger.warmUp();
    const today = async () => (await ledger.getSnapshot({nowMs})).dailyUsage.todayUsd;
    expect(await today()).toBe(1);

    // A line still being written (without a newline) is not counted yet.
    const turnB = {id: 'msg_b', model: 'claude-haiku-4-5', timestamp: ts, inputTokens: 0, outputTokens: 1_000_000};
    appendFileSync(file, turnLine(turnB));
    await ledger.warmUp();
    expect(await today()).toBe(1);

    // Count once the newline arrives, and replace an earlier msg id if a larger output arrives.
    appendFileSync(file, '\n');
    await ledger.warmUp();
    expect(await today()).toBe(6);

    appendFileSync(file, `${turnLine({...turnB, outputTokens: 2_000_000})}\n`);
    await ledger.warmUp();
    expect(await today()).toBe(11);

    appendFileSync(file, `${turnLine({...turnB, outputTokens: 500_000})}\n`);
    await ledger.warmUp();
    expect(await today()).toBe(11);

    // A rebuilt ledger without the in-memory dedupe map still continues correctly from cache.
    appendFileSync(
      file,
      `${turnLine({id: 'msg_c', model: 'claude-haiku-4-5', timestamp: ts, inputTokens: 1_000_000, outputTokens: 0})}\n`,
    );
    const restarted = createUsageLedger({homeDir, stateDir, now: () => nowMs, timeZone: 'Asia/Tokyo'});
    await restarted.warmUp();
    expect((await restarted.getSnapshot({nowMs})).dailyUsage.todayUsd).toBe(12);
  });

  it('picks up files created and deleted after warming the ledger from directory updates', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-28T04:00:00.000Z');
    const ts = '2026-12-28T01:00:00.000Z';
    const fileA = writeTurnsHome(
      homeDir,
      [{id: 'msg_a', model: 'claude-haiku-4-5', timestamp: ts, inputTokens: 1_000_000, outputTokens: 0}],
      nowMs - 3600_000,
    );
    const dir = dirname(fileA);
    const ledger = createUsageLedger({homeDir, stateDir, now: () => nowMs, timeZone: 'Asia/Tokyo'});
    await ledger.warmUp();
    const today = async () => (await ledger.getSnapshot({nowMs})).dailyUsage.todayUsd;
    expect(await today()).toBe(1);

    const fileB = join(dir, 'second.jsonl');
    writeFileSync(
      fileB,
      `${JSON.stringify({
        type: 'assistant',
        message: {
          id: 'msg_b',
          model: 'claude-haiku-4-5',
          usage: {input_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 1_000_000},
        },
        timestamp: ts,
      })}\n`,
    );
    utimesSync(dir, new Date(nowMs + 5000), new Date(nowMs + 5000));
    await ledger.warmUp();
    expect(await today()).toBe(6);

    rmSync(fileB);
    utimesSync(dir, new Date(nowMs + 10_000), new Date(nowMs + 10_000));
    await ledger.warmUp();
    expect(await today()).toBe(1);
  });

  it('rescans instead of using stale cache from a different time zone', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-27T17:00:00.000Z');
    const file = writeTurnsHome(
      homeDir,
      [
        {
          id: 'msg_cached',
          model: 'claude-opus-5-6',
          timestamp: '2026-12-27T08:30:00.000Z',
          inputTokens: 1_000_000,
          outputTokens: 0,
        },
      ],
      nowMs - 3600_000,
    );
    const stat = statSync(file);
    mkdirSync(stateDir, {recursive: true});
    writeFileSync(
      join(stateDir, 'usage-ledger-v2.json'),
      JSON.stringify({
        version: 2,
        timeZone: 'America/Los_Angeles',
        files: {
          'sample-project/session.jsonl': {
            mtimeMs: Math.floor(stat.mtimeMs),
            size: stat.size,
            days: {'1999-01-01': {Claude: 999}},
            odEvents: [],
          },
        },
      }),
    );
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
    });
    await ledger.warmUp();
    const snapshot = await ledger.getSnapshot({nowMs});
    expect(snapshot.dailyUsage.days.some((day) => day.date === '1999-01-01')).toBe(false);
    expect(snapshot.todayKey).toBe('2026-12-28');
    expect(snapshot.dailyUsage.yesterdayUsd).toBe(4);
  });
});

describe('omp session daily usage', () => {
  it('adds recorded cost_total to daily totals and provider breakdown and ignores lines without usage', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    writeOmpSession(
      homeDir,
      'agent/sessions/proj/2026-12-27T00-00-00Z_s.jsonl',
      [
        {type: 'session', id: 's1', timestamp: '2026-12-27T04:00:00.000Z', cwd: '/work/example'},
        {
          type: 'message',
          id: 'u1',
          timestamp: '2026-12-27T04:59:00.000Z',
          message: {role: 'user', content: 'usage: not a measurement'},
        },
        {
          type: 'message',
          id: 'm1',
          timestamp: '2026-12-27T05:00:00.000Z',
          message: {
            role: 'assistant',
            provider: 'stencil',
            model: 'anthropic/claude-sonnet-5-6',
            usage: {
              input: 1_000_000,
              output: 0,
              cacheRead: 0,
              cacheWrite: 0,
              cost: {total: 2.5},
            },
            stopReason: 'stop',
          },
        },
        {
          type: 'model_usage',
          id: 'mu1',
          timestamp: '2026-12-27T06:00:00.000Z',
          purpose: 'task-label',
          provider: 'stencil',
          model: 'anthropic/claude-sonnet-5-6',
          usage: {input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: {total: 1.5}},
        },
      ],
      nowMs - 3600_000,
    );
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
      loadOmpModels: async () => ({models: []}),
    });
    await ledger.warmUp();
    const snapshot = await ledger.getSnapshot({nowMs});
    const day = snapshot.dailyUsage.days.find((d: {date: string}) => d.date === '2026-12-27');
    expect(day?.byProvider).toEqual({'Oh My Pi Pass': 4});
    expect(day?.totalUsd).toBe(4);
  });

  it('prices tokens by rate when cost_total is 0, preferring recorded amounts and zero rates', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    const turn = (id: string, timestamp: string, provider: string, model: string, input: number, total: number) => ({
      type: 'message',
      id,
      timestamp,
      message: {
        role: 'assistant',
        provider,
        model,
        usage: {input, output: 0, cacheRead: 0, cacheWrite: 0, cost: {total}},
        stopReason: 'stop',
      },
    });
    writeOmpSession(
      homeDir,
      'agent/sessions/proj/2026-12-27T00-00-00Z_s.jsonl',
      [
        turn('a1', '2026-12-27T05:00:00.000Z', 'demo', 'my-model', 1_000_000, 0),
        turn('a2', '2026-12-27T05:10:00.000Z', 'demo', 'my-model', 1_000_000, 0.25),
        turn('a3', '2026-12-27T05:20:00.000Z', 'anthropic', 'claude-opus-5-6', 1_000_000, 0),
        turn('a4', '2026-12-27T05:30:00.000Z', 'ollama', 'gpt-free', 1_000_000, 0),
        turn('a5', '2026-12-27T05:40:00.000Z', 'claude', 'claude-custom', 5_000_000, 0),
      ],
      nowMs - 3600_000,
    );
    let modelCalls = 0;
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
      loadOmpModels: async () => {
        modelCalls += 1;
        return {
          models: [
            {provider: 'demo', id: 'my-model', cost: {input: 1.5, output: 4, cacheRead: 0.1, cacheWrite: 2}},
            {provider: 'ollama', id: 'gpt-free', cost: {input: 0, output: 0, cacheRead: 0, cacheWrite: 0}},
          ],
        };
      },
    });
    await ledger.warmUp();
    const snapshot = await ledger.getSnapshot({nowMs});
    const day = snapshot.dailyUsage.days.find((d: {date: string}) => d.date === '2026-12-27');
    expect(day?.byProvider).toEqual({demo: 1.75, Claude: 4, claude: 1.5});
    expect(day?.totalUsd).toBe(7.25);
    expect(modelCalls).toBe(1);

    await ledger.getSnapshot({nowMs: nowMs + 1000, fresh: true});
    await ledger.warmUp();
    expect(modelCalls).toBe(1);
  });

  it('applies modelCompanies to omp provider and model names and prices unknown claude- relay names as Other models', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-28T13:00:00.000Z');
    const configPath = join(homeDir, '.config', 'orca-bot-chat', 'usage.json');
    mkdirSync(dirname(configPath), {recursive: true});
    writeFileSync(
      configPath,
      JSON.stringify({
        plans: {OpenDesign: {plan: 'GO'}},
        modelCompanies: {
          'relay-provider-a': 'DeepSeek V4.1 Flash (company unknown)',
          'claude-relay-b': 'Relayed Model Company',
        },
      }),
    );
    const turn = (id: string, provider: string, model: string) => ({
      type: 'message',
      id,
      timestamp: new Date(nowMs - 3600_000).toISOString(),
      message: {
        role: 'assistant',
        provider,
        model,
        usage: {input: 1_000_000, output: 0, cacheRead: 0, cacheWrite: 0, cost: {total: 0}},
        stopReason: 'stop',
      },
    });
    writeOmpSession(
      homeDir,
      'agent/sessions/proj/s.jsonl',
      [
        turn('m1', 'relay-provider-a', 'claude-relay-a'),
        turn('m2', 'custom', 'claude-relay-b'),
      ],
      nowMs - 60_000,
    );
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
      usageConfigPath: configPath,
      loadOmpModels: async () => ({models: []}),
    });
    await ledger.warmUp();
    const snapshot = await ledger.getSnapshot({nowMs});
    const day = snapshot.dailyUsage.days.find((d: {date: string}) => d.date === '2026-12-28');
    expect(day?.byProvider).toEqual({
      'DeepSeek V4.1 Flash (company unknown)': 0.3,
      'Relayed Model Company': 0.3,
    });
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain('relay-provider-a');
    expect(serialized).not.toContain('claude-relay-a');
    expect(serialized).not.toContain('claude-relay-b');
  });

  it('reads omp sessions under profiles and skips corrupted lines', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    writeOmpSession(
      homeDir,
      'profiles/worker/agent/sessions/proj/s.jsonl',
      [
        'not json {"usage":{',
        {
          type: 'model_usage',
          id: 'mu2',
          timestamp: '2026-12-27T07:00:00.000Z',
          provider: 'anthropic',
          model: 'claude-sonnet-5-6',
          usage: {input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: {total: 3}},
        },
      ],
      nowMs - 3600_000,
    );
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
      loadOmpModels: async () => ({models: []}),
    });
    await ledger.warmUp();
    const snapshot = await ledger.getSnapshot({nowMs});
    const day = snapshot.dailyUsage.days.find((d: {date: string}) => d.date === '2026-12-27');
    expect(day?.byProvider).toEqual({Claude: 3});
  });

  it('does not fetch the model list when omp is absent', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    writeTurnsHome(
      homeDir,
      [
        {
          id: 'msg_only_claude',
          model: 'claude-opus-5-6',
          timestamp: new Date(nowMs - 3600_000).toISOString(),
          inputTokens: 1_000_000,
          outputTokens: 0,
        },
      ],
      nowMs - 3600_000,
    );
    let modelCalls = 0;
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
      loadOmpModels: async () => {
        modelCalls += 1;
        return {models: []};
      },
    });
    await ledger.warmUp();
    const snapshot = await ledger.getSnapshot({nowMs});
    expect(snapshot.dailyUsage.todayUsd).toBe(4);
    expect(modelCalls).toBe(0);
  });

  it('maps omp provider ids to existing display names in the breakdown', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    const turn = (id: string, provider: string) => ({
      type: 'model_usage',
      id,
      timestamp: '2026-12-27T05:00:00.000Z',
      provider,
      model: 'm',
      usage: {input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: {total: 1}},
    });
    writeOmpSession(
      homeDir,
      'agent/sessions/proj/2026-12-27T00-00-00Z_s.jsonl',
      [
        turn('c1', 'commandcode'),
        turn('c2', 'github-copilot'),
        turn('c3', 'xai-oauth'),
        turn('c4', 'cursor'),
        turn('c5', 'xai'),
      ],
      nowMs - 3600_000,
    );
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
      loadOmpModels: async () => ({models: []}),
    });
    await ledger.warmUp();
    const snapshot = await ledger.getSnapshot({nowMs});
    const day = snapshot.dailyUsage.days.find((d: {date: string}) => d.date === '2026-12-27');
    expect(day?.byProvider).toEqual({
      'Command Code': 1,
      Cursor: 1,
      'GitHub Copilot': 1,
      Grok: 2,
    });
  });
});

describe('usage ledger memory', () => {
  it('does not retain line strings after reading large records', () => {
    const {homeDir, stateDir} = makeHome();
    const dir = join(homeDir, '.claude', 'projects', 'sample');
    mkdirSync(dir, {recursive: true});
    const file = join(dir, 'big.jsonl');
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    const pad = 'x'.repeat(100_000);
    const fd = openSync(file, 'w');
    try {
      for (let i = 0; i < 700; i += 1) {
        const line = JSON.stringify({
          type: 'assistant',
          timestamp: new Date(nowMs - 3600_000).toISOString(),
          message: {
            id: `msg_${i}`,
            model: 'claude-sonnet-5',
            usage: {
              input_tokens: 10,
              cache_read_input_tokens: 0,
              cache_creation_input_tokens: 0,
              output_tokens: 5,
            },
          },
          pad,
        });
        writeSync(fd, `${line}\n`);
      }
    } finally {
      closeSync(fd);
    }
    const script = `
      import {readFileSync} from 'node:fs';
      import {createUsageLedger} from ${JSON.stringify(LEDGER_MODULE_URL)};
      const ledger = createUsageLedger({
        homeDir: process.env.TEST_HOME,
        stateDir: process.env.TEST_STATE,
        now: () => Number(process.env.TEST_NOW),
      });
      await ledger.warmUp();
      let hwm = process.memoryUsage().rss;
      try {
        const m = /VmHWM:\\s+(\\d+) kB/.exec(readFileSync('/proc/self/status', 'utf8'));
        if (m) hwm = Number(m[1]) * 1024;
      } catch {}
      console.log(JSON.stringify({hwm}));
    `;
    const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      env: {
        ...process.env,
        TEST_HOME: homeDir,
        TEST_STATE: stateDir,
        TEST_NOW: String(nowMs),
      },
    });
    const result = JSON.parse(stdout.trim().split('\n').at(-1) ?? '{}');
    expect(result.hwm).toBeLessThan(140 * 1024 * 1024);
  });
});

describe('omp per-window local spend', () => {
  const ompTurn = (id: string, epochMs: number, provider: string, total: number) => ({
    type: 'message',
    id,
    timestamp: new Date(epochMs).toISOString(),
    message: {
      role: 'assistant',
      provider,
      model: 'deepseek/deepseek-v4.1-flash',
      usage: {input: 1, output: 1, cacheRead: 0, cacheWrite: 0, cost: {total}},
      stopReason: 'stop',
    },
  });

  it('keeps 10-second buckets and returns totals per provider for the requested range', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-28T12:00:00.000Z');
    writeOmpSession(
      homeDir,
      'agent/sessions/proj/s.jsonl',
      [
        ompTurn('t1', nowMs - 34 * 60_000, 'stencil', 1.25),
        ompTurn('t2', nowMs - 2 * 3600_000, 'stencil', 2.5),
        ompTurn('t3', nowMs - 2 * 86400_000, 'stencil', 0.75),
        ompTurn('t4', nowMs - 9 * 86400_000, 'stencil', 9),
        ompTurn('t5', nowMs - 34 * 60_000, 'openai-codex', 3),
      ],
      nowMs - 60_000,
    );
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
      loadOmpModels: async () => ({models: []}),
    });
    await ledger.warmUp();
    expect(ledger.getWindowSpend('Oh My Pi Pass', nowMs - 5 * 3600_000, nowMs)).toBeCloseTo(3.75, 6);
    expect(ledger.getWindowSpend('Oh My Pi Pass', nowMs - 7 * 86400_000, nowMs)).toBeCloseTo(4.5, 6);
    expect(ledger.getWindowSpend('Codex', nowMs - 5 * 3600_000, nowMs)).toBeCloseTo(3, 6);
    expect(ledger.getWindowSpend('Oh My Pi Pass', nowMs - 30 * 60_000, nowMs - 20 * 60_000)).toBeCloseTo(0, 6);
  });

  it('rereads omp records and returns spend even with a cache without buckets', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-28T12:00:00.000Z');
    writeOmpSession(
      homeDir,
      'agent/sessions/proj/s.jsonl',
      [ompTurn('t1', nowMs - 34 * 60_000, 'stencil', 1.25)],
      nowMs - 60_000,
    );
    const options = {
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
      loadOmpModels: async () => ({models: []}),
    };
    const ledger = createUsageLedger(options);
    await ledger.warmUp();
    const cachePath = join(stateDir, 'usage-ledger-v2.json');
    const cache = JSON.parse(readFileSync(cachePath, 'utf8'));
    for (const rec of Object.values(cache.files) as Array<Record<string, unknown>>) {
      delete rec.buckets;
    }
    writeFileSync(cachePath, JSON.stringify(cache));
    const reloaded = createUsageLedger(options);
    await reloaded.warmUp();
    expect(reloaded.getWindowSpend('Oh My Pi Pass', nowMs - 5 * 3600_000, nowMs)).toBeCloseTo(1.25, 6);
  });

  it('returns null per-window totals before cache read finishes and numbers after', async () => {
    const {homeDir, stateDir} = makeHome();
    const nowMs = Date.parse('2026-12-28T12:00:00.000Z');
    writeOmpSession(
      homeDir,
      'agent/sessions/proj/s.jsonl',
      [ompTurn('t1', nowMs - 34 * 60_000, 'stencil', 1.25)],
      nowMs - 60_000,
    );
    const ledger = createUsageLedger({
      homeDir,
      stateDir,
      now: () => nowMs,
      timeZone: 'Asia/Tokyo',
      loadOmpModels: async () => ({models: []}),
    });
    expect(ledger.getWindowSpend('Oh My Pi Pass', nowMs - 5 * 3600_000, nowMs)).toBeNull();
    await ledger.warmUp();
    expect(ledger.getWindowSpend('Oh My Pi Pass', nowMs - 5 * 3600_000, nowMs)).toBeCloseTo(1.25, 6);
  });
});
