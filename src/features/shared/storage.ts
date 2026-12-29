export const STORAGE_PREFIX = 'orca-bot-chat:';

export function storageKey(name: string): string {
  return `${STORAGE_PREFIX}${name}`;
}
