import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir, hostname } from 'node:os';
import { join } from 'node:path';
import { ompProviderName, runOmpCommand as runOmpCli } from './ompCli.mjs';
import { createUsageLedger, dateKeyAt, readLatestCodexRateLimits } from './usageLedger.mjs';
import { createUsageService, UsageFetchError } from './usageFetch.mjs';

const GRACE_MS = 300;
const FRESH_WAIT_MS = 2800;
const DAY_MS = 86400_000;

const WINDOW_LABELS_BY_MINUTES = new Map([
  [300, '5h window'],
  [10080, 'Weekly'],
  [43200, '30d window'],
]);

function isRecord(val) {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function resolvePlanOverride(plans, def) {
  if (!isRecord(plans)) return null;
  const wanted = new Set(
    [def.name, def.key, def.id].filter((value) => typeof value === 'string').map((value) => value.toLowerCase()),
  );
  for (const [name, value] of Object.entries(plans)) {
    if (isRecord(value) && wanted.has(name.toLowerCase())) return value;
  }
  return null;
}

function clampPct(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  return Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;
}

function parseIsoMs(val) {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return val < 1e12 ? val * 1000 : val;
  }
  if (typeof val === 'string' && val.trim()) {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

async function readJsonOrNull(filePath) {
  try {
    const txt = await readFile(filePath, 'utf8');
    return JSON.parse(txt);
  } catch {
    return null;
  }
}

async function readDotEnvOrEmpty(filePath) {
  try {
    const txt = await readFile(filePath, 'utf8');
    const env = {};
    for (const rawLine of txt.split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key && val) env[key] = val;
    }
    return env;
  } catch {
    return {};
  }
}

function extractPiKey(authJson, provider) {
  if (!isRecord(authJson)) return null;
  const entry = authJson[provider];
  if (!isRecord(entry) || entry.type !== 'api_key') return null;
  const key = typeof entry.key === 'string' ? entry.key.trim() : '';
  if (!key || key.startsWith('!') || key.includes('$')) return null;
  return key;
}

function bearerHeaders(apiKey, extra = {}) {
  return {Authorization: `Bearer ${apiKey}`, ...extra};
}

function parseOpenKodoUsage(b, nowMs) {
  const windows = [];
  if (typeof b.window_5h_used_pct === 'number') {
    windows.push({
      id: '5h',
      label: '5h window',
      usedPercent: clampPct(b.window_5h_used_pct),
      resetsAt: parseIsoMs(b.resets_5h_at),
      windowMinutes: 300,
    });
  }
  if (typeof b.window_7d_used_pct === 'number') {
    windows.push({
      id: 'weekly',
      label: '7d window',
      usedPercent: clampPct(b.window_7d_used_pct),
      resetsAt: parseIsoMs(b.resets_7d_at),
      windowMinutes: 10080,
    });
  }
  if (typeof b.plan_used_pct === 'number') {
    const periodEnd = parseIsoMs(b.period_end);
    windows.push({
      id: 'monthly',
      label: 'Monthly',
      usedPercent: clampPct(b.plan_used_pct),
      resetsAt: periodEnd !== null && periodEnd - nowMs > 32 * DAY_MS ? null : periodEnd,
      windowMinutes: null,
    });
  }
  const remUsd =
    typeof b.credits_remaining_micros === 'number'
      ? Math.round((b.credits_remaining_micros / 1_000_000) * 100) / 100
      : null;
  const limUsd =
    typeof b.credits_included_micros === 'number'
      ? Math.round((b.credits_included_micros / 1_000_000) * 100) / 100
      : null;
  return {
    plan: typeof b.plan === 'string' ? b.plan : null,
    note: null,
    windows,
    creditsRemainingUsd: remUsd,
    creditsLimitUsd: limUsd,
  };
}

async function loadOpenKodoValue({apiKey, requestJson, now}) {
  const body = await requestJson('https://api.openkodo.ai/api/plugin/usage', {
    headers: bearerHeaders(apiKey),
  });
  if (!isRecord(body)) throw new UsageFetchError('invalid');
  return parseOpenKodoUsage(body, now());
}

async function loadCommandCodeValue({apiKey, requestJson}) {
  const base = 'https://api.commandcode.ai';
  const headers = bearerHeaders(apiKey);
  let orgId = null;
  try {
    const who = await requestJson(`${base}/alpha/whoami?limits=1`, {headers});
    orgId =
      isRecord(who) && isRecord(who.org) && typeof who.org.id === 'string' ? who.org.id : null;
  } catch (err) {
    if (
      err instanceof UsageFetchError &&
      (err.kind === 'login' ||
        err.kind === 'rate-limit' ||
        err.kind === 'timeout' ||
        err.kind === 'network')
    ) {
      throw err;
    }
  }
  const q = orgId ? `?orgId=${encodeURIComponent(orgId)}` : '';
  const [credBody, subBody, sumBody] = await Promise.all([
    requestJson(`${base}/v1/billing/credits${q}`, {headers}),
    requestJson(`${base}/alpha/billing/subscriptions${q}`, {headers}).catch(() => null),
    requestJson(`${base}/v1/usage/summary${q}`, {headers}).catch(() => null),
  ]);
  if (!isRecord(credBody)) throw new UsageFetchError('invalid');

  let plan = null;
  let periodEndMs = null;
  if (isRecord(subBody) && isRecord(subBody.data)) {
    const rawPlan = String(subBody.data.planId || '');
    plan = rawPlan.startsWith('individual-')
      ? rawPlan.slice('individual-'.length).toUpperCase()
      : rawPlan
        ? rawPlan.toUpperCase()
        : null;
    periodEndMs = parseIsoMs(subBody.data.currentPeriodEnd);
  }
  const windows = [];
  const lim = credBody.windowLimits;
  if (isRecord(lim) && lim.limited !== false) {
    for (const [field, id, label] of [
      ['fiveHour', '5h', '5h window'],
      ['weekly', 'weekly', 'Weekly'],
    ]) {
      const w = lim[field];
      if (isRecord(w) && typeof w.used === 'number' && typeof w.cap === 'number' && w.cap > 0) {
        windows.push({
          id,
          label,
          usedPercent: clampPct((w.used / w.cap) * 100),
          resetsAt: parseIsoMs(w.resetAt),
          windowMinutes: id === '5h' ? 300 : 10080,
        });
      }
    }
  }

  let remUsd = null;
  let monthlyRem = null;
  if (isRecord(credBody.credits)) {
    let sum = 0;
    let any = false;
    for (const k of ['monthlyCredits', 'purchasedCredits', 'freeCredits']) {
      if (typeof credBody.credits[k] === 'number' && Number.isFinite(credBody.credits[k])) {
        sum += credBody.credits[k];
        any = true;
      }
    }
    if (any) remUsd = Math.round(sum * 100) / 100;
    if (typeof credBody.credits.monthlyCredits === 'number') {
      monthlyRem = credBody.credits.monthlyCredits;
    }
  }

  const spentMonthly =
    isRecord(sumBody) && typeof sumBody.totalMonthlyCredits === 'number'
      ? sumBody.totalMonthlyCredits
      : null;
  const inferredPool =
    monthlyRem !== null && spentMonthly !== null ? Math.round(monthlyRem + spentMonthly) : null;

  if (inferredPool && inferredPool > 0 && monthlyRem !== null) {
    const usedMonthly = Math.max(0, inferredPool - monthlyRem);
    windows.push({
      id: 'monthly',
      label: 'Monthly',
      usedPercent: clampPct((usedMonthly / inferredPool) * 100),
      resetsAt: periodEndMs,
      windowMinutes: null,
    });
  }

  return {
    plan: plan || null,
    note: null,
    windows,
    creditsRemainingUsd: remUsd,
    creditsLimitUsd: inferredPool,
  };
}

async function loadOpenCodeGoValue({apiKey, requestJson}) {
  const headers = bearerHeaders(apiKey);
  let body;
  try {
    body = await requestJson('https://opencode.ai/zen/go/v1/usage', {headers});
  } catch (err) {
    const wrongPath =
      err instanceof UsageFetchError && err.kind === 'http' && (err.status === 400 || err.status === 404);
    if (!wrongPath) throw err;
    body = await requestJson('https://opencode.ai/inference/go/v1/usage', {headers});
  }
  if (!isRecord(body)) throw new UsageFetchError('invalid');
  const usage = isRecord(body.usage) ? body.usage : body;
  const windows = [];
  for (const [k, entry] of Object.entries(usage)) {
    if (!isRecord(entry)) continue;
    const pct =
      typeof entry.usedPercent === 'number'
        ? entry.usedPercent
        : typeof entry.percent === 'number'
          ? entry.percent
          : typeof entry.used === 'number' && typeof entry.limit === 'number' && entry.limit > 0
            ? (entry.used / entry.limit) * 100
            : null;
    if (pct !== null) {
      const fiveHour = k === 'fiveHour' || k === '5h' || k === 'session' || k === 'rolling';
      const weekly = k === 'weekly' || k === '7d';
      const monthly = k === 'monthly' || k === '30d';
      windows.push({
        id: k,
        label: fiveHour ? '5h window' : weekly ? 'Weekly' : monthly ? 'Monthly' : k,
        usedPercent: clampPct(pct),
        resetsAt: parseIsoMs(entry.resetsAt ?? entry.resetAt),
        windowMinutes: fiveHour ? 300 : weekly ? 10080 : monthly ? 43200 : null,
      });
    }
  }
  return {
    plan: null,
    note: null,
    windows,
    creditsRemainingUsd: null,
    creditsLimitUsd: null,
  };
}

function buildOllamaValue({body7d, body30d, cooldownUntilMs, timeZone = null}) {
  const used7dUsd =
    body7d && typeof body7d.totals.usage_usd === 'number'
      ? Math.round(body7d.totals.usage_usd * 100) / 100
      : null;
  const used30dUsd =
    body30d && typeof body30d.totals.usage_usd === 'number'
      ? Math.round(body30d.totals.usage_usd * 100) / 100
      : null;

  const dailyBuckets = {};
  const rawBuckets = Array.isArray(body30d?.buckets)
    ? body30d.buckets
    : Array.isArray(body7d?.buckets)
      ? body7d.buckets
      : [];
  for (const b of rawBuckets) {
    if (!isRecord(b) || typeof b.from !== 'string' || typeof b.usage_usd !== 'number') continue;
    const ms = Date.parse(b.from);
    if (!Number.isFinite(ms)) continue;
    const untilMs = typeof b.until === 'string' ? Date.parse(b.until) : NaN;
    // Ollama returns UTC day buckets; the midpoint puts each bucket on the local date
    // holding most of its usage without shifting full UTC days back by one day.
    const anchorMs = Number.isFinite(untilMs) && untilMs > ms ? ms + (untilMs - ms) / 2 : ms;
    const key = dateKeyAt(anchorMs, timeZone);
    dailyBuckets[key] = Math.round(((dailyBuckets[key] || 0) + b.usage_usd) * 100) / 100;
  }

  const windows = [];
  if (used7dUsd !== null) {
    windows.push({
      id: '7d',
      label: `7d spend ($${used7dUsd.toFixed(2)})`,
      usedPercent: null,
      resetsAt: null,
      windowMinutes: null,
    });
  }
  if (used30dUsd !== null) {
    windows.push({
      id: 'monthly',
      label: `30d spend ($${used30dUsd.toFixed(2)})`,
      usedPercent: null,
      resetsAt: null,
      windowMinutes: null,
    });
  }
  if (cooldownUntilMs) {
    windows.push({
      id: 'cooldown',
      label: 'Limit reached',
      usedPercent: 100,
      resetsAt: cooldownUntilMs,
      windowMinutes: null,
    });
  }

  return {
    plan: null,
    note: null,
    windows,
    creditsRemainingUsd: null,
    creditsLimitUsd: null,
    dailyBuckets,
  };
}

async function loadOllamaValue({apiKey, cooldownUntilMs, requestJson, timeZone = null}) {
  const headers = bearerHeaders(apiKey);
  const results = await Promise.allSettled([
    requestJson('https://ollama.com/api/usage', {headers}),
    requestJson('https://ollama.com/api/usage?range=30d', {headers}),
  ]);
  const validBody = (result) => {
    if (result.status !== 'fulfilled') return null;
    const body = result.value;
    return isRecord(body) && isRecord(body.totals) ? body : null;
  };
  const body7d = validBody(results[0]);
  const body30d = validBody(results[1]);
  if (!body30d && !body7d) {
    const errors = results
      .filter((r) => r.status === 'rejected')
      .map((r) => r.reason)
      .filter((e) => e instanceof UsageFetchError);
    const preferred =
      errors.find((e) => e.kind === 'login') ||
      errors.find((e) => e.kind === 'rate-limit') ||
      errors[0];
    throw preferred || new UsageFetchError('invalid');
  }
  return buildOllamaValue({body7d, body30d, cooldownUntilMs, timeZone});
}

export async function fetchOllamaProvider(
  apiKey,
  hostName,
  cooldownUntilMs,
  fetchImpl,
  nowMs,
  timeZone = null,
) {
  const headers = bearerHeaders(apiKey);
  const fetchOne = async (url) => {
    const resp = await fetchImpl(url, {headers});
    if (!resp.ok) throw new UsageFetchError('http', {status: resp.status});
    return resp.json();
  };
  const results = await Promise.allSettled([
    fetchOne('https://ollama.com/api/usage'),
    fetchOne('https://ollama.com/api/usage?range=30d'),
  ]);
  const validBody = (result) => {
    if (result.status !== 'fulfilled') return null;
    const body = result.value;
    return isRecord(body) && isRecord(body.totals) ? body : null;
  };
  const body7d = validBody(results[0]);
  const body30d = validBody(results[1]);
  if (!body30d && !body7d) {
    return {
      provider: {
        id: `ollama-${hostName}`,
        name: 'Ollama Cloud',
        source: 'external',
        hostName,
        configured: true,
        error: cooldownUntilMs ? 'Cooling down' : 'Fetch failed (invalid)',
        plan: null,
        windows: cooldownUntilMs
          ? [{id: 'cooldown', label: 'Cooldown', usedPercent: 100, resetsAt: cooldownUntilMs}]
          : [],
        creditsRemainingUsd: null,
        creditsLimitUsd: null,
        updatedAt: nowMs,
      },
      dailyBuckets: {},
    };
  }
  const value = buildOllamaValue({body7d, body30d, cooldownUntilMs, timeZone});
  return {
    provider: {
      id: `ollama-${hostName}`,
      name: 'Ollama Cloud',
      source: 'external',
      hostName,
      configured: true,
      error: null,
      plan: value.plan,
      note: value.note,
      windows: value.windows,
      creditsRemainingUsd: value.creditsRemainingUsd,
      creditsLimitUsd: value.creditsLimitUsd,
      updatedAt: nowMs,
    },
    dailyBuckets: value.dailyBuckets,
  };
}

function ompUsedFraction(amount) {
  if (!isRecord(amount)) return null;
  const num = (value) =>
    typeof value === 'number' && Number.isFinite(value) ? value : null;
  const usedFraction = num(amount.usedFraction);
  if (usedFraction !== null) return usedFraction;
  const used = num(amount.used);
  const limit = num(amount.limit);
  if (used !== null && limit !== null && limit > 0) return used / limit;
  if (amount.unit === 'percent' && used !== null) return used / 100;
  const remainingFraction = num(amount.remainingFraction);
  if (remainingFraction !== null) return Math.max(0, 1 - remainingFraction);
  return null;
}

function parseOmpUsageValue(payload) {
  if (!isRecord(payload) || !Array.isArray(payload.reports)) {
    throw new UsageFetchError('invalid');
  }
  const byProvider = new Map();
  for (const report of payload.reports) {
    if (!isRecord(report) || typeof report.provider !== 'string' || !Array.isArray(report.limits)) {
      continue;
    }
    const name = ompProviderName(report.provider);
    if (!name) continue;
    let entry = byProvider.get(report.provider);
    if (!entry) {
      entry = {provider: report.provider, name, plan: null, windows: new Map()};
      byProvider.set(report.provider, entry);
    }
    const meta = isRecord(report.metadata) ? report.metadata : null;
    if (
      !entry.plan &&
      meta &&
      typeof meta.subscriptionPlan === 'string' &&
      meta.subscriptionPlan.trim()
    ) {
      entry.plan = meta.subscriptionPlan.trim();
    }
    for (const limit of report.limits) {
      if (!isRecord(limit)) continue;
      const fraction = ompUsedFraction(limit.amount);
      if (fraction === null) continue;
      const win = isRecord(limit.window) ? limit.window : {};
      const scope = isRecord(limit.scope) ? limit.scope : {};
      const windowId =
        (typeof win.id === 'string' && win.id) ||
        (typeof scope.windowId === 'string' && scope.windowId) ||
        null;
      if (!windowId) continue;
      const durationMs =
        typeof win.durationMs === 'number' && Number.isFinite(win.durationMs) && win.durationMs > 0
          ? win.durationMs
          : null;
      const windowMinutes = durationMs !== null ? durationMs / 60_000 : null;
      const fallbackLabel =
        typeof win.label === 'string' && win.label.trim() ? win.label.trim() : 'Usage window';
      const label =
        (windowMinutes !== null && WINDOW_LABELS_BY_MINUTES.get(windowMinutes)) || fallbackLabel;
      const candidate = {
        id: windowId,
        label,
        usedPercent: clampPct(Math.max(0, fraction) * 100),
        resetsAt: parseIsoMs(win.resetsAt),
        windowMinutes,
      };
      const key = durationMs !== null ? `d:${durationMs}` : `w:${windowId}`;
      const previous = entry.windows.get(key);
      if (!previous || candidate.usedPercent > previous.usedPercent) {
        entry.windows.set(key, candidate);
      }
    }
  }
  const providers = [];
  for (const entry of byProvider.values()) {
    const minutes = (win) => win.windowMinutes ?? Number.POSITIVE_INFINITY;
    const windows = [...entry.windows.values()].sort((a, b) => {
      const diff = minutes(a) - minutes(b);
      if (Number.isNaN(diff) || diff === 0) return a.id.localeCompare(b.id);
      return diff;
    });
    if (windows.length === 0) continue;
    providers.push({provider: entry.provider, name: entry.name, plan: entry.plan, windows});
  }
  return {providers};
}

function withOmpWindowCosts(ledger, providerId, windows, nowMs) {
  const providerName = ompProviderName(providerId);
  if (!providerName || !Array.isArray(windows) || windows.length === 0) return windows;
  return windows.map((win) => {
    if (
      !win ||
      typeof win.resetsAt !== 'number' ||
      !Number.isFinite(win.resetsAt) ||
      typeof win.windowMinutes !== 'number' ||
      !Number.isFinite(win.windowMinutes) ||
      win.windowMinutes <= 0
    ) {
      return win;
    }
    const fromMs = win.resetsAt - win.windowMinutes * 60_000;
    if (fromMs >= win.resetsAt || fromMs > nowMs) return win;
    const spend = ledger.getWindowSpend(providerName, fromMs, win.resetsAt);
    if (typeof spend !== 'number' || !Number.isFinite(spend)) return win;
    return {...win, localCostUsd: Math.round(spend * 100) / 100};
  });
}

async function loadOmpUsageValue({homeDir, signal, runOmp}) {
  let stdout;
  try {
    stdout = await runOmp(['usage', '--json', '--redact'], {homeDir, signal});
  } catch (err) {
    if (signal?.aborted) throw new UsageFetchError('timeout');
    throw err instanceof UsageFetchError ? err : new UsageFetchError('network');
  }
  let payload;
  try {
    payload = JSON.parse(stdout);
  } catch {
    throw new UsageFetchError('invalid');
  }
  return parseOmpUsageValue(payload);
}

export async function collectOmpPushPayload({
  label = hostname(),
  homeDir = homedir(),
  stateDir = null,
  now = () => Date.now(),
  timeZone = null,
  xdgConfigHome = null,
  runOmpCommand = runOmpCli,
  loadOmpModels,
} = {}) {
  const usage = await loadOmpUsageValue({
    homeDir,
    signal: AbortSignal.timeout(15_000),
    runOmp: runOmpCommand,
  });
  const pass =
    usage.providers.find((item) => item.provider === 'stencil') ??
    usage.providers.find((item) => item.name === 'Oh My Pi Pass');
  if (!pass || !Array.isArray(pass.windows) || pass.windows.length === 0) {
    throw new Error('No Oh My Pi Pass usage was found on this device');
  }
  const resolvedStateDir = stateDir || join(homeDir, '.local', 'state', 'orca-bot-chat');
  const usageConfigPath = join(
    xdgConfigHome || join(homeDir, '.config'),
    'orca-bot-chat',
    'usage.json',
  );
  const ledger = createUsageLedger({
    homeDir,
    stateDir: resolvedStateDir,
    now,
    timeZone,
    loadOmpModels,
    usageConfigPath,
  });
  await ledger.warmUp();
  const windows = withOmpWindowCosts(ledger, 'stencil', pass.windows, now());
  return {
    label: String(label || hostname()).trim(),
    windows: windows.map((win) => ({
      id: win.id,
      label: win.label,
      usedPercent: win.usedPercent,
      resetsAt: win.resetsAt ?? null,
      windowMinutes: win.windowMinutes ?? null,
      ...(typeof win.localCostUsd === 'number' ? {localCostUsd: win.localCostUsd} : {}),
    })),
  };
}

async function fetchOpenDesignControlPlane(controlKey, workspaceIdHint, requestJson) {
  const base = 'https://amr-api.open-design.ai';
  const headers = bearerHeaders(controlKey);
  let wsId = workspaceIdHint;
  if (!wsId) {
    const ws = await requestJson(`${base}/api/v1/workspaces/current`, {headers});
    wsId =
      isRecord(ws) && (ws.activeWorkspaceId || ws.workspaceId)
        ? String(ws.activeWorkspaceId || ws.workspaceId)
        : null;
  }
  if (!wsId) return null;
  const pre = await requestJson(
    `${base}/api/v1/workspaces/${encodeURIComponent(wsId)}/billing/preflight`,
    {headers: {...headers, 'x-vela-workspace-id': wsId}},
  );
  if (!isRecord(pre)) return null;
  const cp = isRecord(pre.codingPlan) ? pre.codingPlan : pre;
  const rawWins = Array.isArray(cp.windows) ? cp.windows : [];
  const windows = [];
  for (const w of rawWins) {
    if (!isRecord(w)) continue;
    const dur = Number(w.durationSeconds || 0);
    const used = Number(w.usedCredits ?? w.used ?? 0);
    const limit = Number(w.limitCredits ?? w.limit ?? 0);
    if (limit <= 0) continue;
    const id = dur === 18000 ? '5h' : dur === 604800 ? '7d' : `w-${dur}`;
    const label = dur === 18000 ? '5h window' : dur === 604800 ? '7d window' : 'Usage window';
    windows.push({
      id,
      label,
      usedPercent: clampPct((used / limit) * 100),
      resetsAt: parseIsoMs(w.resetsAt),
      windowMinutes: dur > 0 ? dur / 60 : null,
    });
  }
  if (windows.length === 0) return null;
  return {
    windows,
    balanceUsd:
      typeof pre.balanceUsd === 'number' ? Math.round(pre.balanceUsd * 100) / 100 : null,
  };
}

async function loadOpenDesignValue({controlKey, workspaceId, requestJson}) {
  if (controlKey) {
    const live = await fetchOpenDesignControlPlane(controlKey, workspaceId, requestJson);
    if (!live) throw new UsageFetchError('invalid');
    return {
      plan: null,
      note: null,
      windows: live.windows,
      creditsRemainingUsd: live.balanceUsd,
      creditsLimitUsd: null,
    };
  }
  return {
    plan: null,
    note: 'API key configured',
    windows: [],
    creditsRemainingUsd: null,
    creditsLimitUsd: null,
  };
}

function isMemoryOnlyProviderItem(item) {
  return item?.memoryOnly === true;
}

function accountKeyFor(item) {
  if (typeof item.accountFingerprint === 'string' && item.accountFingerprint.trim()) {
    return item.accountFingerprint.trim();
  }
  return `fallback:${item.name}::${typeof item.plan === 'string' ? item.plan : ''}`;
}

function hostSegments(hostName) {
  if (typeof hostName !== 'string') return [];
  return hostName
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean);
}

function coversOldCard(fresh, old) {
  if (fresh.name !== old.name) return false;
  if (accountKeyFor(fresh) === accountKeyFor(old)) return true;
  const oldHosts = hostSegments(old.hostName);
  if (oldHosts.length === 0) return false;
  const freshHosts = new Set(hostSegments(fresh.hostName));
  return oldHosts.every((host) => freshHosts.has(host));
}

function normalizeOrcaItem(raw, nowMs) {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
  if (!Array.isArray(raw.windows) || raw.windows.length === 0) return null;
  const windows = [];
  for (const w of raw.windows) {
    if (!isRecord(w) || typeof w.usedPercent !== 'number') continue;
    const id = typeof w.id === 'string' ? w.id : '';
    if (!id) continue;
    windows.push({
      id,
      label: typeof w.label === 'string' ? w.label : id,
      usedPercent: clampPct(w.usedPercent),
      resetsAt: typeof w.resetsAt === 'number' ? w.resetsAt : null,
      windowMinutes:
        typeof w.windowMinutes === 'number' &&
        Number.isFinite(w.windowMinutes) &&
        w.windowMinutes > 0
          ? w.windowMinutes
          : null,
    });
  }
  if (windows.length === 0) return null;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : nowMs;
  const plan = typeof raw.plan === 'string' ? raw.plan : null;
  return {
    id: raw.id,
    name: raw.name,
    source: 'orca',
    hostName: typeof raw.hostName === 'string' ? raw.hostName : undefined,
    ...(raw.memoryOnly === true ? {memoryOnly: true} : {}),
    accountFingerprint: accountKeyFor({name: raw.name, plan, accountFingerprint: raw.accountFingerprint}),
    configured: true,
    error: null,
    plan,
    windows,
    creditsRemainingUsd:
      typeof raw.creditsRemainingUsd === 'number' ? raw.creditsRemainingUsd : null,
    creditsLimitUsd: typeof raw.creditsLimitUsd === 'number' ? raw.creditsLimitUsd : null,
    updatedAt,
  };
}

function readOrcaItems(value) {
  if (!isRecord(value) || !Array.isArray(value.items)) return [];
  return value.items.filter((item) => isRecord(item) && typeof item.id === 'string');
}

function mergeOrcaItems(freshItems, previousItems) {
  if (freshItems.length === 0) {
    return previousItems.map((item) => ({...item, preserved: true}));
  }
  const merged = freshItems.map((item) => ({...item, preserved: false}));
  const seen = new Set(freshItems.map((item) => item.id));
  for (const old of previousItems) {
    if (seen.has(old.id)) continue;
    if (freshItems.some((fresh) => coversOldCard(fresh, old))) continue;
    merged.push({...old, preserved: true});
  }
  return merged;
}

export function createUsageCollector({
  rpcClient,
  homeDir = homedir(),
  stateDir = join(homedir(), '.local', 'state', 'orca-bot-chat'),
  platform = process.platform,
  xdgConfigHome = process.env.XDG_CONFIG_HOME,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  hostName = hostname(),
  timeZone = null,
  runOmpCommand = runOmpCli,
  loadOmpModels,
  usagePushStore = null,
  log = (line) => console.log(line),
  timeoutMs = 4_000,
  ttlMs = 60_000,
  graceMs = GRACE_MS,
} = {}) {
  const usageConfigPath = join(
    xdgConfigHome || join(homeDir, '.config'),
    'orca-bot-chat',
    'usage.json',
  );
  const ledger = createUsageLedger({
    homeDir,
    stateDir,
    now,
    timeZone,
    loadOmpModels,
    usageConfigPath,
  });
  ledger.warmUp();
  const services = new Map();

  function serviceFor(def) {
    let service = services.get(def.id);
    if (!service) {
      service = createUsageService({
        id: def.id,
        name: def.name,
        stateDir,
        persist: def.persist !== false,
        toStored: def.toStored ?? null,
        now,
        fetchImpl,
        timeoutMs,
        ttlMs,
        log,
      });
      services.set(def.id, service);
    }
    return service;
  }

  return async function collectUsage({ fresh = false } = {}) {
    const nowMs = now();
    const freshDeadline = fresh ? Date.now() + FRESH_WAIT_MS : 0;
    const openKodoCfgPath =
      platform === 'darwin'
        ? join(homeDir, 'Library', 'Application Support', 'openkodo', 'config.json')
        : join(xdgConfigHome || join(homeDir, '.config'), 'openkodo', 'config.json');

    const orcaDef =
      typeof rpcClient?.fetchOrcaUsage === 'function'
        ? {
            id: 'orca',
            name: 'Orca',
            persist: true,
            toStored: (value) => {
              const items = readOrcaItems(value)
                .filter((item) => !isMemoryOnlyProviderItem(item))
                .map((item) => {
                  const {accountFingerprint: _accountFingerprint, ...stored} = item;
                  return stored;
                });
              return items.length > 0 ? {items} : null;
            },
          }
        : null;
    const orcaService = orcaDef ? serviceFor(orcaDef) : null;
    const orcaLoad = async ({now: readNow, previous}) => {
      const fetched = await rpcClient.fetchOrcaUsage(readNow());
      if (!Array.isArray(fetched)) throw new UsageFetchError('invalid');
      const freshItems = [];
      for (const raw of fetched) {
        const normalized = normalizeOrcaItem(raw, readNow());
        if (normalized) freshItems.push(normalized);
      }
      return {items: mergeOrcaItems(freshItems, readOrcaItems(previous))};
    };

    const [
      cmdJson,
      okJson,
      piAuth,
      dshEnv,
      amrConfig,
      codexLimits,
      usageConfig,
      initialOrcaState,
    ] = await Promise.all([
      readJsonOrNull(join(homeDir, '.commandcode', 'auth.json')),
      readJsonOrNull(openKodoCfgPath),
      readJsonOrNull(join(homeDir, '.pi', 'agent', 'auth.json')),
      readDotEnvOrEmpty(join(homeDir, '.dsh', '.env')),
      readJsonOrNull(join(homeDir, '.amr', 'config.json')),
      readLatestCodexRateLimits(join(homeDir, '.codex'), nowMs),
      readJsonOrNull(usageConfigPath),
      orcaService
        ? orcaService.read({load: orcaLoad, force: fresh, waitMs: 0})
        : Promise.resolve(null),
    ]);
    const planOverrides = isRecord(usageConfig) && isRecord(usageConfig.plans) ? usageConfig.plans : null;

    const cmdKey =
      (isRecord(cmdJson) && typeof cmdJson.apiKey === 'string' && cmdJson.apiKey.trim()) ||
      extractPiKey(piAuth, 'command-code') ||
      dshEnv.COMMAND_CODE_API_KEY ||
      null;

    const okKey =
      (isRecord(okJson) && typeof okJson.api_key === 'string' && okJson.api_key.trim()) ||
      extractPiKey(piAuth, 'openkodo');

    const ocKey =
      extractPiKey(piAuth, 'opencode-go') || dshEnv.OPENCODE_GO_API_KEY || null;

    const odKey = extractPiKey(piAuth, 'opendesign');
    const odControlKey =
      (isRecord(amrConfig) &&
        typeof amrConfig.controlKey === 'string' &&
        amrConfig.controlKey.trim()) ||
      process.env.OPENDESIGN_CONTROL_KEY ||
      null;
    const ollamaKey = extractPiKey(piAuth, 'ollama');

    const initialOrcaItems = readOrcaItems(initialOrcaState?.value);
    const hasOrcaOpenCodeGo = initialOrcaItems.some(
      (p) => String(p.name || '').toLowerCase() === 'opencode go',
    );

    const externalDefs = [];
    if (okKey) {
      externalDefs.push({
        key: 'ok',
        id: `openkodo-${hostName}`,
        name: 'OpenKodo',
        source: 'external',
        hostName,
        persist: true,
        base: {plan: null, windows: [], creditsRemainingUsd: null, creditsLimitUsd: null},
        load: ({requestJson, now: readNow}) =>
          loadOpenKodoValue({apiKey: okKey, requestJson, now: readNow}),
      });
    }
    if (cmdKey) {
      externalDefs.push({
        key: 'cmd',
        id: `command-code-${hostName}`,
        name: 'Command Code',
        source: 'external',
        hostName,
        persist: true,
        base: {plan: null, windows: [], creditsRemainingUsd: null, creditsLimitUsd: null},
        load: ({requestJson}) => loadCommandCodeValue({apiKey: cmdKey, requestJson}),
      });
    }
    if (ocKey && !hasOrcaOpenCodeGo) {
      externalDefs.push({
        key: 'oc',
        id: `opencode-go-${hostName}`,
        name: 'OpenCode Go',
        source: 'external',
        hostName,
        persist: true,
        base: {plan: null, windows: [], creditsRemainingUsd: null, creditsLimitUsd: null},
        load: ({requestJson}) => loadOpenCodeGoValue({apiKey: ocKey, requestJson}),
      });
    }
    if (existsSync(join(homeDir, '.omp', 'agent', 'agent.db'))) {
      externalDefs.push({
        key: 'omp',
        id: `omp-usage-${hostName}`,
        name: 'omp',
        source: 'external',
        hostName,
        persist: true,
        load: ({signal}) => loadOmpUsageValue({homeDir, signal, runOmp: runOmpCommand}),
      });
    }
    if (ollamaKey) {
      externalDefs.push({
        key: 'ollama',
        id: `ollama-${hostName}`,
        name: 'Ollama Cloud',
        source: 'external',
        hostName,
        persist: true,
        base: {plan: null, windows: [], creditsRemainingUsd: null, creditsLimitUsd: null},
        load: ({requestJson}) =>
          loadOllamaValue({
            apiKey: ollamaKey,
            cooldownUntilMs: null,
            requestJson,
            timeZone,
          }),
      });
    }

    // Start every provider together so a slow Orca does not eat the shared wait budget.
    const externalEntries = externalDefs.map((def) => ({def, service: serviceFor(def), state: null}));
    const initialExternalStates = await Promise.all(
      externalEntries.map(({def, service}) =>
        service.read({load: def.load, force: fresh, waitMs: 0}),
      ),
    );
    for (let i = 0; i < externalEntries.length; i += 1) {
      externalEntries[i].state = initialExternalStates[i];
    }

    const ollamaEntry = externalEntries.find((entry) => entry.def.key === 'ollama');
    const ollamaValue = isRecord(ollamaEntry?.state.value) ? ollamaEntry.state.value : null;
    const externalDailyByProvider = {};
    if (
      ollamaValue &&
      isRecord(ollamaValue.dailyBuckets) &&
      Object.keys(ollamaValue.dailyBuckets).length > 0
    ) {
      externalDailyByProvider['Ollama Cloud'] = ollamaValue.dailyBuckets;
    }

    const ledgerSnap = await ledger.getSnapshot({
      nowMs,
      fresh,
      externalDailyByProvider,
    });

    let odEntry = null;
    if (odKey) {
      const odDef = {
        key: 'od',
        id: `opendesign-${hostName}`,
        name: 'OpenDesign',
        source: 'external',
        hostName,
        persist: true,
        base: {
          plan: null,
          windows: [],
          creditsRemainingUsd: null,
          creditsLimitUsd: null,
        },
        load: ({requestJson}) =>
          loadOpenDesignValue({
            controlKey: odControlKey,
            workspaceId: isRecord(amrConfig) ? amrConfig.workspaceId : null,
            requestJson,
          }),
      };
      const service = serviceFor(odDef);
      odEntry = {def: odDef, service, state: null};
      odEntry.state = await service.read({load: odDef.load, force: fresh, waitMs: 0});
    }

    const waitDeadline = fresh ? freshDeadline : Date.now() + graceMs;
    const waitRemainingMs = () => Math.max(0, waitDeadline - Date.now());
    const [finalOrcaState, ...finalExternalStates] = await Promise.all([
      orcaService ? orcaService.read({waitMs: waitRemainingMs()}) : Promise.resolve(null),
      ...externalEntries.map((entry) => entry.service.read({waitMs: waitRemainingMs()})),
      ...(odEntry ? [odEntry.service.read({waitMs: waitRemainingMs()})] : []),
    ]);
    for (let i = 0; i < externalEntries.length; i += 1) {
      externalEntries[i].state = finalExternalStates[i];
    }
    if (odEntry) {
      odEntry.state = finalExternalStates[externalEntries.length];
    }

    const finalOllamaEntry = externalEntries.find((entry) => entry.def.key === 'ollama');
    const finalOllamaValue = isRecord(finalOllamaEntry?.state?.value)
      ? finalOllamaEntry.state.value
      : null;
    const finalDailyByProvider = {};
    if (
      finalOllamaValue &&
      isRecord(finalOllamaValue.dailyBuckets) &&
      Object.keys(finalOllamaValue.dailyBuckets).length > 0
    ) {
      finalDailyByProvider['Ollama Cloud'] = finalOllamaValue.dailyBuckets;
    }
    const effectiveLedgerSnap =
      Object.keys(finalDailyByProvider).length > 0
        ? await ledger.getSnapshot({nowMs, externalDailyByProvider: finalDailyByProvider})
        : ledgerSnap;

    const days = effectiveLedgerSnap.dailyUsage.days;
    const todayMap = days[days.length - 1]?.byProvider ?? {};
    const yesterdayMap = days[days.length - 2]?.byProvider ?? {};
    const addDaily = (prov) => ({
      ...prov,
      todayUsd: todayMap[prov.name] ?? 0,
      yesterdayUsd: yesterdayMap[prov.name] ?? 0,
      recentDaily: days.slice(-7).map((d) => ({
        date: d.date,
        usd: d.byProvider[prov.name] ?? 0,
      })),
    });

    const orcaItems = readOrcaItems(finalOrcaState?.value);
    const enrichedOrca = orcaItems.map((item) => {
      const updatedAt =
        typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
          ? item.updatedAt
          : (finalOrcaState?.updatedAt ?? null);
      const error = finalOrcaState?.error === 'login' ? 'login' : null;
      let windows = Array.isArray(item.windows) ? item.windows : [];
      if (item.name === 'Codex') {
        const codexPrimary = codexLimits?.primary ?? null;
        const codexWeekly =
          [codexLimits?.primary, codexLimits?.secondary].find(
            (w) => w?.windowMinutes === 10080,
          ) ?? null;
        windows = windows.map((w) => {
          const minutes =
            w.id === '5h'
              ? (codexPrimary?.windowMinutes ?? null)
              : w.id === 'weekly'
                ? (codexWeekly?.windowMinutes ?? null)
                : null;
          const label = minutes !== null ? WINDOW_LABELS_BY_MINUTES.get(minutes) : undefined;
          return {
            ...w,
            windowMinutes: minutes,
            ...(label ? {label} : {}),
          };
        });
        if (codexWeekly && !windows.some((w) => w.id === 'weekly')) {
          windows = [
            ...windows,
            {
              id: 'weekly',
              label: 'Weekly',
              usedPercent: codexWeekly.usedPercent,
              resetsAt: codexWeekly.resetsAt,
              windowMinutes: 10080,
            },
          ];
        }
      }
      const memoryOnly = isMemoryOnlyProviderItem(item);
      return {
        id: item.id,
        name: item.name,
        source: 'orca',
        hostName: item.hostName,
        configured: true,
        error,
        plan: item.plan ?? null,
        windows,
        creditsRemainingUsd: item.creditsRemainingUsd ?? null,
        creditsLimitUsd: item.creditsLimitUsd ?? null,
        updatedAt,
        pending: Boolean(finalOrcaState?.fetching),
        ...(memoryOnly ? {memoryOnly: true} : {}),
      };
    });

    function buildExternalProvider(entry, state) {
      const {def} = entry;
      const value = isRecord(state?.value) ? state.value : {};
      const base = def.base ?? {};
      const override = resolvePlanOverride(planOverrides, def);
      const ownPlan = Object.prototype.hasOwnProperty.call(value, 'plan')
        ? value.plan
        : (base.plan ?? null);
      const plan =
        ownPlan ?? (isRecord(override) && typeof override.plan === 'string' ? override.plan : null);
      const ownLimit =
        typeof value.creditsLimitUsd === 'number'
          ? value.creditsLimitUsd
          : typeof base.creditsLimitUsd === 'number'
            ? base.creditsLimitUsd
            : null;
      const creditsLimitUsd =
        ownLimit ??
        (isRecord(override) && typeof override.creditsLimitUsd === 'number'
          ? override.creditsLimitUsd
          : null);
      return {
        id: def.id,
        name: def.name,
        source: def.source,
        hostName: def.hostName,
        configured: true,
        error: state?.error ?? null,
        plan,
        note: typeof value.note === 'string' ? value.note : null,
        windows: Array.isArray(value.windows) ? value.windows : [],
        creditsRemainingUsd:
          typeof value.creditsRemainingUsd === 'number'
            ? value.creditsRemainingUsd
            : typeof base.creditsRemainingUsd === 'number'
              ? base.creditsRemainingUsd
              : null,
        creditsLimitUsd,
        updatedAt: state?.updatedAt ?? null,
        pending: Boolean(state?.fetching),
        ...(def.memoryOnly ? {memoryOnly: true} : {}),
      };
    }

    const orcaHasOpenCodeGo = enrichedOrca.some(
      (prov) => String(prov.name || '').toLowerCase() === 'opencode go',
    );
    const externalByKey = new Map(externalEntries.map((entry) => [entry.def.key, entry]));
    const externalList = [
      externalByKey.get('ok'),
      odEntry,
      externalByKey.get('ollama'),
      externalByKey.get('cmd'),
      orcaHasOpenCodeGo ? null : externalByKey.get('oc'),
    ]
      .filter(Boolean)
      .map((entry) => buildExternalProvider(entry, entry.state));

    const cardDeviceKey = (name, device) =>
      `${String(name || '').toLowerCase()}\u0000${String(device || '').trim().toLowerCase()}`;
    const ompEntry = externalByKey.get('omp');
    const ompValue = isRecord(ompEntry?.state?.value) ? ompEntry.state.value : null;
    const takenNames = new Set(
      [...enrichedOrca, ...externalList].map((prov) => String(prov.name || '').toLowerCase()),
    );
    const takenDevices = new Set(
      [...enrichedOrca, ...externalList].map((prov) => cardDeviceKey(prov.name, prov.hostName)),
    );
    for (const item of Array.isArray(ompValue?.providers) ? ompValue.providers : []) {
      if (
        !isRecord(item) ||
        typeof item.provider !== 'string' ||
        typeof item.name !== 'string' ||
        !item.name
      ) {
        continue;
      }
      const nameKey = item.name.toLowerCase();
      if (takenNames.has(nameKey)) continue;
      takenNames.add(nameKey);
      takenDevices.add(cardDeviceKey(item.name, hostName));
      externalList.push({
        id: `omp-${item.provider}-${hostName}`,
        name: item.name,
        source: 'external',
        hostName,
        configured: true,
        error: ompEntry?.state?.error ?? null,
        plan: typeof item.plan === 'string' ? item.plan : null,
        note: null,
        windows: withOmpWindowCosts(
          ledger,
          item.provider,
          Array.isArray(item.windows) ? item.windows : [],
          nowMs,
        ),
        creditsRemainingUsd: null,
        creditsLimitUsd: null,
        updatedAt: ompEntry?.state?.updatedAt ?? null,
        pending: Boolean(ompEntry?.state?.fetching),
      });
    }
    const pushedOmp = typeof usagePushStore?.list === 'function' ? usagePushStore.list() : [];
    for (const entry of pushedOmp) {
      if (!isRecord(entry) || typeof entry.label !== 'string' || !entry.label.trim()) continue;
      if (!Array.isArray(entry.windows) || entry.windows.length === 0) continue;
      const deviceKey = cardDeviceKey('Oh My Pi Pass', entry.label);
      if (takenDevices.has(deviceKey)) continue;
      takenDevices.add(deviceKey);
      externalList.push({
        id: `usage-push-${encodeURIComponent(entry.label)}-${hostName}`,
        name: 'Oh My Pi Pass',
        source: 'external',
        hostName: entry.label,
        configured: true,
        error: null,
        plan: null,
        note: null,
        windows: entry.windows.map((win) => ({...win})),
        creditsRemainingUsd: null,
        creditsLimitUsd: null,
        updatedAt:
          typeof entry.receivedAt === 'number' && Number.isFinite(entry.receivedAt)
            ? entry.receivedAt
            : null,
        pending: false,
        memoryOnly: true,
        pushed: true,
      });
    }

    const providers = [...enrichedOrca, ...externalList].map(addDaily);
    const pending = Boolean(
      finalOrcaState?.fetching ||
        externalEntries.some((entry) => entry.state?.fetching) ||
        odEntry?.state?.fetching,
    );

    return {
      updatedAt: nowMs,
      indexing: effectiveLedgerSnap.indexing,
      pending,
      dailyUsage: effectiveLedgerSnap.dailyUsage,
      providers,
    };
  };
}
