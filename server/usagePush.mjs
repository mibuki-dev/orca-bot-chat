export const USAGE_PUSH_TTL_MS = 6 * 60 * 60_000;
export const USAGE_PUSH_MAX_BYTES = 16 * 1024;
export const USAGE_PUSH_RATE_LIMIT = 20;
export const USAGE_PUSH_RATE_WINDOW_MS = 60_000;

const MAX_LABEL_LENGTH = 64;
const MAX_WINDOW_ID_LENGTH = 32;
const MAX_WINDOWS = 16;
const WINDOW_KEYS = new Set(['id', 'label', 'usedPercent', 'resetsAt', 'windowMinutes', 'localCostUsd']);
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBoundedText(value, maxLength) {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength && !CONTROL_CHARS.test(value);
}

export function validateUsagePushPayload(raw) {
  if (!isPlainObject(raw)) return {ok: false, error: 'Invalid usage push payload'};
  if (Object.keys(raw).some((key) => key !== 'label' && key !== 'windows')) {
    return {ok: false, error: 'Invalid usage push payload'};
  }
  if (!isBoundedText(raw.label, MAX_LABEL_LENGTH)) {
    return {ok: false, error: 'Invalid device label'};
  }
  if (!Array.isArray(raw.windows) || raw.windows.length === 0 || raw.windows.length > MAX_WINDOWS) {
    return {ok: false, error: 'Invalid usage windows'};
  }
  const windows = [];
  const seenIds = new Set();
  for (const item of raw.windows) {
    if (!isPlainObject(item)) return {ok: false, error: 'Invalid usage window'};
    if (Object.keys(item).some((key) => !WINDOW_KEYS.has(key))) {
      return {ok: false, error: 'Invalid usage window'};
    }
    if (!isBoundedText(item.id, MAX_WINDOW_ID_LENGTH) || seenIds.has(item.id)) {
      return {ok: false, error: 'Invalid usage window id'};
    }
    seenIds.add(item.id);
    if (item.label !== undefined && !isBoundedText(item.label, MAX_LABEL_LENGTH)) {
      return {ok: false, error: 'Invalid usage window label'};
    }
    if (
      typeof item.usedPercent !== 'number' ||
      !Number.isFinite(item.usedPercent) ||
      item.usedPercent < 0 ||
      item.usedPercent > 100
    ) {
      return {ok: false, error: 'Invalid used percent'};
    }
    const resetsAt = item.resetsAt ?? null;
    if (resetsAt !== null && (typeof resetsAt !== 'number' || !Number.isFinite(resetsAt) || resetsAt <= 0)) {
      return {ok: false, error: 'Invalid reset time'};
    }
    const windowMinutes = item.windowMinutes ?? null;
    if (
      windowMinutes !== null &&
      (typeof windowMinutes !== 'number' || !Number.isFinite(windowMinutes) || windowMinutes <= 0)
    ) {
      return {ok: false, error: 'Invalid window length'};
    }
    const localCostUsd = item.localCostUsd ?? null;
    if (
      localCostUsd !== null &&
      (typeof localCostUsd !== 'number' || !Number.isFinite(localCostUsd) || localCostUsd < 0)
    ) {
      return {ok: false, error: 'Invalid local cost'};
    }
    windows.push({
      id: item.id,
      label: item.label ?? item.id,
      usedPercent: Math.round(item.usedPercent * 10) / 10,
      resetsAt,
      windowMinutes,
      ...(localCostUsd !== null ? {localCostUsd: Math.round(localCostUsd * 100) / 100} : {}),
    });
  }
  return {ok: true, value: {label: raw.label, windows}};
}

export function createUsagePushStore({
  now = () => Date.now(),
  ttlMs = USAGE_PUSH_TTL_MS,
} = {}) {
  const entries = new Map();

  function prune(nowMs) {
    for (const [label, entry] of entries) {
      if (nowMs - entry.receivedAt >= ttlMs) entries.delete(label);
    }
  }

  return {
    put(payload) {
      const nowMs = now();
      prune(nowMs);
      const entry = {
        label: payload.label,
        windows: payload.windows.map((window) => ({...window})),
        receivedAt: nowMs,
      };
      entries.set(payload.label, entry);
      return {
        label: entry.label,
        windows: entry.windows.map((window) => ({...window})),
        receivedAt: entry.receivedAt,
      };
    },
    list() {
      const nowMs = now();
      prune(nowMs);
      return [...entries.values()].map((entry) => ({
        label: entry.label,
        windows: entry.windows.map((window) => ({...window})),
        receivedAt: entry.receivedAt,
      }));
    },
  };
}
