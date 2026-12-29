import {describe, expect, it} from 'vitest';
import {
  parseTailscaleStatus,
  readTailscale,
  resolveTailscaleCommand,
  serveCommand,
  serveMatchesPort,
} from '../src/tailscale.mjs';

const RUNNING_STATUS = JSON.stringify({
  BackendState: 'Running',
  Self: {DNSName: 'work-laptop.example.ts.net.'},
});

const SERVE_TO_19900 = JSON.stringify({
  TCP: {'9900': {HTTPS: true}},
  Web: {
    'work-laptop.example.ts.net:9900': {
      Handlers: {'/': {Proxy: 'http://127.0.0.1:19900'}},
    },
  },
});

describe('Decides the next step from Tailscale state', () => {
  it('returns the open URL when 9900 proxies to the local port', async () => {
    const calls: string[][] = [];
    const state = await readTailscale({
      command: '/usr/bin/tailscale',
      port: 19900,
      exec: async (_command, args) => {
        calls.push(args);
        return args[0] === 'status' ? RUNNING_STATUS : SERVE_TO_19900;
      },
    });
    expect(state).toEqual({
      state: 'ready',
      url: 'https://work-laptop.example.ts.net:9900/',
      host: 'work-laptop.example.ts.net',
    });
    expect(calls).toEqual([
      ['status', '--json'],
      ['serve', 'status', '--json'],
    ]);
  });

  it('returns a command pointing at the local port when serve targets another port', async () => {
    const state = await readTailscale({
      command: '/usr/bin/tailscale',
      port: 19950,
      exec: async (_command, args) => (args[0] === 'status' ? RUNNING_STATUS : SERVE_TO_19900),
    });
    expect(state).toEqual({
      state: 'needs-serve',
      command: 'tailscale serve --bg --https=9900 http://127.0.0.1:19950',
    });
  });

  it('returns the serve command when serve is not configured yet', async () => {
    const state = await readTailscale({
      command: '/usr/bin/tailscale',
      port: 19900,
      exec: async (_command, args) => (args[0] === 'status' ? RUNNING_STATUS : null),
    });
    expect(state).toEqual({
      state: 'needs-serve',
      command: 'tailscale serve --bg --https=9900 http://127.0.0.1:19900',
    });
  });

  it('returns tailscale up when Tailscale is not running', async () => {
    const calls: string[][] = [];
    const state = await readTailscale({
      command: '/usr/bin/tailscale',
      port: 19900,
      exec: async (_command, args) => {
        calls.push(args);
        return JSON.stringify({BackendState: 'NeedsLogin', Self: {DNSName: ''}});
      },
    });
    expect(state).toEqual({state: 'needs-login', command: 'tailscale up'});
    expect(calls).toEqual([['status', '--json']]);
  });

  it('returns tailscale up when status fails', async () => {
    const state = await readTailscale({
      command: '/usr/bin/tailscale',
      port: 19900,
      exec: async () => null,
    });
    expect(state).toEqual({state: 'needs-login', command: 'tailscale up'});
  });

  it('returns needs-install without running commands when the tailscale binary is missing', async () => {
    let called = false;
    const state = await readTailscale({
      command: null,
      port: 19900,
      exec: async () => {
        called = true;
        return null;
      },
    });
    expect(state).toEqual({state: 'needs-install'});
    expect(called).toBe(false);
  });
});

describe('Parses Tailscale output', () => {
  it('strips the trailing dot and returns null on invalid JSON', () => {
    expect(parseTailscaleStatus(RUNNING_STATUS)).toEqual({
      backend: 'Running',
      dnsName: 'work-laptop.example.ts.net',
    });
    expect(parseTailscaleStatus('not json')).toBeNull();
  });

  it('matches only a Proxy to the local port on loopback', () => {
    expect(serveMatchesPort(SERVE_TO_19900, 19900)).toBe(true);
    expect(serveMatchesPort(SERVE_TO_19900, 19950)).toBe(false);
    const remote = JSON.stringify({
      Web: {'work-laptop.example.ts.net:9900': {Handlers: {'/': {Proxy: 'http://10.0.0.5:19900'}}}},
    });
    expect(serveMatchesPort(remote, 19900)).toBe(false);
    expect(
      serveMatchesPort(
        JSON.stringify({
          Web: {'work-laptop.example.ts.net:8443': {Handlers: {'/': {Proxy: 'http://127.0.0.1:19900'}}}},
        }),
        19900,
      ),
    ).toBe(false);
  });

  it('includes the local port in the serve command', () => {
    expect(serveCommand(19900)).toBe('tailscale serve --bg --https=9900 http://127.0.0.1:19900');
  });

  it('finds the tailscale binary from PATH and OS-specific locations', () => {
    expect(
      resolveTailscaleCommand({
        platform: 'linux',
        env: {PATH: '/usr/local/bin:/usr/bin'},
        exists: (path: string) => path === '/usr/bin/tailscale',
      }),
    ).toBe('/usr/bin/tailscale');
    expect(
      resolveTailscaleCommand({
        platform: 'darwin',
        env: {PATH: '/usr/bin'},
        exists: (path: string) => path === '/Applications/Tailscale.app/Contents/MacOS/Tailscale',
      }),
    ).toBe('/Applications/Tailscale.app/Contents/MacOS/Tailscale');
    expect(
      resolveTailscaleCommand({
        platform: 'linux',
        env: {PATH: '/usr/bin'},
        exists: () => false,
      }),
    ).toBeNull();
  });
});
