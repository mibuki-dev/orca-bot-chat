import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  buildAndroidIntentUrl,
  handleExternalLinkClick,
  isNativeAppLinkHost,
  OPEN_INBOX_ITEM_EVENT,
  openExternalUrl,
  readOpenInboxItemUid,
  type ExternalLinkClickEvent,
} from './externalLink';

const ANDROID_CHROME_UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ANDROID_FIREFOX_UA =
  'Mozilla/5.0 (Android 15; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0';
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const MAC_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const originalMatchMedia = window.matchMedia;

function setBrowserEnv({userAgent, standalone}: {userAgent: string; standalone: boolean}) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: standalone && query === '(display-mode: standalone)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}

function makeClickEvent(
  overrides: Partial<ExternalLinkClickEvent> = {},
): ExternalLinkClickEvent & {prevented: boolean} {
  const event = {
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented: false,
    prevented: false,
    preventDefault() {
      event.prevented = true;
    },
    ...overrides,
  };
  return event;
}

describe('externalLink', () => {
  let clickedHrefs: string[] = [];

  beforeEach(() => {
    clickedHrefs = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clickedHrefs.push(this.getAttribute('href') ?? '');
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'matchMedia', {configurable: true, value: originalMatchMedia});
  });

  it('builds an intent:// with no package, B.create_new_tab=true, and S.browser_fallback_url', () => {
    const resolved = 'https://github.com/acme/sample-app/pull/4?x=1';
    const intent = buildAndroidIntentUrl(resolved);
    expect(intent).toBe(
      'intent://github.com/acme/sample-app/pull/4?x=1#Intent;scheme=https;' +
        'action=android.intent.action.VIEW;' +
        'category=android.intent.category.BROWSABLE;' +
        'B.create_new_tab=true;' +
        `S.browser_fallback_url=${encodeURIComponent(resolved)};end`,
    );
    expect(intent).not.toContain('package=');
  });

  it('builds an intent:// with package=com.android.chrome and B.create_new_tab=true', () => {
    const resolved = 'https://work-laptop.example.ts.net:8890/doc';
    const intent = buildAndroidIntentUrl(resolved, {packageName: 'com.android.chrome'});
    expect(intent).toBe(
      'intent://work-laptop.example.ts.net:8890/doc#Intent;scheme=https;' +
        'action=android.intent.action.VIEW;' +
        'category=android.intent.category.BROWSABLE;' +
        'package=com.android.chrome;' +
        'B.create_new_tab=true;' +
        `S.browser_fallback_url=${encodeURIComponent(resolved)};end`,
    );
  });

  it('allowlists only native-app hosts and excludes ts.net and general sites', () => {
    for (const host of [
      'github.com',
      'www.github.com',
      'gist.github.com',
      'linear.app',
      'slack.com',
      'team.slack.com',
      'notion.so',
      'www.notion.so',
      'notion.site',
      'team.notion.site',
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'youtu.be',
      'x.com',
      'www.x.com',
      'twitter.com',
      'www.twitter.com',
      'figma.com',
      'www.figma.com',
      'discord.com',
      'discord.gg',
      'mail.google.com',
      'calendar.google.com',
      'docs.google.com',
      'drive.google.com',
      'meet.google.com',
      'play.google.com',
      'maps.google.com',
    ]) {
      expect(isNativeAppLinkHost(host), host).toBe(true);
    }
    for (const host of [
      'work-laptop.example.ts.net',
      'example.ts.net',
      'localhost',
      '127.0.0.1',
      'example.com',
      'notgithub.com',
      'evilslack.com',
      'slack.com.evil.example',
      'google.com',
    ]) {
      expect(isNativeAppLinkHost(host), host).toBe(false);
    }
  });

  it('left-clicking an allowlisted link in Android standalone fires an intent:// with no package', () => {
    setBrowserEnv({userAgent: ANDROID_CHROME_UA, standalone: true});
    const event = makeClickEvent();
    expect(handleExternalLinkClick(event, 'https://linear.app/acme/issue/ABC-1')).toBe('intent');
    expect(event.prevented).toBe(true);
    expect(clickedHrefs).toEqual([
      buildAndroidIntentUrl('https://linear.app/acme/issue/ABC-1'),
    ]);
  });

  it('Android Chrome standalone fires other-port ts.net and general URLs as com.android.chrome new-tab intents', () => {
    setBrowserEnv({userAgent: ANDROID_CHROME_UA, standalone: true});
    for (const href of [
      'https://work-laptop.example.ts.net:8890/doc',
      'https://work-laptop.example.ts.net:8443/doc',
      'https://work-laptop.example.ts.net:9910/doc',
      'https://example.com/guide',
    ]) {
      clickedHrefs = [];
      const event = makeClickEvent();
      expect(handleExternalLinkClick(event, href), href).toBe('intent');
      expect(event.prevented, href).toBe(true);
      expect(clickedHrefs, href).toEqual([
        buildAndroidIntentUrl(href, {packageName: 'com.android.chrome'}),
      ]);
    }
  });

  it('non-Chrome UA in Android standalone uses normal navigation for general URLs instead of intent', () => {
    setBrowserEnv({userAgent: ANDROID_FIREFOX_UA, standalone: true});
    for (const href of [
      'https://work-laptop.example.ts.net:8890/doc',
      'https://example.com/guide',
    ]) {
      const event = makeClickEvent();
      expect(handleExternalLinkClick(event, href), href).toBe('default');
      expect(event.prevented, href).toBe(false);
    }
    expect(clickedHrefs).toEqual([]);

    const allowlistEvent = makeClickEvent();
    expect(handleExternalLinkClick(allowlistEvent, 'https://github.com/acme/repo')).toBe(
      'intent',
    );
    expect(allowlistEvent.prevented).toBe(true);
    expect(clickedHrefs).toEqual([buildAndroidIntentUrl('https://github.com/acme/repo')]);
  });

  it('does not use intent outside Android standalone, on modifier clicks, or on already prevented events', () => {
    for (const env of [
      {userAgent: IPHONE_UA, standalone: true},
      {userAgent: MAC_UA, standalone: true},
      {userAgent: ANDROID_CHROME_UA, standalone: false},
      {userAgent: IPHONE_UA, standalone: false},
    ]) {
      for (const href of ['https://github.com/acme/repo', 'https://example.com/guide']) {
        setBrowserEnv(env);
        const event = makeClickEvent();
        expect(handleExternalLinkClick(event, href), href).toBe('default');
        expect(event.prevented, href).toBe(false);
      }
    }
    setBrowserEnv({userAgent: ANDROID_CHROME_UA, standalone: true});
    for (const override of [
      {metaKey: true},
      {ctrlKey: true},
      {shiftKey: true},
      {altKey: true},
      {button: 1},
      {defaultPrevented: true},
    ]) {
      const event = makeClickEvent(override);
      expect(handleExternalLinkClick(event, 'https://github.com/acme/repo')).toBe('default');
      expect(event.prevented).toBe(false);
    }
    expect(clickedHrefs).toEqual([]);
  });

  it('handles same-origin app links in-app in Android standalone and notifies when uid is present', () => {
    setBrowserEnv({userAgent: ANDROID_CHROME_UA, standalone: true});
    const origin = window.location.origin;
    const seen: string[] = [];
    const onOpen = (event: Event) => {
      const uid = readOpenInboxItemUid(event);
      if (uid) seen.push(uid);
    };
    window.addEventListener(OPEN_INBOX_ITEM_EVENT, onOpen);
    try {
      const uidEvent = makeClickEvent();
      expect(handleExternalLinkClick(uidEvent, `${origin}/?uid=live-569`)).toBe('in-app');
      expect(uidEvent.prevented).toBe(true);
      expect(seen).toEqual(['live-569']);
      expect(clickedHrefs).toEqual([]);

      const rootEvent = makeClickEvent();
      expect(handleExternalLinkClick(rootEvent, `${origin}/`)).toBe('in-app');
      expect(rootEvent.prevented).toBe(true);
      expect(seen).toEqual(['live-569']);
      expect(clickedHrefs).toEqual([]);

      const apiEvent = makeClickEvent();
      expect(handleExternalLinkClick(apiEvent, `${origin}/api/inbox`)).toBe('default');
      expect(apiEvent.prevented).toBe(false);

      const otherPathEvent = makeClickEvent();
      expect(handleExternalLinkClick(otherPathEvent, `${origin}/somewhere-else`)).toBe('default');
      expect(otherPathEvent.prevented).toBe(false);
    } finally {
      window.removeEventListener(OPEN_INBOX_ITEM_EVENT, onOpen);
    }
  });

  it('openExternalUrl for keyboard shortcuts uses the same decision', () => {
    setBrowserEnv({userAgent: ANDROID_CHROME_UA, standalone: true});
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    openExternalUrl('https://github.com/acme/repo');
    expect(clickedHrefs).toEqual([buildAndroidIntentUrl('https://github.com/acme/repo')]);
    expect(openSpy).not.toHaveBeenCalled();

    clickedHrefs = [];
    openExternalUrl('https://work-laptop.example.ts.net:8890/doc');
    expect(clickedHrefs).toEqual([
      buildAndroidIntentUrl('https://work-laptop.example.ts.net:8890/doc', {
        packageName: 'com.android.chrome',
      }),
    ]);
    expect(openSpy).not.toHaveBeenCalled();

    const origin = window.location.origin;
    const seen: string[] = [];
    const onOpen = (event: Event) => {
      const uid = readOpenInboxItemUid(event);
      if (uid) seen.push(uid);
    };
    window.addEventListener(OPEN_INBOX_ITEM_EVENT, onOpen);
    try {
      openExternalUrl(`${origin}/?uid=abc`);
      openExternalUrl(`${origin}/`);
    } finally {
      window.removeEventListener(OPEN_INBOX_ITEM_EVENT, onOpen);
    }
    expect(seen).toEqual(['abc']);
    expect(openSpy).not.toHaveBeenCalled();

    setBrowserEnv({userAgent: MAC_UA, standalone: false});
    openExternalUrl('https://example.com/guide');
    expect(openSpy).toHaveBeenCalledWith(
      'https://example.com/guide',
      '_blank',
      'noopener,noreferrer',
    );
  });
});
