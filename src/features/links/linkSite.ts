export const GENERIC_LINK_LABEL = 'Open link';

const BRANDED_HOSTS: ReadonlyArray<readonly [string, string]> = [
  ['docs.google.com', 'Google Docs'],
  ['slack.com', 'Slack'],
  ['linear.app', 'Linear'],
  ['github.com', 'GitHub'],
  ['notion.so', 'Notion'],
  ['notion.site', 'Notion'],
  ['notion.com', 'Notion'],
  ['figma.com', 'Figma'],
];

function parseHttpUrl(href: string): URL | null {
  try {
    const parsed = new URL(href);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function siteNameForUrl(href: string): string | null {
  const parsed = parseHttpUrl(href);
  if (!parsed) return null;
  let host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (host.startsWith('www.')) host = host.slice(4);
  const branded = BRANDED_HOSTS.find(([base]) => host === base || host.endsWith(`.${base}`));
  return branded ? branded[1] : host;
}

export function displayLinkLabel(label: string, href: string): string {
  if (label.trim() !== GENERIC_LINK_LABEL) return label;
  return siteNameForUrl(href) ?? label;
}

export function linkIconSrc(href: string): string | null {
  const parsed = parseHttpUrl(href);
  if (!parsed || parsed.protocol !== 'https:') return null;
  const rawHost = parsed.hostname;
  if (rawHost.startsWith('[') || rawHost.includes(':') || /^\d{1,3}(\.\d{1,3}){3}$/.test(rawHost)) {
    return null;
  }
  const host = rawHost.toLowerCase().replace(/\.+$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.ts.net') ||
    host.endsWith('.local') ||
    !host.includes('.')
  ) {
    return null;
  }
  return `./api/link-icon?url=${encodeURIComponent(href)}`;
}
