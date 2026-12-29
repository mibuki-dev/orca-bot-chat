import {EventEmitter} from 'node:events';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import activate, {createPluginController} from '../src/worker.mjs';

type StoredServer = {pid: number; port: number};

function createMockOrca(options: {port?: number; stored?: StoredServer | null} = {}) {
  const settings: Record<string, unknown> = {port: options.port ?? 19900};
  const store = new Map<string, unknown>();
  if (options.stored) store.set('server', options.stored);
  const handlers = new Map<string, (input: unknown, context: unknown) => unknown>();
  const orca = {
    storage: {
      async get(key: string) {
        return store.has(key) ? store.get(key) : null;
      },
      async set(key: string, value: unknown) {
        store.set(key, value);
      },
      async delete(key: string) {
        store.delete(key);
      },
    },
    settings: {
      async get(key: string) {
        return settings[key];
      },
    },
    panels: {
      handle(name: string, handler: (input: unknown, context: unknown) => unknown) {
        handlers.set(name, handler);
        return {dispose() {}};
      },
      post() {},
    },
    log() {},
  };
  return {orca, store, handlers, settings};
}

function createHarness(options: {port?: number; stored?: StoredServer | null; tailscale?: {command: string | null; status?: string | null; serve?: string | null}} = {}) {
  const tempDir = mkdtempSync(join(tmpdir(), 'bot-chat-plugin-'));
  const mock = createMockOrca(options);
  const spawned: {command: string; args: string[]; options: Record<string, unknown>}[] = [];
  const processes = new Map<number, {alive: boolean; signals: string[]; emitter: EventEmitter}>();
  const state = {
    healthy: new Set<number>(),
    portsInUse: new Set<number>(),
    exitOnSpawn: false,
    resistSigterm: false,
  };
  let nextPid = 4200;

  const spawnProcess = (command: string, args: string[], spawnOptions: Record<string, unknown>) => {
    spawned.push({command, args, options: spawnOptions});
    const pid = nextPid++;
    const emitter = new EventEmitter();
    const proc = {alive: !state.exitOnSpawn, signals: [] as string[], emitter};
    processes.set(pid, proc);
    const port = Number(args[args.indexOf('--port') + 1]);
    queueMicrotask(() => {
      if (state.exitOnSpawn) emitter.emit('exit', 1, null);
      else state.healthy.add(port);
    });
    return Object.assign(emitter, {
      pid,
      unref() {},
    });
  };

  const tailscale = options.tailscale ?? {command: null};
  const controller = createPluginController(mock.orca, {
    pluginRoot: '/tmp/example-plugin',
    spawnProcess,
    execPath: '/opt/orca/orca-ide',
    env: {PATH: '/usr/bin', HOME: '/tmp/example-home'},
    home: '/tmp/example-home',
    logFile: join(tempDir, 'server.log'),
    isAlive: (pid: number) => processes.get(pid)?.alive ?? false,
    health: async (port: number) => state.healthy.has(port),
    portInUse: async (port: number) => state.portsInUse.has(port),
    killProcess: (pid: number, signal: string) => {
      const proc = processes.get(pid);
      if (!proc) return;
      proc.signals.push(signal);
      if (signal === 'SIGKILL' || !state.resistSigterm) proc.alive = false;
    },
    resolveTailscaleCommand: () => tailscale.command,
    runTailscale: async (_command: string, args: string[]) => {
      if (args[0] === 'status') return tailscale.status ?? null;
      return tailscale.serve ?? null;
    },
    sleep: async () => {},
    startTimeoutMs: 25,
    stopTimeoutMs: 25,
  });

  return {
    tempDir,
    mock,
    controller,
    spawned,
    processes,
    state,
    cleanup: () => rmSync(tempDir, {recursive: true, force: true}),
  };
}

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

describe('Plugin worker starts and stops the server', () => {
  it('starts the CLI bundle with --port, returns status and URL, and removes it on stop', async () => {
    const h = createHarness();
    cleanups.push(h.cleanup);

    const started = await h.controller.start();
    expect(h.spawned).toHaveLength(1);
    expect(h.spawned[0].command).toBe('/opt/orca/orca-ide');
    expect(h.spawned[0].args).toEqual(['/tmp/example-plugin/plugin/cli.mjs', '--port', '19900']);
    const env = h.spawned[0].options.env as Record<string, string>;
    expect(env.ELECTRON_RUN_AS_NODE).toBe('1');
    expect(env.ORCA_BOT_CHAT_DIST).toBe('/tmp/example-plugin/plugin/web');
    expect(env.PATH).toBe('/usr/bin');
    expect(h.spawned[0].options.detached).toBe(true);
    expect(started).toMatchObject({
      running: true,
      port: 19900,
      localUrl: 'http://127.0.0.1:19900/',
      error: null,
      phone: {state: 'needs-install'},
    });
    expect(h.mock.store.get('server')).toMatchObject({port: 19900});

    const again = await h.controller.start();
    expect(again.running).toBe(true);
    expect(h.spawned).toHaveLength(1);

    const stopped = await h.controller.stop();
    const pid = (h.mock.store.get('server') as StoredServer | undefined)?.pid;
    expect(pid).toBeUndefined();
    expect(stopped.running).toBe(false);
    expect(stopped.error).toBeNull();
    expect([...h.processes.values()][0].signals).toContain('SIGTERM');
    expect(h.mock.store.has('server')).toBe(false);
  });

  it('returns port-in-use without starting when the port is busy', async () => {
    const h = createHarness();
    cleanups.push(h.cleanup);
    h.state.portsInUse.add(19900);

    const result = await h.controller.start();
    expect(result).toMatchObject({running: false, port: 19900, error: 'port-in-use'});
    expect(h.spawned).toHaveLength(0);
    expect(h.mock.store.has('server')).toBe(false);
  });

  it('uses the configured port in the Tailscale next-step command too', async () => {
    const h = createHarness({
      port: 19950,
      tailscale: {
        command: '/usr/bin/tailscale',
        status: JSON.stringify({BackendState: 'Running', Self: {DNSName: 'work-laptop.example.ts.net.'}}),
        serve: null,
      },
    });
    cleanups.push(h.cleanup);

    const result = await h.controller.start();
    expect(h.spawned[0].args).toEqual(['/tmp/example-plugin/plugin/cli.mjs', '--port', '19950']);
    expect(result.running).toBe(true);
    expect(result.phone).toEqual({
      state: 'needs-serve',
      command: 'tailscale serve --bg --https=9900 http://127.0.0.1:19950',
    });
  });

  it('treats a stored pid that is no longer alive as stopped and clears it', async () => {
    const h = createHarness({stored: {pid: 9999, port: 19900}});
    cleanups.push(h.cleanup);

    const status = await h.controller.status();
    expect(status.running).toBe(false);
    expect(h.mock.store.has('server')).toBe(false);
  });

  it('returns start-failed and clears storage when the child exits right after start', async () => {
    const h = createHarness();
    cleanups.push(h.cleanup);
    h.state.exitOnSpawn = true;

    const result = await h.controller.start();
    expect(result).toMatchObject({running: false, error: 'start-failed'});
    expect(h.mock.store.has('server')).toBe(false);
  });

  it('falls back to SIGKILL when SIGTERM does not stop the process', async () => {
    const h = createHarness();
    cleanups.push(h.cleanup);
    h.state.resistSigterm = true;

    await h.controller.start();
    const result = await h.controller.stop();
    expect(result.running).toBe(false);
    const signals = [...h.processes.values()][0].signals;
    expect(signals).toEqual(['SIGTERM', 'SIGKILL']);
  });

  it('handles status / start / stop from the panel', async () => {
    const {orca, handlers} = createMockOrca();
    await activate(orca as never);
    expect([...handlers.keys()].sort()).toEqual(['start', 'status', 'stop']);
  });
});
