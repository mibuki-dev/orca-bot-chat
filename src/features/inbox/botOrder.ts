import {storageKey} from '../shared/storage';

export type ChatSortOrder = 'recent' | 'frequent' | 'fixed';

export const CHAT_SORT_KEY = storageKey('chat-sort');
export const BOT_ORDER_KEY = storageKey('bot-order:v1');

function knownBotIds(extraIds: readonly string[]): string[] {
  return Array.from(new Set(extraIds.filter((id) => typeof id === 'string' && id.length > 0)));
}

export function resolveBotOrder(
  saved: readonly string[],
  extraIds: readonly string[] = [],
): string[] {
  const out: string[] = [];
  for (const id of saved) {
    if (typeof id === 'string' && id.length > 0 && !out.includes(id)) out.push(id);
  }
  for (const id of knownBotIds(extraIds)) {
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

export function readChatSort(): ChatSortOrder {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(CHAT_SORT_KEY);
    if (saved === 'recent' || saved === 'frequent' || saved === 'fixed') return saved;
  }
  return 'recent';
}

export function readBotOrder(): string[] {
  if (typeof window === 'undefined') return resolveBotOrder([]);
  try {
    const raw = window.localStorage.getItem(BOT_ORDER_KEY);
    if (!raw) return resolveBotOrder([]);
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return resolveBotOrder([]);
    return resolveBotOrder(parsed.filter((id): id is string => typeof id === 'string'));
  } catch {
    return resolveBotOrder([]);
  }
}

export function moveBotOrder(
  order: readonly string[],
  fromIndex: number,
  toIndex: number,
): string[] {
  if (fromIndex < 0 || fromIndex >= order.length) return [...order];
  const target = Math.max(0, Math.min(order.length - 1, toIndex));
  if (fromIndex === target) return [...order];
  const next = [...order];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(target, 0, moved!);
  return next;
}

export function botOrderRank(botId: string, order: readonly string[]): number {
  const index = order.indexOf(botId);
  if (index >= 0) return index;
  return order.length + 1;
}
