import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { ompProviderName, runOmpCommand } from './ompCli.mjs';

const LOOKBACK_DAYS = 28;
const LEDGER_CACHE_VERSION = 2;
const CLASSIFIER_VERSION = 4;
const UNKNOWN_COMPANY_SUFFIX = ' (company unknown)';
const OTHER_MODELS_PROVIDER = 'Other models';
// Anthropic model IDs have a family and version digits (or version digits right after claude-).
const CLAUDE_MODEL_PATTERN = /^claude-(?:\d|[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*-\d)/;
// Group per-window device spend into 10-second buckets and keep at most 8 days.
const WINDOW_BUCKET_MS = 10_000;
const WINDOW_LOOKBACK_MS = 8 * 86400_000;
const UNCLASSIFIED_PROVIDER = 'Unclassified';

const RE_MSG_ID = /"id"\s*:\s*"(msg_[a-zA-Z0-9_-]+)"/;
const RE_TIMESTAMP = /"timestamp"\s*:\s*"([^"]+)"/;
const RE_MODEL = /"model"\s*:\s*"([^"]+)"/;
const RE_REQUESTED_MODEL = /"requestedModel"\s*:\s*"([^"]+)"/;
const RE_INPUT = /"input_tokens"\s*:\s*(\d+)/;
const RE_CACHE_READ = /"cache_read_input_tokens"\s*:\s*(\d+)/;
const RE_CACHE_WRITE = /"cache_creation_input_tokens"\s*:\s*(\d+)/;
const RE_OUTPUT = /"output_tokens"\s*:\s*(\d+)/;

const dateFormatters = new Map();

// Node string slices keep the whole source line alive, so copy retained values.
function detachString(value) {
  return Buffer.from(value, 'utf8').toString('utf8');
}

// Classify lines as Buffers and convert only needed lines to reduce allocations on large JSONL.
// Leave a trailing partial line unread and return the byte offset for the next read.
function forEachLineBuffer(filePath, startOffset, onLine, {skipPartialFirst = false, stopOffset = null} = {}) {
  return new Promise((resolve) => {
    if (stopOffset !== null && stopOffset <= startOffset) {
      resolve(startOffset);
      return;
    }
    const stream = createReadStream(filePath, {
      start: startOffset,
      ...(stopOffset !== null ? {end: stopOffset - 1} : {}),
      highWaterMark: 256 * 1024,
    });
    let leftover = null;
    let leftoverStart = startOffset;
    let nextChunkStart = startOffset;
    let skipPartial = skipPartialFirst && startOffset > 0;
    let consumedOffset = startOffset;
    stream.on('data', (chunk) => {
      const chunkStart = nextChunkStart;
      nextChunkStart += chunk.length;
      let buf;
      let base;
      if (leftover) {
        buf = Buffer.concat([leftover, chunk]);
        base = leftoverStart;
        leftover = null;
      } else {
        buf = chunk;
        base = chunkStart;
      }
      let start = 0;
      let nl = buf.indexOf(10, start);
      if (skipPartial) {
        if (nl === -1) return;
        start = nl + 1;
        skipPartial = false;
        nl = buf.indexOf(10, start);
      }
      while (nl !== -1) {
        onLine(buf.subarray(start, nl));
        consumedOffset = base + nl + 1;
        start = nl + 1;
        nl = buf.indexOf(10, start);
      }
      if (start < buf.length) {
        leftover = Buffer.from(buf.subarray(start));
        leftoverStart = base + start;
      }
    });
    stream.on('end', () => resolve(consumedOffset));
    stream.on('error', () => resolve(consumedOffset));
  });
}

const CLAUDE_OUTPUT_MARKER = Buffer.from('"output_tokens":');
const OMP_USAGE_MARKER_BUFFER = Buffer.from('"usage":{');

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function resolveLocalTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

function formatterFor(timeZone) {
  let formatter = dateFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    dateFormatters.set(timeZone, formatter);
  }
  return formatter;
}

export function dateKeyAt(epochMs, timeZone = null) {
  if (!timeZone) {
    const local = new Date(epochMs);
    return `${local.getFullYear()}-${pad2(local.getMonth() + 1)}-${pad2(local.getDate())}`;
  }
  const parts = formatterFor(timeZone).formatToParts(new Date(epochMs));
  let year = '';
  let month = '';
  let day = '';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return `${year}-${month}-${day}`;
}

export function localDateKeys(nowMs = Date.now(), count = LOOKBACK_DAYS, timeZone = null) {
  const [year, month, day] = dateKeyAt(nowMs, timeZone).split('-').map(Number);
  const keys = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(year, month - 1, day - i));
    keys.push(`${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`);
  }
  return keys;
}

const MODEL_NAME_CASING = {
  deepseek: 'DeepSeek',
  gpt: 'GPT',
  openai: 'OpenAI',
  llama: 'Llama',
  qwen: 'Qwen',
};

function sanitizeModelCompanies(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out = {};
  for (const [key, company] of Object.entries(value)) {
    if (typeof key !== 'string' || !key.trim()) continue;
    if (typeof company === 'string' && company.trim()) out[key.trim()] = company.trim();
  }
  return out;
}

function classificationTagFor(modelCompanies) {
  const entries = Object.entries(modelCompanies).sort(([a], [b]) => a.localeCompare(b));
  return createHash('sha256')
    .update(JSON.stringify({version: CLASSIFIER_VERSION, modelCompanies: entries}))
    .digest('hex')
    .slice(0, 16);
}

function formatModelDisplayName(model) {
  const parts = String(model || '').split(/[\/\-_]+/).filter(Boolean);
  if (parts.length > 2 && /^\d{4}$/.test(parts[parts.length - 1])) parts.pop();
  return parts
    .map((part) => {
      const lower = part.toLowerCase();
      if (MODEL_NAME_CASING[lower]) return MODEL_NAME_CASING[lower];
      if (/^v\d/i.test(part)) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

const unknownCompanyProviderCache = new Map();

function unknownCompanyProvider(model) {
  let provider = unknownCompanyProviderCache.get(model);
  if (!provider) {
    provider = `${formatModelDisplayName(model) || 'Unknown model'}${UNKNOWN_COMPANY_SUFFIX}`;
    unknownCompanyProviderCache.set(model, provider);
  }
  return provider;
}

function requestedModelCompany(requestedModel, modelCompanies) {
  if (typeof requestedModel !== 'string' || !requestedModel.trim()) return null;
  const requested = requestedModel.trim();
  if (modelCompanies && typeof modelCompanies === 'object' && !Array.isArray(modelCompanies)) {
    const mapped = modelCompanies[requested];
    if (typeof mapped === 'string' && mapped.trim()) return mapped.trim();
  }
  const slash = requested.indexOf('/');
  if (slash > 0) {
    const prefix = requested.slice(0, slash).trim().toLowerCase();
    if (prefix === 'opendesign') return 'OpenDesign';
    const mapped = ompProviderName(prefix);
    if (mapped && mapped !== prefix) return mapped;
  }
  return null;
}

function discountedDeepSeekCost({inp, cr, cw, out}, multiplier = 0.5) {
  return (multiplier * (inp * 0.3 + cr * 0.006 + cw * 0.3 + out * 1.2)) / 1e6;
}

function standardDeepSeekCost({inp, cr, cw, out}) {
  const uncached = inp >= cr + cw && cr > 0 ? Math.max(0, inp - cr - cw) : inp;
  return (uncached * 0.3 + cr * 0.006 + cw * 0.3 + out * 1.2) / 1e6;
}

function stripModelPrefix(model) {
  let name = String(model || '');
  const slash = name.lastIndexOf('/');
  if (slash >= 0) name = name.slice(slash + 1);
  const marker = 'anthropic.';
  const at = name.toLowerCase().indexOf(marker);
  if (at >= 0) name = name.slice(at + marker.length);
  return name;
}

function ollamaCloudMultiplier(epochMs) {
  const utc = new Date(epochMs);
  const utcWeekday = utc.getUTCDay() >= 1 && utc.getUTCDay() <= 5;
  const isPeak = utcWeekday && utc.getUTCHours() >= 12 && utc.getUTCHours() < 18;
  return isPeak ? 1.0 : 0.5;
}

const CLAUDE_RATES = {
  fable52: {input: 8, cacheRead: 0.2, cacheWrite: 10, output: 40},
  fable51: {input: 10, cacheRead: 0.25, cacheWrite: 12.5, output: 50},
  fable5: {input: 10, cacheRead: 1, cacheWrite: 12.5, output: 50},
  opus56: {input: 4, cacheRead: 0.2, cacheWrite: 5, output: 20},
  opus5: {input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25},
  opus41: {input: 15, cacheRead: 1.5, cacheWrite: 18.75, output: 75},
  sonnet56: {input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 10},
  sonnet5: {input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 10},
  sonnet46: {input: 3, cacheRead: 0.3, cacheWrite: 3.75, output: 15},
  haiku55: {input: 0.1, cacheRead: 0.01, cacheWrite: 0.125, output: 0.5},
  haiku55Long: {input: 0.5, cacheRead: 0.05, cacheWrite: 0.625, output: 2.5},
  haiku45: {input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 5},
  // Unknown claude-* names use the current Sonnet 5.6 list price until their own rate is known.
  unknown: {input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 10},
};

function claudeRateFor(model, promptTokens) {
  const name = model.slice('claude-'.length);
  if (name.startsWith('fable-') || name.startsWith('mythos-')) {
    const version = name.slice(name.indexOf('-') + 1);
    if (version.startsWith('5-2')) return CLAUDE_RATES.fable52;
    if (version.startsWith('5-1')) return CLAUDE_RATES.fable51;
    if (version === '5' || version.startsWith('5-')) return CLAUDE_RATES.fable5;
    return CLAUDE_RATES.fable52;
  }
  if (name.startsWith('opus-')) {
    const version = name.slice('opus-'.length);
    if (version.startsWith('5-6') || version.startsWith('5-5')) return CLAUDE_RATES.opus56;
    if (version === '4' || version.startsWith('4-0') || version.startsWith('4-1')) {
      return CLAUDE_RATES.opus41;
    }
    if (version === '5' || version.startsWith('5-') || version.startsWith('4-')) {
      return CLAUDE_RATES.opus5;
    }
    return CLAUDE_RATES.opus56;
  }
  if (name.startsWith('sonnet-')) {
    const version = name.slice('sonnet-'.length);
    if (version.startsWith('5-6') || version.startsWith('5-5')) return CLAUDE_RATES.sonnet56;
    if (version === '5') return CLAUDE_RATES.sonnet5;
    if (version.startsWith('4')) return CLAUDE_RATES.sonnet46;
    if (version.startsWith('5')) return CLAUDE_RATES.sonnet56;
    return CLAUDE_RATES.sonnet56;
  }
  if (name.startsWith('haiku-')) {
    const version = name.slice('haiku-'.length);
    if (version.startsWith('4')) return CLAUDE_RATES.haiku45;
    return promptTokens > 100_000 ? CLAUDE_RATES.haiku55Long : CLAUDE_RATES.haiku55;
  }
  return CLAUDE_RATES.unknown;
}

function priceForCompany(company, turn) {
  switch (company) {
    case 'OpenDesign':
    case 'Oh My Pi Pass':
    case 'OpenCode Go':
    case 'Command Code':
      return discountedDeepSeekCost(turn, 0.5);
    case 'Ollama Cloud':
      return discountedDeepSeekCost(turn, ollamaCloudMultiplier(turn.epochMs));
    case 'OpenKodo':
    default:
      return standardDeepSeekCost(turn);
  }
}

export function classifyAndPriceTurn(
  { model, requestedModel = null, epochMs, inp, cr, cw, out },
  timeZone = null,
  modelCompanies = null,
) {
  const dateKey = dateKeyAt(epochMs, timeZone);
  const turn = {inp, cr, cw, out};
  const requestedCompany = requestedModelCompany(requestedModel, modelCompanies);
  if (model.startsWith('opendesign')) {
    return { provider: 'OpenDesign', costUsd: discountedDeepSeekCost(turn, 0.5), dateKey };
  }
  if (model === 'deepseek-v4.1-flash-1214') {
    if (requestedCompany) {
      return {
        provider: requestedCompany,
        costUsd: priceForCompany(requestedCompany, {epochMs, ...turn}),
        dateKey,
      };
    }
    // The same model name is served by more than one company, so the record does not
    // tell which one served the turn. Price at the standard rate without time discounts.
    return { provider: unknownCompanyProvider(model), costUsd: standardDeepSeekCost(turn), dateKey };
  }
  if (model === 'deepseek-v4.1-flash:1214') {
    return {
      provider: 'Ollama Cloud',
      costUsd: discountedDeepSeekCost(turn, ollamaCloudMultiplier(epochMs)),
      dateKey,
    };
  }
  if (model === 'deepseek-v4.1-flash') {
    return { provider: 'OpenCode Go', costUsd: discountedDeepSeekCost(turn, 0.5), dateKey };
  }
  if (model === 'deepseek/deepseek-v4.1-flash') {
    return { provider: 'Command Code', costUsd: discountedDeepSeekCost(turn, 0.5), dateKey };
  }
  const head = stripModelPrefix(model);
  const claudeHead = head.replace(/\./g, '-');
  if (CLAUDE_MODEL_PATTERN.test(claudeHead)) {
    const rate = claudeRateFor(claudeHead, inp + cr + cw);
    const cost =
      (inp * rate.input + cr * rate.cacheRead + cw * rate.cacheWrite + out * rate.output) /
      1e6;
    return { provider: 'Claude', costUsd: cost, dateKey };
  }
  if (head.startsWith('gpt-') || head === 'codex' || head.startsWith('codex-')) {
    const cost = (inp * 2.5 + cr * 0.25 + out * 10.0) / 1e6;
    return { provider: 'Codex', costUsd: cost, dateKey };
  }
  if (head.startsWith('gemini')) {
    const cost = (inp * 1.25 + cr * 0.125 + out * 10.0) / 1e6;
    return { provider: 'Antigravity', costUsd: cost, dateKey };
  }
  return { provider: OTHER_MODELS_PROVIDER, costUsd: standardDeepSeekCost(turn), dateKey };
}

function addTurnCost(days, turn, timeZone, sign, modelCompanies = null) {
  const priced = classifyAndPriceTurn(turn, timeZone, modelCompanies);
  if (!priced || priced.costUsd <= 0) return;
  const bucket = days[priced.dateKey] || (days[priced.dateKey] = {});
  const next = (bucket[priced.provider] || 0) + sign * priced.costUsd;
  if (next <= 0) delete bucket[priced.provider];
  else bucket[priced.provider] = Math.round(next * 1e6) / 1e6;
  if (Object.keys(bucket).length === 0) delete days[priced.dateKey];
}

function cloneClaudeDays(daysLike) {
  const out = {};
  for (const [dateKey, provs] of Object.entries(daysLike || {})) {
    if (!provs || typeof provs !== 'object') continue;
    out[dateKey] = {...provs};
  }
  return out;
}

function createClaudeModelInterner() {
  const models = new Map();
  return (raw) => {
    let name = models.get(raw);
    if (name === undefined) {
      name = detachString(raw);
      models.set(name, name);
    }
    return name;
  };
}

function parseClaudeUsageLine(buf, minEpochMs, internModel) {
  if (buf.indexOf(CLAUDE_OUTPUT_MARKER) === -1) return null;
  const line = buf.toString('latin1');
  const outM = RE_OUTPUT.exec(line);
  if (!outM) return null;
  const modelM = RE_MODEL.exec(line);
  const tsM = RE_TIMESTAMP.exec(line);
  if (!modelM || !tsM) return null;
  const epochMs = Date.parse(tsM[1]);
  if (!Number.isFinite(epochMs) || epochMs < minEpochMs) return null;
  const out = Number(outM[1]) || 0;
  const inp = Number(RE_INPUT.exec(line)?.[1] || 0);
  const cr = Number(RE_CACHE_READ.exec(line)?.[1] || 0);
  const cw = Number(RE_CACHE_WRITE.exec(line)?.[1] || 0);
  const idM = RE_MSG_ID.exec(line);
  const requestedModelM = RE_REQUESTED_MODEL.exec(line);
  return {
    id: idM ? detachString(idM[1]) : null,
    turn: {
      model: internModel(modelM[1]),
      requestedModel: requestedModelM ? internModel(requestedModelM[1]) : null,
      epochMs,
      inp,
      cr,
      cw,
      out,
    },
  };
}

async function scanSingleClaudeJsonl(filePath, minEpochMs, timeZone, modelCompanies = null) {
  const internModel = createClaudeModelInterner();
  const byMsgId = new Map();
  const anonTurns = [];
  const offset = await forEachLineBuffer(filePath, 0, (buf) => {
    const parsed = parseClaudeUsageLine(buf, minEpochMs, internModel);
    if (!parsed) return;
    if (parsed.id) {
      // The same msg id can appear while writing; keep the larger output_tokens.
      const prev = byMsgId.get(parsed.id);
      if (!prev || parsed.turn.out >= prev.out) byMsgId.set(parsed.id, parsed.turn);
    } else {
      anonTurns.push(parsed.turn);
    }
  });
  const days = {};
  for (const turn of [...byMsgId.values(), ...anonTurns]) {
    addTurnCost(days, turn, timeZone, 1, modelCompanies);
  }
  return { days, offset };
}

// Duplicate msg ids cluster nearby; use this context before the offset to detect them.
const CLAUDE_TAIL_CONTEXT_BYTES = 4 * 1024 * 1024;

// Read only bytes added since the last offset and replace rewritten rows for the same msg id.
async function scanClaudeTail(filePath, cached, minEpochMs, timeZone, modelCompanies = null) {
  const internModel = createClaudeModelInterner();
  const offset = cached.offset;
  const contextById = new Map();
  const contextStart = Math.max(0, offset - CLAUDE_TAIL_CONTEXT_BYTES);
  await forEachLineBuffer(
    filePath,
    contextStart,
    (buf) => {
      const parsed = parseClaudeUsageLine(buf, 0, internModel);
      if (!parsed?.id) return;
      const prev = contextById.get(parsed.id);
      if (!prev || parsed.turn.out >= prev.out) contextById.set(parsed.id, parsed.turn);
    },
    {skipPartialFirst: contextStart > 0, stopOffset: offset},
  );
  const days = cloneClaudeDays(cached.days);
  const nextOffset = await forEachLineBuffer(filePath, offset, (buf) => {
    const parsed = parseClaudeUsageLine(buf, minEpochMs, internModel);
    if (!parsed) return;
    if (!parsed.id) {
      addTurnCost(days, parsed.turn, timeZone, 1, modelCompanies);
      return;
    }
    const prev = contextById.get(parsed.id);
    if (!prev) {
      contextById.set(parsed.id, parsed.turn);
      addTurnCost(days, parsed.turn, timeZone, 1, modelCompanies);
    } else if (parsed.turn.out >= prev.out) {
      addTurnCost(days, prev, timeZone, -1, modelCompanies);
      contextById.set(parsed.id, parsed.turn);
      addTurnCost(days, parsed.turn, timeZone, 1, modelCompanies);
    }
  });
  return { days, offset: nextOffset };
}

// Readdir on every directory is costly, so reread only when a directory mtime changes
// and detect file changes with stat.
function createJsonlTreeLister() {
  const trees = new Map();

  function dirDepth(root, dir) {
    return dir === root ? 0 : relative(root, dir).split(sep).length;
  }

  function removeDir(tree, dir) {
    tree.dirs.delete(dir);
    const prefix = `${dir}${sep}`;
    for (const full of [...tree.files.keys()]) {
      if (full.startsWith(prefix)) tree.files.delete(full);
    }
    for (const child of [...tree.dirs.keys()]) {
      if (child.startsWith(prefix)) removeDir(tree, child);
    }
  }

  async function addFile(tree, root, full) {
    if (tree.files.has(full)) return;
    try {
      const st = await stat(full);
      tree.files.set(full, {
        rel: relative(root, full),
        mtimeMs: Math.floor(st.mtimeMs),
        size: st.size,
        ino: st.ino,
      });
    } catch {}
  }

  async function addDirContents(tree, root, dir) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (dirDepth(root, full) > 3 || tree.dirs.has(full)) continue;
        try {
          const st = await stat(full);
          tree.dirs.set(full, st.mtimeMs);
        } catch {
          continue;
        }
        await addDirContents(tree, root, full);
      } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        await addFile(tree, root, full);
      }
    }
  }

  async function refreshDir(tree, root, dir) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const names = new Set();
    for (const entry of entries) {
      const full = join(dir, entry.name);
      names.add(full);
      if (entry.isDirectory()) {
        if (dirDepth(root, full) > 3 || tree.dirs.has(full)) continue;
        try {
          const st = await stat(full);
          tree.dirs.set(full, st.mtimeMs);
        } catch {
          continue;
        }
        await addDirContents(tree, root, full);
      } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        await addFile(tree, root, full);
      }
    }
    for (const full of [...tree.files.keys()]) {
      if (dirname(full) === dir && !names.has(full)) tree.files.delete(full);
    }
    for (const child of [...tree.dirs.keys()]) {
      if (dirname(child) === dir && !names.has(child)) removeDir(tree, child);
    }
  }

  async function listRecent(root, cutoffMs) {
    let tree = trees.get(root);
    if (!tree) {
      tree = { dirs: new Map(), files: new Map() };
      trees.set(root, tree);
    }
    let rootStat = null;
    try {
      rootStat = await stat(root);
    } catch {}
    if (!rootStat || !rootStat.isDirectory()) {
      trees.delete(root);
      return [];
    }
    if (!tree.dirs.has(root)) {
      tree.dirs.set(root, rootStat.mtimeMs);
      await addDirContents(tree, root, root);
    } else {
      if (tree.dirs.get(root) !== rootStat.mtimeMs) {
        tree.dirs.set(root, rootStat.mtimeMs);
        await refreshDir(tree, root, root);
      }
      for (const dir of [...tree.dirs.keys()]) {
        if (dir === root) continue;
        let st;
        try {
          st = await stat(dir);
        } catch {
          removeDir(tree, dir);
          continue;
        }
        if (!st.isDirectory()) {
          removeDir(tree, dir);
          continue;
        }
        if (st.mtimeMs !== tree.dirs.get(dir)) {
          tree.dirs.set(dir, st.mtimeMs);
          await refreshDir(tree, root, dir);
        }
      }
    }
    const found = [];
    for (const [full, meta] of tree.files) {
      let st;
      try {
        st = await stat(full);
      } catch {
        tree.files.delete(full);
        continue;
      }
      meta.mtimeMs = Math.floor(st.mtimeMs);
      meta.size = st.size;
      meta.ino = st.ino;
      if (meta.mtimeMs >= cutoffMs && meta.size > 0) {
        found.push({ full, rel: meta.rel, mtimeMs: meta.mtimeMs, size: meta.size, ino: meta.ino });
      }
    }
    found.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return found;
  }

  return { listRecent };
}

async function listRecentOmpFiles(lister, ompRoot, cutoffMs) {
  const roots = [join(ompRoot, 'agent', 'sessions')];
  try {
    const profiles = await readdir(join(ompRoot, 'profiles'), { withFileTypes: true });
    for (const entry of profiles) {
      if (entry.isDirectory()) roots.push(join(ompRoot, 'profiles', entry.name, 'agent', 'sessions'));
    }
  } catch {}
  const found = [];
  for (const root of roots) {
    const files = await lister.listRecent(root, cutoffMs);
    for (const f of files) {
      found.push({ ...f, rel: `omp:${relative(ompRoot, f.full)}` });
    }
  }
  found.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return found;
}

const OMP_USAGE_MARKER = '"usage":{';

function parseOmpUsageLine(line, minEpochMs) {
  if (!line.includes(OMP_USAGE_MARKER)) return null;
  let parsed;
  try {
    parsed = JSON.parse(line);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  let usage;
  let model;
  let provider;
  let tsRaw;
  if (parsed.type === 'message') {
    const msg = parsed.message;
    if (!msg || typeof msg !== 'object' || msg.role !== 'assistant') return null;
    usage = msg.usage;
    model = msg.model;
    provider = msg.provider;
    tsRaw = parsed.timestamp ?? msg.timestamp;
  } else if (parsed.type === 'model_usage') {
    usage = parsed.usage;
    model = parsed.model;
    provider = parsed.provider;
    tsRaw = parsed.timestamp;
  } else {
    return null;
  }
  if (!usage || typeof usage !== 'object' || typeof model !== 'string' || !model) return null;
  const epochMs =
    typeof tsRaw === 'string' ? Date.parse(tsRaw) : typeof tsRaw === 'number' ? tsRaw : NaN;
  if (!Number.isFinite(epochMs) || epochMs < minEpochMs) return null;
  const num = (value) =>
    typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const cost = usage.cost && typeof usage.cost === 'object' ? usage.cost : {};
  return {
    id: typeof parsed.id === 'string' ? parsed.id : null,
    model,
    provider: typeof provider === 'string' ? provider : null,
    epochMs,
    inp: num(usage.input),
    out: num(usage.output),
    cr: num(usage.cacheRead),
    cw: num(usage.cacheWrite),
    recordedCost: num(cost.total),
  };
}

function buildOmpModelCosts(payload) {
  const costs = new Map();
  const models = Array.isArray(payload?.models) ? payload.models : [];
  for (const item of models) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.provider !== 'string' ||
      typeof item.id !== 'string' ||
      !item.cost ||
      typeof item.cost !== 'object'
    ) {
      continue;
    }
    const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
    costs.set(`${item.provider}\u0000${item.id}`, {
      input: num(item.cost.input),
      output: num(item.cost.output),
      cacheRead: num(item.cost.cacheRead),
      cacheWrite: num(item.cost.cacheWrite),
    });
  }
  return costs;
}

async function loadOmpModelsFromCli({ homeDir }) {
  const stdout = await runOmpCommand(['models', '--json'], {
    homeDir,
    signal: AbortSignal.timeout(15_000),
  });
  return JSON.parse(stdout);
}

function ompCompanyFor(turn, modelCompanies) {
  if (!modelCompanies || typeof modelCompanies !== 'object' || Array.isArray(modelCompanies)) {
    return null;
  }
  for (const key of [turn.provider, turn.model]) {
    if (typeof key !== 'string' || !key) continue;
    const mapped = modelCompanies[key];
    if (typeof mapped === 'string' && mapped.trim()) return mapped.trim();
  }
  return null;
}

function priceOmpTurn(turn, timeZone, modelCosts, modelCompanies = null) {
  const dateKey = dateKeyAt(turn.epochMs, timeZone);
  let costUsd = turn.recordedCost > 0 ? turn.recordedCost : null;
  if (costUsd === null && turn.provider) {
    const unit = modelCosts.get(`${turn.provider}\u0000${turn.model}`);
    if (unit) {
      costUsd =
        (turn.inp * unit.input +
          turn.out * unit.output +
          turn.cr * unit.cacheRead +
          turn.cw * unit.cacheWrite) /
        1e6;
    }
  }
  if (costUsd === null) {
    const candidates = [turn.model];
    const slash = turn.model.indexOf('/');
    if (slash > 0) candidates.push(turn.model.slice(slash + 1));
    for (const model of candidates) {
      const priced = classifyAndPriceTurn(
        { model, epochMs: turn.epochMs, inp: turn.inp, cr: turn.cr, cw: turn.cw, out: turn.out },
        timeZone,
      );
      if (priced && priced.costUsd > 0) {
        costUsd = priced.costUsd;
        break;
      }
    }
  }
  if (costUsd === null || !(costUsd > 0)) return null;
  const provider =
    ompCompanyFor(turn, modelCompanies) ||
    ompProviderName(turn.provider) ||
    UNCLASSIFIED_PROVIDER;
  return { provider, costUsd, dateKey, epochMs: turn.epochMs };
}

async function scanSingleOmpJsonl(
  filePath,
  minEpochMs,
  timeZone,
  modelCosts,
  bucketCutoffMs = 0,
  modelCompanies = null,
) {
  const byId = new Map();
  const anonTurns = [];
  const addTurn = (turn) => {
    if (!turn) return;
    if (!turn.id) {
      anonTurns.push(turn);
      return;
    }
    const prev = byId.get(turn.id);
    const total = (t) => t.inp + t.out + t.cr + t.cw;
    if (!prev || total(turn) >= total(prev)) byId.set(turn.id, turn);
  };
  await forEachLineBuffer(filePath, 0, (buf) => {
    if (buf.indexOf(OMP_USAGE_MARKER_BUFFER) === -1) return;
    addTurn(parseOmpUsageLine(buf.toString('utf8'), minEpochMs));
  });

  const days = {};
  const buckets = {};
  for (const turn of [...byId.values(), ...anonTurns]) {
    const priced = priceOmpTurn(turn, timeZone, modelCosts, modelCompanies);
    if (!priced) continue;
    if (!days[priced.dateKey]) days[priced.dateKey] = {};
    days[priced.dateKey][priced.provider] =
      Math.round(((days[priced.dateKey][priced.provider] || 0) + priced.costUsd) * 1e6) / 1e6;
    if (priced.epochMs >= bucketCutoffMs) {
      const key = String(Math.floor(priced.epochMs / WINDOW_BUCKET_MS) * WINDOW_BUCKET_MS);
      const bucket = buckets[key] || (buckets[key] = {});
      bucket[priced.provider] =
        Math.round(((bucket[priced.provider] || 0) + priced.costUsd) * 1e6) / 1e6;
    }
  }
  return { days, buckets };
}

function parseCodexWindow(win, nowMs) {
  if (!win || typeof win.used_percent !== 'number' || !Number.isFinite(win.used_percent)) {
    return null;
  }
  const windowMinutes =
    typeof win.window_minutes === 'number' &&
    Number.isFinite(win.window_minutes) &&
    win.window_minutes > 0
      ? win.window_minutes
      : null;
  const resetsAt =
    typeof win.resets_at === 'number'
      ? win.resets_at < 1e12
        ? win.resets_at * 1000
        : win.resets_at
      : null;
  if (resetsAt && resetsAt <= nowMs) {
    return {usedPercent: 0, windowMinutes, resetsAt: null};
  }
  return {
    usedPercent: Math.round(Math.min(100, Math.max(0, win.used_percent)) * 10) / 10,
    windowMinutes,
    resetsAt,
  };
}

export async function readLatestCodexRateLimits(codexHome, nowMs = Date.now()) {
  const sessionsRoot = join(codexHome, 'sessions');
  if (!existsSync(sessionsRoot)) return null;
  const candidates = [];
  for (let offset = 0; offset < 10; offset += 1) {
    const dt = new Date(nowMs - offset * 86400_000);
    const dir = join(
      sessionsRoot,
      String(dt.getUTCFullYear()),
      String(dt.getUTCMonth() + 1).padStart(2, '0'),
      String(dt.getUTCDate()).padStart(2, '0'),
    );
    try {
      const names = await readdir(dir);
      for (const n of names) {
        if (!n.endsWith('.jsonl')) continue;
        const p = join(dir, n);
        const st = await stat(p);
        candidates.push({ p, mtimeMs: st.mtimeMs });
      }
    } catch {}
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  for (const { p } of candidates.slice(0, 8)) {
    try {
      const raw = await readFile(p, 'utf8');
      const lines = raw.trim().split('\n');
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        if (!lines[i].includes('"rate_limits"')) continue;
        const ev = JSON.parse(lines[i]);
        const rl = ev?.payload?.rate_limits;
        if (rl?.limit_id !== 'codex') continue;
        const primary = parseCodexWindow(rl.primary, nowMs);
        const secondary = parseCodexWindow(rl.secondary, nowMs);
        if (primary || secondary) return {primary, secondary};
      }
    } catch {}
  }
  return null;
}

export function createUsageLedger({
  homeDir = homedir(),
  stateDir = join(homedir(), '.local', 'state', 'orca-bot-chat'),
  now = () => Date.now(),
  timeZone = null,
  loadOmpModels = loadOmpModelsFromCli,
  usageConfigPath = null,
} = {}) {
  const projectsRoot = join(homeDir, '.claude', 'projects');
  const ompRoot = join(homeDir, '.omp');
  const cachePath = join(stateDir, `usage-ledger-v${LEDGER_CACHE_VERSION}.json`);
  const cacheTimeZone = timeZone || resolveLocalTimeZone();
  let fileIndex = {};
  const jsonlLister = createJsonlTreeLister();
  let cacheLoadPromise = null;
  let scanning = false;
  let windowBucketsReady = false;
  let lastRefreshStartedAt = 0;
  let ompModelCosts = null;
  let ompModelCostsAt = 0;
  const OMP_MODEL_COSTS_TTL_MS = 10 * 60_000;

  async function getOmpModelCosts() {
    const nowMs = now();
    if (ompModelCosts && nowMs - ompModelCostsAt < OMP_MODEL_COSTS_TTL_MS) {
      return ompModelCosts;
    }
    try {
      ompModelCosts = buildOmpModelCosts(await loadOmpModels({ homeDir }));
    } catch {
      if (!ompModelCosts) ompModelCosts = new Map();
    }
    ompModelCostsAt = nowMs;
    return ompModelCosts;
  }

  function loadCacheOnce() {
    if (!cacheLoadPromise) {
      cacheLoadPromise = (async () => {
        try {
          const raw = JSON.parse(await readFile(cachePath, 'utf8'));
          if (
            raw?.version === LEDGER_CACHE_VERSION &&
            raw.timeZone === cacheTimeZone &&
            raw.files &&
            typeof raw.files === 'object'
          ) {
            fileIndex = raw.files;
            windowBucketsReady = Object.entries(fileIndex).every(
              ([key, rec]) =>
                !key.startsWith('omp:') ||
                (rec && typeof rec === 'object' && typeof rec.buckets === 'object' && rec.buckets !== null),
            );
          }
        } catch {}
      })();
    }
    return cacheLoadPromise;
  }

  async function loadModelCompanies() {
    if (!usageConfigPath) return {};
    try {
      const raw = JSON.parse(await readFile(usageConfigPath, 'utf8'));
      return sanitizeModelCompanies(raw?.modelCompanies);
    } catch {
      return {};
    }
  }

  async function persistCache() {
    try {
      await mkdir(dirname(cachePath), { recursive: true, mode: 0o700 });
      const tmp = `${cachePath}.${process.pid}.tmp`;
      await writeFile(
        tmp,
        JSON.stringify({ version: LEDGER_CACHE_VERSION, timeZone: cacheTimeZone, files: fileIndex }),
        { mode: 0o600 },
      );
      await rename(tmp, cachePath);
    } catch {}
  }

  async function runBackgroundRefresh() {
    if (scanning) return;
    scanning = true;
    lastRefreshStartedAt = now();
    try {
      await loadCacheOnce();
      const modelCompanies = await loadModelCompanies();
      const classifierTag = classificationTagFor(modelCompanies);
      const nowMs = now();
      const cutoffMs = nowMs - (LOOKBACK_DAYS + 2) * 86400_000;
      const bucketCutoffMs = nowMs - WINDOW_LOOKBACK_MS;
      const files = await jsonlLister.listRecent(projectsRoot, cutoffMs);
      const ompFiles = await listRecentOmpFiles(jsonlLister, ompRoot, cutoffMs);
      const activeRels = new Set([
        ...files.map((f) => f.rel),
        ...ompFiles.map((f) => f.rel),
      ]);
      let dirtyCount = 0;
      let batchStart = Date.now();

      for (const f of files) {
        const cached = fileIndex[f.rel];
        const sameClass = Boolean(cached) && cached.classifierTag === classifierTag;
        if (sameClass && cached.mtimeMs === f.mtimeMs && cached.size === f.size) {
          continue;
        }
        // Older caches had no offset; treat the file size at cache time as fully read.
        const cachedOffset = sameClass
          ? typeof cached.offset === 'number'
            ? cached.offset
            : cached.size
          : null;
        const canTail =
          sameClass &&
          typeof cachedOffset === 'number' &&
          f.size >= cachedOffset &&
          (typeof cached.ino !== 'number' || cached.ino === f.ino);
        const parsed = canTail
          ? await scanClaudeTail(
              f.full,
              {...cached, offset: cachedOffset},
              cutoffMs,
              timeZone,
              modelCompanies,
            )
          : await scanSingleClaudeJsonl(f.full, cutoffMs, timeZone, modelCompanies);
        fileIndex[f.rel] = {
          mtimeMs: f.mtimeMs,
          size: f.size,
          ino: f.ino,
          offset: parsed.offset,
          days: parsed.days,
          classifierTag,
        };
        dirtyCount += 1;
        if (dirtyCount % 120 === 0) {
          await persistCache();
        }
        if (Date.now() - batchStart > 25) {
          await new Promise((r) => setImmediate(r));
          batchStart = Date.now();
        }
      }

      let scanModelCosts = null;
      for (const f of ompFiles) {
        const cached = fileIndex[f.rel];
        const sameClass = Boolean(cached) && cached.classifierTag === classifierTag;
        if (sameClass && cached.mtimeMs === f.mtimeMs && cached.size === f.size) {
          if (typeof cached.buckets === 'object' && cached.buckets !== null) continue;
          if (f.mtimeMs < bucketCutoffMs) {
            cached.buckets = {};
            dirtyCount += 1;
            continue;
          }
        }
        if (!scanModelCosts) scanModelCosts = await getOmpModelCosts();
        const parsed = await scanSingleOmpJsonl(
          f.full,
          cutoffMs,
          timeZone,
          scanModelCosts,
          bucketCutoffMs,
          modelCompanies,
        );
        fileIndex[f.rel] = {
          mtimeMs: f.mtimeMs,
          size: f.size,
          days: parsed.days,
          buckets: parsed.buckets,
          classifierTag,
        };
        dirtyCount += 1;
        if (dirtyCount % 120 === 0) {
          await persistCache();
        }
        if (Date.now() - batchStart > 25) {
          await new Promise((r) => setImmediate(r));
          batchStart = Date.now();
        }
      }

      for (const rel of Object.keys(fileIndex)) {
        if (!activeRels.has(rel)) {
          delete fileIndex[rel];
          dirtyCount += 1;
        }
      }
      for (const rec of Object.values(fileIndex)) {
        if (!rec || typeof rec.buckets !== 'object' || rec.buckets === null) continue;
        let pruned = false;
        for (const key of Object.keys(rec.buckets)) {
          if (Number(key) < bucketCutoffMs) {
            delete rec.buckets[key];
            pruned = true;
          }
        }
        if (pruned) dirtyCount += 1;
      }
      if (dirtyCount > 0) {
        await persistCache();
      }
      windowBucketsReady = true;
    } finally {
      scanning = false;
    }
  }

  function computeSnapshot(nowMs, externalDailyByProvider = {}) {
    const dateKeys = localDateKeys(nowMs, LOOKBACK_DAYS, timeZone);
    const keySet = new Set(dateKeys);
    const dayMap = new Map(dateKeys.map((k) => [k, {}]));

    for (const rec of Object.values(fileIndex)) {
      if (rec?.days) {
        for (const [dKey, provObj] of Object.entries(rec.days)) {
          for (const [prov, val] of Object.entries(provObj || {})) {
            if (typeof val !== 'number' || !Number.isFinite(val)) continue;
            if (keySet.has(dKey)) {
              const bucket = dayMap.get(dKey);
              bucket[prov] = (bucket[prov] || 0) + val;
            }
          }
        }
      }
    }

    for (const [provName, perDay] of Object.entries(externalDailyByProvider || {})) {
      for (const [dKey, usd] of Object.entries(perDay || {})) {
        if (!keySet.has(dKey) || typeof usd !== 'number' || !Number.isFinite(usd)) continue;
        const bucket = dayMap.get(dKey);
        bucket[provName] = usd;
      }
    }

    const days = dateKeys.map((date) => {
      const rawByProv = dayMap.get(date) || {};
      const byProvider = {};
      let totalUsd = 0;
      for (const [p, v] of Object.entries(rawByProv)) {
        const rounded = Math.round(v * 100) / 100;
        if (rounded > 0) {
          byProvider[p] = rounded;
          totalUsd += v;
        }
      }
      return {
        date,
        totalUsd: Math.round(totalUsd * 100) / 100,
        byProvider,
      };
    });

    const todayKey = dateKeys[dateKeys.length - 1];
    const yesterdayKey = dateKeys[dateKeys.length - 2];
    const todayEntry = days[days.length - 1] || { totalUsd: 0, byProvider: {} };
    const yesterdayEntry = days[days.length - 2] || { totalUsd: 0, byProvider: {} };
    const total28dUsd = Math.round(days.reduce((s, d) => s + d.totalUsd, 0) * 100) / 100;

    return {
      indexing: scanning,
      todayKey,
      yesterdayKey,
      dailyUsage: {
        todayUsd: todayEntry.totalUsd,
        yesterdayUsd: yesterdayEntry.totalUsd,
        total28dUsd,
        days,
      },
    };
  }

  function getWindowSpend(provider, fromMs, toMs) {
    if (!windowBucketsReady) return null;
    if (!provider || !Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) {
      return 0;
    }
    const firstBucket = Math.floor(fromMs / WINDOW_BUCKET_MS) * WINDOW_BUCKET_MS;
    let total = 0;
    for (const rec of Object.values(fileIndex)) {
      const buckets = rec?.buckets;
      if (!buckets || typeof buckets !== 'object') continue;
      for (const [key, byProvider] of Object.entries(buckets)) {
        const start = Number(key);
        if (!Number.isFinite(start) || start < firstBucket || start >= toMs) continue;
        const value = byProvider?.[provider];
        if (typeof value === 'number' && Number.isFinite(value)) total += value;
      }
    }
    return total;
  }

  return {
    warmUp() {
      return runBackgroundRefresh();
    },
    getWindowSpend,
    async getSnapshot({ nowMs = now(), fresh = false, externalDailyByProvider = {} } = {}) {
      await loadCacheOnce();
      if (fresh || nowMs - lastRefreshStartedAt > 20_000) {
        void runBackgroundRefresh();
        if (Object.keys(fileIndex).length === 0) {
          await new Promise((r) => setTimeout(r, 350));
        }
      }
      return computeSnapshot(nowMs, externalDailyByProvider);
    },
  };
}
