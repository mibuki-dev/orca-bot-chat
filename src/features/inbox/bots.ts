import type {BotProfile} from './types';

export const BOT_TONE_CLASSES = [
  'bot-tone-slate',
  'bot-tone-amber',
  'bot-tone-stone',
  'bot-tone-teal',
  'bot-tone-ink',
  'bot-tone-olive',
] as const;

export function botMonogram(name: string): string {
  const chars = Array.from(String(name ?? '').trim());
  return chars.length > 0 ? chars.slice(0, 2).join('') : '?';
}

export function botToneClass(name: string): string {
  let hash = 0;
  for (const ch of String(name ?? '')) {
    hash = (Math.imul(hash, 31) + (ch.codePointAt(0) ?? 0)) >>> 0;
  }
  return BOT_TONE_CLASSES[hash % BOT_TONE_CLASSES.length]!;
}

export function createBotProfile(id: string, partial: Partial<BotProfile> = {}): BotProfile {
  const name = (partial.name ?? id).trim() || id;
  return {
    id,
    orcaBotId: partial.orcaBotId ?? '',
    name,
    role: partial.role ?? 'Bot',
    monogram: partial.monogram || botMonogram(name),
    toneClass: partial.toneClass || botToneClass(name),
    ...(partial.hostId ? {hostId: partial.hostId} : {}),
    ...(partial.hostName ? {hostName: partial.hostName} : {}),
    ...(partial.avatarUrl ? {avatarUrl: partial.avatarUrl} : {}),
  };
}

export function resolveBotProfile(
  profiles: Record<string, BotProfile>,
  id: string,
  overrides: Partial<BotProfile> = {},
): BotProfile {
  const existing = profiles[id];
  return createBotProfile(id, {
    ...existing,
    ...overrides,
    ...(overrides.avatarUrl ?? existing?.avatarUrl
      ? {avatarUrl: overrides.avatarUrl ?? existing?.avatarUrl}
      : {}),
  });
}
