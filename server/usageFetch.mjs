import {chmod, mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {dirname, join} from 'node:path';

const DEFAULT_STATE_DIR = join(homedir(), '.local', 'state', 'orca-bot-chat');
const DEFAULT_TIMEOUT_MS = 4_000;
const DEFAULT_TTL_MS = 60_000;
const DEFAULT_RETRY_AFTER_MS = 60_000;
const FAILURE_BACKOFF_MS = [30_000, 60_000, 120_000, 300_000];
const STATE_VERSION = 1;

export class UsageFetchError extends Error {
  constructor(kind, {status = 0, retryAfterMs = null} = {}) {
    super(kind);
    this.name = 'UsageFetchError';
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

function parseRetryAfter(value, nowMs) {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
  const dateMs = Date.parse(value);
  if (Number.isFinite(dateMs)) return Math.max(0, dateMs - nowMs);
  return null;
}

function normalizeError(err, signal) {
  if (err instanceof UsageFetchError) return err;
  if (
    signal?.aborted ||
    err?.name === 'AbortError' ||
    err?.name === 'TimeoutError' ||
    /timed? ?out/i.test(String(err?.message || ''))
  ) {
    return new UsageFetchError('timeout');
  }
  return new UsageFetchError('network');
}

function reasonFor(err) {
  if (!err) return 'invalid';
  if (err.kind === 'http' || err.kind === 'login' || err.kind === 'rate-limit') {
    return err.status ? `http_${err.status}` : err.kind;
  }
  return err.kind || 'invalid';
}

function makeRequestJson({fetchImpl, signal, now, retryAfterFallbackMs}) {
  return async function requestJson(url, options = {}) {
    const headers = {Accept: 'application/json', ...(options.headers || {})};
    const requestSignal =
      options.signal && typeof AbortSignal.any === 'function'
        ? AbortSignal.any([signal, options.signal])
        : signal;
    let resp;
    try {
      resp = await fetchImpl(url, {headers, signal: requestSignal});
    } catch (err) {
      throw normalizeError(err, signal);
    }
    if (!resp || typeof resp !== 'object') throw new UsageFetchError('invalid');
    const ok =
      typeof resp.ok === 'boolean'
        ? resp.ok
        : typeof resp.status === 'number'
          ? resp.status >= 200 && resp.status < 300
          : true;
    if (!ok) {
      const status = typeof resp.status === 'number' ? resp.status : 0;
      if (status === 401 || status === 403) throw new UsageFetchError('login', {status});
      if (status === 429) {
        const header =
          typeof resp.headers?.get === 'function' ? resp.headers.get('retry-after') : null;
        const retryAfterMs = parseRetryAfter(header, now()) ?? retryAfterFallbackMs;
        throw new UsageFetchError('rate-limit', {status, retryAfterMs});
      }
      throw new UsageFetchError('http', {status});
    }
    try {
      return await resp.json();
    } catch (err) {
      if (signal.aborted) throw new UsageFetchError('timeout');
      if (err instanceof SyntaxError) throw new UsageFetchError('invalid');
      throw new UsageFetchError('network');
    }
  };
}

async function runLoadOnce(load, {fetchImpl, timeoutMs, now, previous, retryAfterFallbackMs}) {
  const controller = new AbortController();
  const timeout = Promise.withResolvers();
  const timer = setTimeout(() => {
    controller.abort();
    timeout.reject(new UsageFetchError('timeout'));
  }, timeoutMs);
  const requestJson = makeRequestJson({
    fetchImpl,
    signal: controller.signal,
    now,
    retryAfterFallbackMs,
  });
  const running = Promise.resolve().then(() =>
    load({requestJson, signal: controller.signal, now, previous}),
  );
  try {
    const value = await Promise.race([running, timeout.promise]);
    if (value === undefined) throw new UsageFetchError('invalid');
    return value;
  } catch (err) {
    throw normalizeError(err, controller.signal);
  } finally {
    clearTimeout(timer);
    if (!controller.signal.aborted) controller.abort();
  }
}

async function waitAtMost(promise, ms) {
  const delay = Promise.withResolvers();
  const timer = setTimeout(delay.resolve, ms);
  try {
    await Promise.race([promise, delay.promise]);
  } finally {
    clearTimeout(timer);
  }
}

function safeFileName(id) {
  return String(id)
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^\.+/, '_')
    .slice(0, 80);
}

export function createUsageService({
  id,
  name = id,
  stateDir = DEFAULT_STATE_DIR,
  persist = true,
  toStored = null,
  now = () => Date.now(),
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  ttlMs = DEFAULT_TTL_MS,
  retryAfterFallbackMs = DEFAULT_RETRY_AFTER_MS,
  log = (line) => console.log(line),
} = {}) {
  if (!id) throw new Error('usage service id is required');
  const filePath = join(stateDir, `usage-${safeFileName(id)}.json`);
  const record = {value: null, updatedAt: null};
  let failure = null;
  let consecutiveFailures = 0;
  let retryAt = 0;
  let nextAttemptAt = 0;
  let fetching = false;
  let inFlight = null;

  const ready = (async () => {
    if (!persist) return;
    try {
      const raw = JSON.parse(await readFile(filePath, 'utf8'));
      if (
        raw?.version === STATE_VERSION &&
        typeof raw.updatedAt === 'number' &&
        Number.isFinite(raw.updatedAt) &&
        raw.value &&
        typeof raw.value === 'object'
      ) {
        record.value = raw.value;
        record.updatedAt = raw.updatedAt;
      }
    } catch {}
  })();

  function snapshot() {
    const nowMs = now();
    return {
      value: record.value,
      updatedAt: record.updatedAt,
      fetching,
      error: failure?.kind === 'login' ? 'login' : null,
      failureKind: failure?.kind ?? null,
      retryAt: retryAt > nowMs ? retryAt : null,
    };
  }

  async function persistValue(value) {
    if (!persist) return;
    let stored = value;
    if (typeof toStored === 'function') stored = toStored(value);
    if (stored === null || stored === undefined) return;
    try {
      await mkdir(dirname(filePath), {recursive: true, mode: 0o700});
      const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(
        tmp,
        JSON.stringify({version: STATE_VERSION, updatedAt: record.updatedAt, value: stored}),
        {mode: 0o600},
      );
      await chmod(tmp, 0o600);
      await rename(tmp, filePath);
    } catch {}
  }

  function writeLog(reason, elapsedMs) {
    try {
      log(JSON.stringify({service: name, reason, elapsed_ms: Math.max(0, Math.round(elapsedMs))}));
    } catch {}
  }

  async function runFetch(load) {
    const startedAt = now();
    const startedMs = Date.now();
    try {
      const value = await runLoadOnce(load, {
        fetchImpl,
        timeoutMs,
        now,
        previous: record.value,
        retryAfterFallbackMs,
      });
      record.value = value;
      record.updatedAt = now();
      failure = null;
      consecutiveFailures = 0;
      retryAt = 0;
      nextAttemptAt = startedAt + ttlMs;
      await persistValue(value);
      writeLog('ok', Date.now() - startedMs);
      return;
    } catch (err) {
      const lastError = err instanceof UsageFetchError ? err : normalizeError(err, null);
      writeLog(reasonFor(lastError), Date.now() - startedMs);
      failure = lastError;
      consecutiveFailures += 1;
      const backoffMs =
        FAILURE_BACKOFF_MS[Math.min(consecutiveFailures - 1, FAILURE_BACKOFF_MS.length - 1)];
      const failedAt = now();
      if (failure.kind === 'rate-limit') {
        const retryAfterMs = failure.retryAfterMs ?? retryAfterFallbackMs;
        const delayMs = Math.max(retryAfterMs, backoffMs);
        retryAt = failedAt + delayMs;
        nextAttemptAt = retryAt;
      } else {
        retryAt = 0;
        nextAttemptAt = failedAt + backoffMs;
      }
    }
  }

  function startFetch(load) {
    fetching = true;
    const tracked = runFetch(load)
      .catch(() => {})
      .finally(() => {
        if (inFlight === tracked) {
          inFlight = null;
          fetching = false;
        }
      });
    inFlight = tracked;
  }

  async function read({load: loadFn, force = false, waitMs = 0} = {}) {
    await ready;
    if (typeof loadFn === 'function' && !inFlight) {
      const nowMs = now();
      const cooling = failure?.kind === 'rate-limit' && retryAt > nowMs;
      if (!cooling && (force || nowMs >= nextAttemptAt)) startFetch(loadFn);
    }
    if (waitMs > 0 && inFlight) await waitAtMost(inFlight, waitMs);
    return snapshot();
  }

  async function idle() {
    await ready;
    if (inFlight) {
      try {
        await inFlight;
      } catch {}
    }
  }

  return {read, idle};
}
