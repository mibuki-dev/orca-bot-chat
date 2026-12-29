import {SCHEDULE_MEMO_HEADING} from './messages.mjs';

const ENVELOPE_TITLE = /^(?:─+|\[(?:Payload|Reply|Agent mail|Orca|Your MEMORY)|From:)/i;

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function cleanText(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function cleanTitle(value) {
  const text = cleanText(value);
  if (!text || ENVELOPE_TITLE.test(text)) return '';
  return text.length > 180 ? `${text.slice(0, 179)}…` : text;
}

function repoFromProjectId(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const match = value.match(/^[a-z]+:[^/]+\/(.+)$/i);
  if (match?.[1]) return match[1];
  return null;
}

export function deriveAutomationRepo(automation, reposById = new Map()) {
  const source = automation?.sourceContext;
  if (typeof source?.providerIdentity?.repo === 'string' && source.providerIdentity.repo.trim()) {
    return source.providerIdentity.repo.trim();
  }
  for (const id of [source?.repoId, automation?.projectId, automation?.runContext?.repoId]) {
    if (typeof id === 'string' && reposById.get(id)) return reposById.get(id);
  }
  const fromProject = repoFromProjectId(
    source?.projectId ?? automation?.projectId ?? automation?.runContext?.projectId,
  );
  if (fromProject) return fromProject;
  if (typeof automation?.prompt === 'string') {
    const match = automation.prompt.match(/github\.com\/[^/\s]+\/([A-Za-z0-9._-]+)/);
    if (match?.[1]) return match[1];
  }
  const runPath = automation?.runContext?.path;
  if (typeof runPath === 'string' && runPath.trim()) {
    const parts = runPath.replace(/\\/g, '/').split('/').filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return null;
}

function buildBotNameMap(bots) {
  const map = new Map();
  for (const bot of Array.isArray(bots) ? bots : []) {
    if (typeof bot?.id === 'string' && bot.id && typeof bot?.name === 'string' && bot.name) {
      map.set(bot.id, bot.name);
    }
  }
  return map;
}

function buildRepoNameMap(repos) {
  const map = new Map();
  for (const repo of Array.isArray(repos) ? repos : []) {
    const name = cleanText(repo?.displayName) || cleanText(repo?.name);
    if (typeof repo?.id === 'string' && repo.id && name) map.set(repo.id, name);
  }
  return map;
}

function sortRunning(rows) {
  return [...rows].sort((a, b) => {
    const aAt = a.startedAt ?? Number.POSITIVE_INFINITY;
    const bAt = b.startedAt ?? Number.POSITIVE_INFINITY;
    return aAt - bAt || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  });
}

function sortReservations(rows, timeKey) {
  return [...rows].sort((a, b) => {
    const aAt = a[timeKey] ?? Number.POSITIVE_INFINITY;
    const bAt = b[timeKey] ?? Number.POSITIVE_INFINITY;
    return aAt - bAt || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  });
}

function sortFinished(rows) {
  return [...rows].sort((a, b) => {
    const aAt = a.endedAt ?? Number.NEGATIVE_INFINITY;
    const bAt = b.endedAt ?? Number.NEGATIVE_INFINITY;
    return bAt - aAt || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  });
}

export function finalizeSchedule({running = [], once = [], recurring = [], finished = []}) {
  return {
    running: sortRunning(running),
    once: sortReservations(once, 'dueAt'),
    recurring: sortReservations(recurring, 'nextRunAt'),
    finished: sortFinished(finished),
  };
}

export function scheduleFinishedCutoff(now = Date.now()) {
  const cutoff = new Date(now);
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - 1);
  return cutoff.getTime();
}

function worktreeKeyOf(row) {
  return row.worktreeId || row.path || row.displayName || 'worker';
}

function agentKeyOf(agent, index) {
  return agent.paneKey || agent.address || agent.orcaSessionId || index;
}

function worktreeTaskId(row, agent, index) {
  return `worktree:${worktreeKeyOf(row)}::${agentKeyOf(agent, index)}`;
}

function worktreeTitleOf(row, agent) {
  return (
    cleanTitle(agent?.activity?.title) ||
    cleanTitle(row.automationName) ||
    cleanTitle(row.comment) ||
    cleanTitle(row.displayName) ||
    cleanTitle(row.branch) ||
    cleanTitle(row.repo) ||
    'Worker'
  );
}

function worktreeAgentFailure(agent) {
  if (agent?.interrupted === true) return true;
  const failure = agent?.failure;
  if (typeof failure === 'string' && failure.trim()) return true;
  if (failure && typeof failure === 'object') return true;
  const mainOutcome = agent?.mainAgent?.outcome;
  if (typeof mainOutcome === 'string' && mainOutcome.trim()) {
    const normalized = mainOutcome.trim().toLowerCase();
    return !['success', 'succeeded', 'completed', 'complete', 'done', 'ok'].includes(normalized);
  }
  return false;
}

function worktreeAgentOutcome(agent) {
  const state = agent?.state;
  if (
    state === 'failed' ||
    state === 'error' ||
    state === 'dispatch_failed' ||
    state === 'failed_dispatch' ||
    state === 'interrupted' ||
    state === 'cancelled' ||
    state === 'canceled' ||
    state === 'aborted'
  ) {
    return 'failure';
  }
  if (
    state === 'done' ||
    state === 'completed' ||
    state === 'complete' ||
    state === 'success' ||
    state === 'succeeded'
  ) {
    return worktreeAgentFailure(agent) ? 'failure' : 'success';
  }
  return null;
}

function runOutcome(status) {
  if (status === 'completed') return 'success';
  if (status === 'failed' || status === 'dispatch_failed' || status === 'error') return 'failure';
  return null;
}

function normalizeLinkedPr(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const number =
    finiteNumber(value.number) ??
    (typeof value.number === 'string' && /^\d+$/.test(value.number)
      ? Number.parseInt(value.number, 10)
      : null);
  const url = typeof value.url === 'string' && /^https?:\/\//i.test(value.url) ? value.url : '';
  if (number === null || !url) return null;
  return {number, url};
}

function isOrdinaryConversation(title, bot, bots) {
  const normalized = cleanText(title).toLowerCase();
  if (!normalized) return false;
  if (normalized === 'home') return true;
  if (typeof bot === 'string' && bot.trim() && normalized === bot.trim().toLowerCase()) return true;
  for (const known of Array.isArray(bots) ? bots : []) {
    if (typeof known?.name === 'string' && normalized === known.name.trim().toLowerCase()) {
      return true;
    }
  }
  return false;
}

function worktreeFinishedEntries({hostId, hostName, worktrees, bots, cutoff}) {
  const rows = [];
  const finishedWorktreeIds = new Set();
  const finishedSessions = new Set();
  for (const row of Array.isArray(worktrees) ? worktrees : []) {
    const agents = Array.isArray(row?.agents) ? row.agents : [];
    for (const [index, agent] of agents.entries()) {
      const outcome = worktreeAgentOutcome(agent);
      if (!outcome) continue;
      const endedAt = finiteNumber(agent.stateStartedAt) ?? finiteNumber(agent.updatedAt);
      if (endedAt === null || endedAt < cutoff) continue;
      const title = worktreeTitleOf(row, agent);
      const bot = typeof row.bot === 'string' && row.bot.trim() ? row.bot.trim() : null;
      if (isOrdinaryConversation(title, bot, bots)) continue;
      rows.push({
        id: worktreeTaskId(row, agent, index),
        kind: 'worktree',
        title,
        repo: cleanText(row.repo) || null,
        bot,
        hostId,
        hostName,
        outcome,
        endedAt,
      });
      finishedWorktreeIds.add(String(worktreeKeyOf(row)));
      if (row.worktreeId) finishedWorktreeIds.add(String(row.worktreeId));
      if (row.path) finishedWorktreeIds.add(String(row.path));
      if (typeof agent.orcaSessionId === 'string' && agent.orcaSessionId) {
        finishedSessions.add(agent.orcaSessionId);
      }
    }
  }
  return {rows, finishedWorktreeIds, finishedSessions};
}

function automationBotName(automation, botNames) {
  const botId = automation?.bot?.botId;
  return (
    (typeof botId === 'string' && botNames.get(botId)) ||
    cleanText(automation?.bot?.name) ||
    null
  );
}

function runEndedAt(run, outcome) {
  if (outcome === 'success') {
    return (
      finiteNumber(run.outputSnapshot?.capturedAt) ??
      finiteNumber(run.finishedAt) ??
      finiteNumber(run.startedAt) ??
      finiteNumber(run.createdAt)
    );
  }
  return (
    finiteNumber(run.startedAt) ??
    finiteNumber(run.dispatchedAt) ??
    finiteNumber(run.createdAt) ??
    finiteNumber(run.finishedAt)
  );
}

export function buildFinishedSchedule({
  hostId,
  hostName,
  automations = [],
  worktrees = [],
  bots = [],
  repos = [],
  runs = [],
  now = Date.now(),
}) {
  const cutoff = scheduleFinishedCutoff(now);
  const botNames = buildBotNameMap(bots);
  const repoNames = buildRepoNameMap(repos);
  const {rows: worktreeRows, finishedWorktreeIds, finishedSessions} = worktreeFinishedEntries({
    hostId,
    hostName,
    worktrees,
    bots,
    cutoff,
  });
  const automationsById = new Map();
  for (const automation of Array.isArray(automations) ? automations : []) {
    if (typeof automation?.id === 'string' && automation.id) {
      automationsById.set(automation.id, automation);
    }
  }
  const runRows = [];
  for (const run of Array.isArray(runs) ? runs : []) {
    if (!run || typeof run !== 'object' || typeof run.id !== 'string' || !run.id) continue;
    const outcome = runOutcome(run.status);
    if (!outcome) continue;
    const endedAt = runEndedAt(run, outcome);
    if (endedAt === null || endedAt < cutoff) continue;
    if (typeof run.chatSessionId === 'string' && finishedSessions.has(run.chatSessionId)) continue;
    if (
      typeof run.workspaceId === 'string' &&
      run.workspaceId &&
      finishedWorktreeIds.has(run.workspaceId)
    ) {
      continue;
    }
    const automation = automationsById.get(run.automationId);
    const title =
      cleanTitle(automation?.name) ||
      cleanTitle(run.automationName) ||
      cleanTitle(run.title) ||
      cleanTitle(run.automationId) ||
      cleanTitle(run.id);
    const bot = automation ? automationBotName(automation, botNames) : null;
    const repo = automation ? deriveAutomationRepo(automation, repoNames) : cleanText(run.repo) || null;
    runRows.push({
      id: `run:${run.automationId ?? automation?.id ?? 'unknown'}:${run.id}`,
      kind: 'run',
      title,
      repo,
      bot,
      hostId,
      hostName,
      outcome,
      endedAt,
    });
  }
  return sortFinished([...worktreeRows, ...runRows]);
}

function preserveText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function botIdentity(bot, bots) {
  if (!bot) return null;
  const botsList = Array.isArray(bots) ? bots : [];
  const match =
    botsList.find((entry) => entry?.name === bot) ??
    botsList.find((entry) => entry?.id === bot) ??
    null;
  return {
    bot,
    orcaBotId: match?.orcaBotId ?? match?.id ?? null,
  };
}

function conversationFor(sessionId, bot, bots) {
  if (typeof sessionId !== 'string' || !sessionId.trim()) return null;
  const identity = botIdentity(bot, bots);
  if (!identity) return null;
  return {sessionId, bot: identity.bot, orcaBotId: identity.orcaBotId};
}

export function findWorktreeAgentDetail({id, hostId, hostName, worktrees, bots}) {
  const rows = Array.isArray(worktrees) ? worktrees : [];
  const plainId = typeof id === 'string' && id.startsWith('worktree:') ? id.slice(9) : id;
  for (const row of rows) {
    const agents = Array.isArray(row?.agents) ? row.agents : [];
    for (const [index, agent] of agents.entries()) {
      const taskId = worktreeTaskId(row, agent, index);
      if (taskId !== id && worktreeTaskId(row, agent, index).slice(9) !== plainId) continue;
      const outcome = worktreeAgentOutcome(agent);
      const running = agent?.state === 'working';
      if (!running && !outcome) return null;
      const title = worktreeTitleOf(row, agent);
      const bot = typeof row.bot === 'string' && row.bot.trim() ? row.bot.trim() : null;
      if (!running && isOrdinaryConversation(title, bot, bots)) return null;
      const endedAt = running ? null : finiteNumber(agent.stateStartedAt) ?? finiteNumber(agent.updatedAt);
      const startedAt = running
        ? finiteNumber(agent.stateStartedAt) ??
          finiteNumber(agent.updatedAt) ??
          finiteNumber(row.lastActivityAt) ??
          finiteNumber(row.createdAt)
        : finiteNumber(agent.startedAt) ?? finiteNumber(row.createdAt) ?? endedAt;
      return {
        id: taskId,
        kind: 'worktree',
        state: running ? 'running' : 'finished',
        outcome: running ? null : outcome,
        title,
        repo: cleanText(row.repo) || null,
        bot,
        hostId,
        hostName,
        startedAt,
        endedAt,
        lastReport: preserveText(agent.lastAssistantMessage) || preserveText(agent.failure?.message),
        prompt: preserveText(agent.prompt),
        pr: normalizeLinkedPr(row.linkedPR),
        conversation: conversationFor(agent.orcaSessionId, bot, bots),
      };
    }
  }
  return null;
}

export function buildRunTaskDetail({
  id,
  automationId,
  run,
  automation,
  bots,
  worktrees,
  repos = [],
  hostId,
  hostName,
}) {
  if (!run || typeof run !== 'object') return null;
  const outcome = runOutcome(run.status);
  if (!outcome) return null;
  const repoNames = buildRepoNameMap(repos);
  const title =
    cleanTitle(automation?.name) ||
    cleanTitle(run.automationName) ||
    cleanTitle(run.title) ||
    cleanTitle(automationId) ||
    cleanTitle(run.id);
  const bot = automationBotName(automation, buildBotNameMap(bots));
  const repo = automation ? deriveAutomationRepo(automation, repoNames) : cleanText(run.repo) || null;
  const rows = Array.isArray(worktrees) ? worktrees : [];
  const workspaceRow =
    typeof run.workspaceId === 'string' && run.workspaceId
      ? rows.find(
          (row) =>
            String(row?.worktreeId ?? '') === run.workspaceId ||
            String(row?.path ?? '') === run.workspaceId,
        )
      : undefined;
  const endedAt = runEndedAt(run, outcome);
  const startedAt =
    finiteNumber(run.startedAt) ?? finiteNumber(run.dispatchedAt) ?? finiteNumber(run.createdAt);
  return {
    id: typeof id === 'string' && id ? id : `run:${automationId}:${run.id}`,
    kind: 'run',
    state: 'finished',
    outcome,
    title,
    repo,
    bot,
    hostId,
    hostName,
    startedAt,
    endedAt,
    lastReport:
      outcome === 'success'
        ? preserveText(run.outputSnapshot?.content)
        : preserveText(run.error) || preserveText(run.outputSnapshot?.content),
    prompt: preserveText(automation?.prompt),
    pr: normalizeLinkedPr(workspaceRow?.linkedPR),
    conversation: conversationFor(run.chatSessionId, bot, bots),
  };
}

export function normalizeHostSchedule({
  hostId,
  hostName,
  automations = [],
  worktrees = [],
  bots = [],
  repos = [],
  now = Date.now(),
}) {
  const botNames = buildBotNameMap(bots);
  const repoNames = buildRepoNameMap(repos);
  const running = [];

  for (const row of Array.isArray(worktrees) ? worktrees : []) {
    const agents = Array.isArray(row?.agents) ? row.agents : [];
    for (const [index, agent] of agents.entries()) {
      if (agent?.state !== 'working') continue;
      const title = worktreeTitleOf(row, agent);
      const repo = cleanText(row.repo) || null;
      const bot = typeof row.bot === 'string' && row.bot.trim() ? row.bot.trim() : null;
      const startedAt =
        finiteNumber(agent.stateStartedAt) ??
        finiteNumber(agent.updatedAt) ??
        finiteNumber(row.lastActivityAt) ??
        finiteNumber(row.createdAt);
      running.push({
        id: worktreeTaskId(row, agent, index),
        title,
        repo,
        bot,
        hostId,
        hostName,
        startedAt,
      });
    }
  }

  const once = [];
  const recurring = [];
  for (const automation of Array.isArray(automations) ? automations : []) {
    if (!automation || typeof automation.id !== 'string' || !automation.id) continue;
    const botId = automation.bot?.botId;
    const bot =
      (typeof botId === 'string' && botNames.get(botId)) ||
      cleanText(automation.bot?.name) ||
      null;
    const base = {
      id: automation.id,
      title: cleanTitle(automation.name) || automation.id,
      prompt: typeof automation.prompt === 'string' ? automation.prompt : '',
      repo: deriveAutomationRepo(automation, repoNames),
      bot,
      hostId,
      hostName,
      enabled: automation.enabled !== false,
      timezone: typeof automation.timezone === 'string' ? automation.timezone : null,
    };
    if (automation.once != null) {
      once.push({
        ...base,
        dueAt: finiteNumber(automation.once?.by),
        nextRunAt: null,
      });
    } else {
      recurring.push({
        ...base,
        dueAt: null,
        nextRunAt: finiteNumber(automation.nextRunAt),
      });
    }
  }

  const finished = buildFinishedSchedule({
    hostId,
    hostName,
    automations,
    worktrees,
    bots,
    repos,
    now,
  });
  return finalizeSchedule({running, once, recurring, finished});
}

export function appendOwnerMemo(prompt, memo) {
  const base = String(prompt ?? '').trimEnd();
  const note = String(memo ?? '').trim();
  if (!note) return base;
  const lines = base ? base.split('\n') : [];
  const index = lines.findIndex((line) => line.trim() === SCHEDULE_MEMO_HEADING);
  if (index !== -1) {
    let end = index + 1;
    while (end < lines.length && !lines[end].trimStart().startsWith('## ')) end += 1;
    const tail = lines.slice(end);
    while (tail.length > 0 && tail[0].trim() === '') tail.shift();
    const replaced = [...lines.slice(0, index), SCHEDULE_MEMO_HEADING, note];
    return tail.length > 0 ? [...replaced, '', ...tail].join('\n') : replaced.join('\n');
  }
  const block = `${SCHEDULE_MEMO_HEADING}\n${note}`;
  return base ? `${base}\n\n${block}` : block;
}

export function parseScheduleTarget(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {ok: false, error: 'Request body must be an object'};
  }
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!id) return {ok: false, error: 'id is missing'};
  let hostId = 'local';
  if (body.hostId !== undefined) {
    if (typeof body.hostId !== 'string' || !body.hostId.trim()) {
      return {ok: false, error: 'hostId must be a non-empty string'};
    }
    hostId = body.hostId.trim();
  }
  return {ok: true, value: {hostId, id}};
}

export function parseScheduleUpdate(body, now = Date.now()) {
  const target = parseScheduleTarget(body);
  if (!target.ok) return target;
  const value = {...target.value};
  let changed = false;
  if (body.dueAt !== undefined) {
    if (typeof body.dueAt !== 'number' || !Number.isFinite(body.dueAt) || body.dueAt <= now) {
      return {ok: false, error: 'dueAt must be a future timestamp'};
    }
    value.dueAt = Math.round(body.dueAt);
    changed = true;
  }
  if (body.enabled !== undefined) {
    if (typeof body.enabled !== 'boolean') {
      return {ok: false, error: 'enabled must be a boolean'};
    }
    value.enabled = body.enabled;
    changed = true;
  }
  if (body.memo !== undefined) {
    if (typeof body.memo !== 'string' || !body.memo.trim()) {
      return {ok: false, error: 'memo must be a non-empty string'};
    }
    if (body.memo.length > 4000) return {ok: false, error: 'memo is too long'};
    value.memo = body.memo.trim();
    changed = true;
  }
  if (!changed) return {ok: false, error: 'No schedule changes requested'};
  return {ok: true, value};
}
