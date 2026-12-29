export const STORAGE_PREFIX = 'orca-bot-chat:';

export function storageKey(name: string): string {
  return `${STORAGE_PREFIX}${name}`;
}

// Keys written before the current prefix. Migration matches the tail shape so the
// old product prefix never has to appear in the source.
const MIGRATED_SUFFIXES = [
  'lang',
  'mode',
  'open-style',
  'font-size',
  'subchat-limit',
  'chats-cache:v1',
  'bot-use-counts:v1',
  'visual-heights:v1',
  'chat-positions:v1',
  'chat-last-open:v1',
  'chat-sort',
  'bot-order:v1',
  'usage-mode',
  'usage-cache:v2',
  'usage-excluded-providers:v1',
];

function legacyBrowserLocale(): 'ja' | 'en' {
  if (typeof navigator === 'undefined') return 'ja';
  const languages = Array.isArray(navigator.languages) ? navigator.languages : [];
  const preferred =
    languages.find((lang) => typeof lang === 'string' && lang.trim()) || navigator.language || '';
  const normalized = String(preferred).trim().toLowerCase();
  if (!normalized) return 'ja';
  return normalized.startsWith('ja') ? 'ja' : 'en';
}

export function migrateLegacyStorage(): void {
  if (typeof window === 'undefined') return;
  let storage: Storage;
  try {
    storage = window.localStorage;
  } catch {
    return;
  }
  if (!storage) return;

  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key) keys.push(key);
  }
  if (keys.length === 0) return;

  let hadLegacySettings = false;
  for (const suffix of MIGRATED_SUFFIXES) {
    const nextKey = storageKey(suffix);
    const segmentCount = nextKey.split(':').length;
    const legacyKey = keys.find(
      (key) =>
        !key.startsWith(STORAGE_PREFIX) &&
        key.endsWith(`:${suffix}`) &&
        key.split(':').length === segmentCount + 1,
    );
    if (!legacyKey) continue;
    hadLegacySettings = true;
    const value = storage.getItem(legacyKey);
    if (storage.getItem(nextKey) === null && value !== null) {
      storage.setItem(nextKey, value);
    }
    storage.removeItem(legacyKey);
  }

  const langKey = storageKey('lang');
  if (hadLegacySettings && storage.getItem(langKey) === null) {
    // One-time migration keeps the language legacy devices saw before the English default.
    storage.setItem(langKey, legacyBrowserLocale());
  }
}
