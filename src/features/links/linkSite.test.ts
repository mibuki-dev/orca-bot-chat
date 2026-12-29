import {describe, expect, it} from 'vitest';
import {displayLinkLabel, linkIconSrc, siteNameForUrl} from './linkSite';

describe('linkSite', () => {
  it('maps known services to brand names and falls back to the host without www', () => {
    expect(siteNameForUrl('https://example.slack.com/archives/C123')).toBe('Slack');
    expect(siteNameForUrl('https://linear.app/acme/issue/ABC-1')).toBe('Linear');
    expect(siteNameForUrl('https://github.com/acme/repo/pull/1')).toBe('GitHub');
    expect(siteNameForUrl('https://docs.google.com/document/d/abc')).toBe('Google Docs');
    expect(siteNameForUrl('https://www.notion.so/page')).toBe('Notion');
    expect(siteNameForUrl('https://team.notion.site/page')).toBe('Notion');
    expect(siteNameForUrl('https://www.notion.com/page')).toBe('Notion');
    expect(siteNameForUrl('https://www.figma.com/file/abc')).toBe('Figma');
    expect(siteNameForUrl('https://www.mibuki.dev/notes/1')).toBe('mibuki.dev');
    expect(siteNameForUrl('https://work-laptop.example.ts.net:8443/doc')).toBe(
      'work-laptop.example.ts.net',
    );
    expect(siteNameForUrl('http://192.0.2.10:8890/doc')).toBe('192.0.2.10');
    expect(siteNameForUrl('http://localhost:3000/')).toBe('localhost');
    expect(siteNameForUrl('not a url')).toBeNull();
  });

  it('replaces the generic Open link label with the site name and keeps written labels', () => {
    expect(displayLinkLabel('Open link', 'https://example.slack.com/archives/C1')).toBe('Slack');
    expect(displayLinkLabel('Open link', 'https://mibuki.dev/posts/1')).toBe('mibuki.dev');
    expect(displayLinkLabel('Open link', 'https://work-laptop.example.ts.net/doc')).toBe(
      'work-laptop.example.ts.net',
    );
    expect(displayLinkLabel('Design', 'https://docs.google.com/document/d/abc')).toBe('Design');
    expect(displayLinkLabel('Open link', 'not a url')).toBe('Open link');
  });

  it('builds icon URLs only for public https hosts and returns null for IP, localhost, and Tailscale', () => {
    const slackUrl = 'https://example.slack.com/archives/C1';
    expect(linkIconSrc(slackUrl)).toBe(
      `./api/link-icon?url=${encodeURIComponent(slackUrl)}`,
    );
    expect(linkIconSrc('http://example.com/guide')).toBeNull();
    expect(linkIconSrc('https://192.0.2.10/doc')).toBeNull();
    expect(linkIconSrc('https://[2001:db8::1]/doc')).toBeNull();
    expect(linkIconSrc('https://localhost:8443/doc')).toBeNull();
    expect(linkIconSrc('https://work-laptop.example.ts.net:8443/doc')).toBeNull();
  });
});
