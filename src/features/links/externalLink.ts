const NATIVE_APP_HOSTS: Record<string, true> = {
  'github.com': true,
  'www.github.com': true,
  'gist.github.com': true,
  'linear.app': true,
  'slack.com': true,
  'notion.so': true,
  'notion.site': true,
  'youtube.com': true,
  'www.youtube.com': true,
  'm.youtube.com': true,
  'youtu.be': true,
  'x.com': true,
  'www.x.com': true,
  'twitter.com': true,
  'www.twitter.com': true,
  'figma.com': true,
  'discord.com': true,
  'discord.gg': true,
  'mail.google.com': true,
  'calendar.google.com': true,
  'docs.google.com': true,
  'drive.google.com': true,
  'meet.google.com': true,
  'play.google.com': true,
  'maps.google.com': true,
};

const NATIVE_APP_WILDCARD_HOSTS = ['slack.com', 'notion.so', 'notion.site', 'figma.com'];
const ANDROID_CHROME_PACKAGE = 'com.android.chrome';

export const OPEN_INBOX_ITEM_EVENT = 'orca-bot-chat:open-item';

export type ExternalLinkAction = 'default' | 'intent' | 'in-app';

export type ExternalLinkClickEvent = {
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  defaultPrevented?: boolean;
  preventDefault: () => void;
};

export type AndroidIntentOptions = {
  packageName?: string;
};

export function isNativeAppLinkHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (NATIVE_APP_HOSTS[host]) return true;
  return NATIVE_APP_WILDCARD_HOSTS.some((base) => host.endsWith(`.${base}`));
}

export function buildAndroidIntentUrl(
  resolvedHref: string,
  options: AndroidIntentOptions = {},
): string {
  const parsed = new URL(resolvedHref);
  const scheme = parsed.protocol.replace(/:$/, '');
  const hostAndPath = resolvedHref.slice(parsed.protocol.length + 2);
  const packagePart = options.packageName ? `package=${options.packageName};` : '';
  return (
    `intent://${hostAndPath}#Intent;scheme=${scheme};` +
    `action=android.intent.action.VIEW;` +
    `category=android.intent.category.BROWSABLE;` +
    `${packagePart}B.create_new_tab=true;` +
    `S.browser_fallback_url=${encodeURIComponent(resolvedHref)};end`
  );
}

export function readOpenInboxItemUid(event: Event): string | null {
  const detail: unknown = event instanceof CustomEvent ? event.detail : null;
  if (typeof detail !== 'object' || detail === null || !('uid' in detail)) return null;
  return typeof detail.uid === 'string' && detail.uid ? detail.uid : null;
}

function parseHttpUrl(href: string): URL | null {
  if (typeof window === 'undefined') return null;
  try {
    const parsed = new URL(href, window.location.href);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed;
  } catch {
    return null;
  }
}

function isSameOriginAppScreen(parsed: URL): boolean {
  if (typeof window === 'undefined') return false;
  if (parsed.origin !== window.location.origin) return false;
  if (parsed.pathname.startsWith('/api/')) return false;
  const currentPath = window.location.pathname || '/';
  return parsed.pathname === '/' || parsed.pathname === currentPath;
}

function handleSameOriginAppScreen(parsed: URL): boolean {
  if (!isSameOriginAppScreen(parsed)) return false;
  const uid = parsed.searchParams.get('uid');
  if (uid && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<{uid: string}>(OPEN_INBOX_ITEM_EVENT, {detail: {uid}}));
  }
  return true;
}

function androidIntentOptionsFor(parsed: URL): AndroidIntentOptions | null {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return null;
  if (parsed.origin === window.location.origin) return null;
  if (!/Android/i.test(navigator.userAgent)) return null;
  if (typeof window.matchMedia !== 'function') return null;
  if (!window.matchMedia('(display-mode: standalone)').matches) return null;
  if (isNativeAppLinkHost(parsed.hostname)) return {};
  if (/Chrome\//i.test(navigator.userAgent)) return {packageName: ANDROID_CHROME_PACKAGE};
  return null;
}

function launchAndroidIntent(resolvedHref: string, options: AndroidIntentOptions): void {
  if (typeof document === 'undefined') return;
  const anchor = document.createElement('a');
  anchor.href = buildAndroidIntentUrl(resolvedHref, options);
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function handleExternalLinkClick(
  event: ExternalLinkClickEvent,
  href: string,
): ExternalLinkAction {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return 'default';
  }
  const parsed = parseHttpUrl(href);
  if (!parsed) return 'default';
  if (handleSameOriginAppScreen(parsed)) {
    event.preventDefault();
    return 'in-app';
  }
  const intentOptions = androidIntentOptionsFor(parsed);
  if (!intentOptions) return 'default';
  event.preventDefault();
  launchAndroidIntent(parsed.href, intentOptions);
  return 'intent';
}

export function openExternalUrl(href: string): void {
  const parsed = parseHttpUrl(href);
  if (!parsed) return;
  if (handleSameOriginAppScreen(parsed)) return;
  const intentOptions = androidIntentOptionsFor(parsed);
  if (intentOptions) {
    launchAndroidIntent(parsed.href, intentOptions);
    return;
  }
  if (typeof window !== 'undefined') {
    window.open(parsed.href, '_blank', 'noopener,noreferrer');
  }
}
