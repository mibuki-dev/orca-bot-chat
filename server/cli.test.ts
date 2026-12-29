import {execFileSync, spawn} from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import {createServer as createNetServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {detectOrcaConfig, ensureVapidKey, parseCliArgs, startCli, startPushScan} from './cli.mjs';
import {loadVapidKeyPair} from './webpush.mjs';

const packageRoot = process.cwd();
const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, {recursive: true, force: true});
  }
});

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function freePort(): Promise<number> {
  const probe = createNetServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', () => resolve()));
  const address = probe.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

function capture() {
  let text = '';
  return {
    stream: {
      write(chunk: unknown) {
        text += String(chunk);
        return true;
      },
    },
    read: () => text,
  };
}

async function closeServer(server: {close: (cb: () => void) => void} | undefined): Promise<void> {
  if (!server) return;
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

describe('CLI arguments and first-run setup', () => {
  it('selects the demo with --demo or ORCA_BOT_CHAT_DEMO=1 and validates ports', () => {
    expect(parseCliArgs([], {})).toMatchObject({demo: false, port: 19900, help: false, version: false});
    expect(parseCliArgs(['--demo'], {})).toMatchObject({demo: true, port: 19700});
    expect(parseCliArgs([], {ORCA_BOT_CHAT_DEMO: '1'})).toMatchObject({demo: true, port: 19700});
    expect(parseCliArgs([], {ORCA_BOT_CHAT_DEMO: 'true'})).toMatchObject({demo: false, port: 19900});
    expect(parseCliArgs(['--port', '19876'], {})).toMatchObject({port: 19876});
    expect(parseCliArgs(['--port=19877'], {})).toMatchObject({port: 19877});
    expect(parseCliArgs([], {ORCA_BOT_CHAT_PORT: '19878'})).toMatchObject({port: 19878});
    expect(parseCliArgs(['--port', '19879'], {ORCA_BOT_CHAT_PORT: '19878'})).toMatchObject({port: 19879});
    expect(parseCliArgs(['--demo'], {ORCA_BOT_CHAT_PORT: '19878'})).toMatchObject({port: 19878});
    expect(parseCliArgs(['--help'], {})).toMatchObject({help: true});
    expect(() => parseCliArgs(['--unknown'], {})).toThrow();
    expect(() => parseCliArgs(['--port'], {})).toThrow();
    expect(() => parseCliArgs(['--port', '0'], {})).toThrow();
    expect(() => parseCliArgs(['--port', '70000'], {})).toThrow();
    expect(() => parseCliArgs(['--port', 'abc'], {})).toThrow();
    expect(() => parseCliArgs([], {ORCA_BOT_CHAT_PORT: 'abc'})).toThrow();
  });

  it('detects Orca config on Linux and macOS and honors environment overrides', () => {
    const linuxHome = makeTempDir('orca-detect-linux-');
    mkdirSync(join(linuxHome, '.config', 'orca'), {recursive: true});
    writeFileSync(join(linuxHome, '.config', 'orca', 'orca-environments.json'), '{"environments":[]}');
    writeFileSync(join(linuxHome, '.config', 'orca', 'bot-items.sqlite'), 'x');
    mkdirSync(join(linuxHome, '.local', 'state', 'orca-bot-chat'), {recursive: true});
    writeFileSync(join(linuxHome, '.local', 'state', 'orca-bot-chat', 'pairing.json'), '{}');

    const linux = detectOrcaConfig({home: linuxHome, platform: 'linux', env: {}});
    expect(linux.found).toBe(true);
    expect(linux.configDir).toBe(join(linuxHome, '.config', 'orca'));
    expect(linux.environmentsFile).toBe(join(linuxHome, '.config', 'orca', 'orca-environments.json'));
    expect(linux.environmentsFound).toBe(true);
    expect(linux.sqlitePath).toBe(join(linuxHome, '.config', 'orca', 'bot-items.sqlite'));
    expect(linux.stateDir).toBe(join(linuxHome, '.local', 'state', 'orca-bot-chat'));
    expect(linux.pairingFile).toBe(join(linuxHome, '.local', 'state', 'orca-bot-chat', 'pairing.json'));
    expect(linux.pairingFound).toBe(true);
    expect(linux.accessConfigFile).toBe(join(linuxHome, '.config', 'orca-bot-chat', 'access.json'));
    expect(linux.vapidKeyFile).toBe(join(linuxHome, '.config', 'orca-bot-chat', 'push-vapid.json'));

    const macHome = makeTempDir('orca-detect-macos-');
    const macOrcaDir = join(macHome, 'Library', 'Application Support', 'orca');
    mkdirSync(macOrcaDir, {recursive: true});
    writeFileSync(join(macOrcaDir, 'orca-environments.json'), '{"environments":[]}');
    writeFileSync(join(macOrcaDir, 'bot-items.sqlite'), 'x');
    const mac = detectOrcaConfig({home: macHome, platform: 'darwin', env: {}});
    expect(mac.found).toBe(true);
    expect(mac.configDir).toBe(macOrcaDir);
    expect(mac.environmentsFile).toBe(join(macOrcaDir, 'orca-environments.json'));
    expect(mac.environmentsFound).toBe(true);
    expect(mac.sqlitePath).toBe(join(macOrcaDir, 'bot-items.sqlite'));

    const emptyHome = makeTempDir('orca-detect-empty-');
    const empty = detectOrcaConfig({home: emptyHome, platform: 'linux', env: {}});
    expect(empty.found).toBe(false);
    expect(empty.configDir).toBeNull();
    expect(empty.environmentsFile).toBe(join(emptyHome, '.config', 'orca', 'orca-environments.json'));
    expect(empty.environmentsFound).toBe(false);
    expect(empty.sqlitePath).toBeNull();
    expect(empty.stateDir).toBe(join(emptyHome, '.local', 'state', 'orca-bot-chat'));
    expect(empty.pairingFile).toBe(join(emptyHome, '.local', 'state', 'orca-bot-chat', 'pairing.json'));
    expect(empty.pairingFound).toBe(false);

    const envHome = makeTempDir('orca-detect-env-');
    const customEnvironments = join(envHome, 'custom-env.json');
    const customSqlite = join(envHome, 'custom.sqlite');
    const customPairing = join(envHome, 'custom-pairing.json');
    const customState = join(envHome, 'custom-state');
    const customAccess = join(envHome, 'custom-access.json');
    writeFileSync(customEnvironments, '{}');
    writeFileSync(customSqlite, 'x');
    writeFileSync(customPairing, '{}');
    const withEnv = detectOrcaConfig({
      home: envHome,
      platform: 'linux',
      env: {
        ORCA_BOT_CHAT_ENVIRONMENTS: customEnvironments,
        ORCA_BOT_CHAT_SQLITE: customSqlite,
        ORCA_BOT_CHAT_PAIRING: customPairing,
        ORCA_BOT_CHAT_STATE: customState,
        ORCA_BOT_CHAT_ACCESS_CONFIG: customAccess,
      },
    });
    expect(withEnv.environmentsFile).toBe(customEnvironments);
    expect(withEnv.environmentsFound).toBe(true);
    expect(withEnv.sqlitePath).toBe(customSqlite);
    expect(withEnv.pairingFile).toBe(customPairing);
    expect(withEnv.stateDir).toBe(customState);
    expect(withEnv.accessConfigFile).toBe(customAccess);
    expect(withEnv.vapidKeyFile).toBe(join(envHome, '.config', 'orca-bot-chat', 'push-vapid.json'));
  });

  it('creates the VAPID key once in the config folder with mode 0600 and reuses it', () => {
    const home = makeTempDir('orca-vapid-');
    const configDir = join(home, '.config', 'orca-bot-chat');
    const first = ensureVapidKey(configDir);
    expect(first.created).toBe(true);
    expect(first.file).toBe(join(configDir, 'push-vapid.json'));
    expect(statSync(configDir).mode & 0o777).toBe(0o700);
    expect(statSync(first.file).mode & 0o777).toBe(0o600);
    const saved = JSON.parse(readFileSync(first.file, 'utf8'));
    const pair = loadVapidKeyPair(saved.privateKey);
    expect(pair.publicKeyB64.length).toBeGreaterThan(20);

    const second = ensureVapidKey(configDir);
    expect(second.created).toBe(false);
    expect(second.file).toBe(first.file);
    expect(readFileSync(first.file, 'utf8')).toBe(JSON.stringify(saved, null, 2));
  });

  it('prints --help and --version from bin and keeps the public package metadata', () => {
    const binPath = join(packageRoot, 'bin', 'orca-bot-chat.mjs');
    expect(existsSync(binPath)).toBe(true);
    expect(readFileSync(binPath, 'utf8').startsWith('#!/usr/bin/env node')).toBe(true);
    const pkg = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
    expect(pkg.name).toBe('orca-bot-chat');
    expect(String(pkg.description)).toMatch(/unofficial/i);
    expect(pkg.bin).toEqual({'orca-bot-chat': 'bin/orca-bot-chat.mjs'});
    expect(typeof pkg.scripts.start).toBe('string');
    expect(pkg.main).toBe('plugin/cli.mjs');
    expect(pkg.private).toBe(true);
    expect(pkg.engines.node).toBe('>=22');

    const help = execFileSync(process.execPath, [binPath, '--help'], {encoding: 'utf8'});
    expect(help).toContain('--demo');
    expect(help).toContain('node orca-bot-chat');
    expect(help).not.toContain('npx');
    expect(help).not.toContain('npm install -g');
    expect(help).toContain('ORCA_BOT_CHAT_DEMO=1');
    expect(help).toContain('tailscale serve');
    const version = execFileSync(process.execPath, [binPath, '--version'], {encoding: 'utf8'}).trim();
    expect(version).toBe(pkg.version);
  });
});

describe('CLI startup', () => {
  it('runs the push scan immediately and repeats it per ORCA_BOT_CHAT_PUSH_INTERVAL_MS', async () => {
    let calls = 0;
    let resolveSecond: (() => void) | undefined;
    const second = new Promise<void>((resolve) => {
      resolveSecond = resolve;
    });
    const fake = {
      scanPushOnce: async () => {
        calls += 1;
        if (calls >= 2) resolveSecond?.();
      },
    };
    const timer = startPushScan(fake, {ORCA_BOT_CHAT_PUSH_INTERVAL_MS: '10'});
    try {
      await second;
      expect(calls).toBeGreaterThanOrEqual(2);
    } finally {
      clearInterval(timer);
    }
    const one = {
      scanPushOnce: async () => {
        calls += 1;
      },
    };
    expect(startPushScan(one, {ORCA_BOT_CHAT_PUSH_INTERVAL_MS: '0'})).toBeNull();
    expect(calls).toBe(3);
  });

  it('uses the detected Orca config and config-folder VAPID key, prints the Tailscale Serve example, and returns live data', async () => {
    const home = makeTempDir('orca-cli-live-');
    const distDir = makeTempDir('orca-cli-live-dist-');
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>live</title>');
    const orcaDir = join(home, '.config', 'orca');
    mkdirSync(orcaDir, {recursive: true});
    writeFileSync(join(orcaDir, 'orca-environments.json'), JSON.stringify({environments: []}));
    writeFileSync(join(orcaDir, 'bot-items.sqlite'), 'x');
    const stateDir = join(home, '.local', 'state', 'orca-bot-chat');
    mkdirSync(stateDir, {recursive: true});
    writeFileSync(
      join(stateDir, 'pairing.json'),
      JSON.stringify({endpoint: 'ws://127.0.0.1:1', publicKeyB64: 'AA==', deviceToken: 'tok'}),
    );
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const out = capture();
    const err = capture();

    const started = await startCli(['--port', String(port)], {
      home,
      distDir,
      env: {ORCA_BOT_CHAT_OWNER: 'owner@example.com'},
      stdout: out.stream,
      stderr: err.stream,
    });
    try {
      expect(started.code).toBe(0);
      expect(started.url).toBe(`${base}/`);
      expect(err.read()).toBe('');
      const output = out.read();
      expect(output).toContain(`${base}/`);
      expect(output).toContain(orcaDir);
      expect(output).toContain('tailscale serve');
      expect(output).toContain('--https=9900');
      expect(output).toContain(`http://127.0.0.1:${port}`);

      const vapidPath = join(home, '.config', 'orca-bot-chat', 'push-vapid.json');
      expect(existsSync(vapidPath)).toBe(true);
      expect(statSync(vapidPath).mode & 0o777).toBe(0o600);
      const vapid = loadVapidKeyPair(JSON.parse(readFileSync(vapidPath, 'utf8')).privateKey);
      const pushConfig = await (await fetch(`${base}/api/push/config`)).json();
      expect(pushConfig.ok).toBe(true);
      expect(pushConfig.publicKey).toBe(vapid.publicKeyB64);

      const inboxRes = await fetch(`${base}/api/inbox`);
      const inboxText = await inboxRes.text();
      expect(inboxText).not.toMatch(/Atlas|Nova|Scout/);
      const inbox = JSON.parse(inboxText);
      expect(inbox.ok).toBe(false);
      expect(inbox.mode).toBeUndefined();
    } finally {
      await closeServer(started.server);
    }
  });

  it('prints exactly one next command when Orca is not paired yet', async () => {
    const home = makeTempDir('orca-cli-first-');
    const distDir = makeTempDir('orca-cli-first-dist-');
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>first</title>');
    const port = await freePort();
    const out = capture();
    const err = capture();

    const started = await startCli(['--port', String(port)], {
      home,
      distDir,
      env: {ORCA_BOT_CHAT_OWNER: 'owner@example.com'},
      stdout: out.stream,
      stderr: err.stream,
    });
    try {
      expect(started.code).toBe(0);
      const output = out.read();
      expect(output).toContain('Not connected to Orca yet');
      expect(output).toContain('node orca-bot-chat pair');
      expect(output.match(/node orca-bot-chat/g)).toEqual(['node orca-bot-chat']);
      expect(output).not.toMatch(/ENOENT|pairing\.json|orca environment add|--demo|tailscale serve/);
      expect(output).not.toContain('npx');
      expect(existsSync(join(home, '.config', 'orca-bot-chat', 'push-vapid.json'))).toBe(true);
    } finally {
      await closeServer(started.server);
    }
  });

  it('prints English messages regardless of LANG', async () => {
    const home = makeTempDir('orca-cli-lang-');
    const distDir = makeTempDir('orca-cli-lang-dist-');
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>lang</title>');

    for (const lang of [undefined, 'fr_FR.UTF-8', 'ja_JP.UTF-8']) {
      const env = {ORCA_BOT_CHAT_OWNER: 'owner@example.com', ...(lang ? {LANG: lang} : {})};
      const helpOut = capture();
      const help = await startCli(['--help'], {
        home,
        distDir,
        env,
        stdout: helpOut.stream,
        stderr: capture().stream,
      });
      expect(help.code).toBe(0);
      expect(helpOut.read()).toContain('Usage:');
      expect(helpOut.read()).not.toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);

      const out = capture();
      const err = capture();
      const started = await startCli(['--port', String(await freePort())], {
        home,
        distDir,
        env,
        stdout: out.stream,
        stderr: err.stream,
      });
      try {
        expect(started.code).toBe(0);
        expect(err.read()).toBe('');
        const output = out.read();
        expect(output).toContain('Open:');
        expect(output).toContain('Not connected to Orca yet');
        expect(output).toContain('node orca-bot-chat pair');
        expect(output).not.toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);
      } finally {
        await closeServer(started.server);
      }
    }
  });

  it('starts the demo with ORCA_BOT_CHAT_DEMO=1 without creating the config folder', async () => {
    const home = makeTempDir('orca-cli-env-demo-');
    const distDir = makeTempDir('orca-cli-env-demo-dist-');
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>demo</title>');
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const out = capture();
    const err = capture();

    const started = await startCli(['--port', String(port)], {
      home,
      distDir,
      env: {ORCA_BOT_CHAT_DEMO: '1', ORCA_BOT_CHAT_OWNER: 'owner@example.com'},
      stdout: out.stream,
      stderr: err.stream,
    });
    try {
      expect(started.code).toBe(0);
      expect(existsSync(join(home, '.config'))).toBe(false);
      const inbox = await (await fetch(`${base}/api/inbox`)).json();
      expect(inbox.mode).toBe('demo');
      expect(Object.keys(inbox.bots).sort()).toEqual(['Atlas', 'Nova', 'Scout']);
    } finally {
      await closeServer(started.server);
    }
  });

  it('exits 2 on bad arguments and 1 when binding to a non-loopback host', async () => {
    const home = makeTempDir('orca-cli-errors-');
    const distDir = makeTempDir('orca-cli-errors-dist-');
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>x</title>');
    const out = capture();
    const err = capture();
    const badArg = await startCli(['--bogus'], {home, distDir, stdout: out.stream, stderr: err.stream});
    expect(badArg.code).toBe(2);
    expect(badArg.server).toBeUndefined();
    expect(err.read().length).toBeGreaterThan(0);

    const out2 = capture();
    const err2 = capture();
    const port = await freePort();
    const nonLoopback = await startCli(['--demo', '--port', String(port)], {
      home,
      distDir,
      env: {ORCA_BOT_CHAT_OWNER: 'owner@example.com', ORCA_BOT_CHAT_HOST: '0.0.0.0'},
      stdout: out2.stream,
      stderr: err2.stream,
    });
    expect(nonLoopback.code).toBe(1);
    expect(nonLoopback.server).toBeUndefined();
    expect(err2.read()).toContain('127.0.0.1');
    expect(existsSync(join(home, '.config'))).toBe(false);
  });

  it('starts the demo from the copied package without build inputs and serves plugin/web next to plugin/cli.mjs', async () => {
    const home = makeTempDir('orca-main-home-');
    const app = makeTempDir('orca-main-app-');
    copyFileSync(join(packageRoot, 'package.json'), join(app, 'package.json'));
    mkdirSync(join(app, 'plugin', 'web'), {recursive: true});
    copyFileSync(join(packageRoot, 'plugin', 'cli.mjs'), join(app, 'plugin', 'cli.mjs'));
    writeFileSync(join(app, 'plugin', 'web', 'index.html'), '<!doctype html><title>plugin-web</title>');
    mkdirSync(join(app, 'dist'), {recursive: true});
    writeFileSync(join(app, 'dist', 'index.html'), '<!doctype html><title>dist-web</title>');

    const port = await freePort();
    const child = spawn(process.execPath, [app, '--demo', '--port', String(port)], {
      cwd: home,
      env: {HOME: home, PATH: process.env.PATH},
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    let errors = '';
    const exit = Promise.withResolvers<number | null>();
    child.once('close', (code) => exit.resolve(code));
    const exited = exit.promise;
    try {
      const readyResult = Promise.withResolvers<boolean>();
      const ready = readyResult.promise;
      child.stdout!.on('data', (chunk) => {
        output += String(chunk);
        if (output.includes('Open:')) readyResult.resolve(true);
      });
      child.stderr!.on('data', (chunk) => {
        errors += String(chunk);
      });
      void exited.then(() => readyResult.resolve(false));
      if (!(await ready)) throw new Error(`Demo did not start: ${output}\n${errors}`);
      const html = await (await fetch(`http://127.0.0.1:${port}/`)).text();
      expect(html).toContain('plugin-web');
      expect(html).not.toContain('dist-web');
    } finally {
      if (child.exitCode === null) child.kill('SIGTERM');
      await exited;
    }
  });
});

describe('Orca pairing command', () => {
  const offer = {
    v: 2,
    endpoint: 'ws://127.0.0.1:6791',
    publicKeyB64: Buffer.alloc(32, 1).toString('base64'),
    deviceToken: 'tok-pair',
    pairedDeviceId: 'device-1',
    scope: 'runtime',
  };
  const pairingUrl = `orca://pair?code=${Buffer.from(JSON.stringify(offer)).toString('base64url')}`;
  const okSpawn = () => ({
    status: 0,
    stdout: JSON.stringify({ok: true, result: {pairingUrl}}),
    stderr: '',
  });

  it('builds pairing.json from the orca pair --rotate --json link and reports success', async () => {
    const home = makeTempDir('orca-cli-pair-');
    const out = capture();
    const err = capture();
    let calledCommand: string | undefined;
    let calledArgs: string[] | undefined;
    const res = await startCli(['pair'], {
      home,
      env: {LANG: 'en_US.UTF-8'},
      stdout: out.stream,
      stderr: err.stream,
      orcaSpawn: (command: string, args: string[]) => {
        calledCommand = command;
        calledArgs = args;
        return okSpawn();
      },
    });
    expect(calledCommand).toBe('orca');
    expect(calledArgs).toEqual(['pair', '--rotate', '--json']);
    expect(res.code).toBe(0);
    expect(res.server).toBeUndefined();
    expect(err.read()).toBe('');
    expect(out.read()).toContain('Connected to Orca');
    const pairingFile = join(home, '.local', 'state', 'orca-bot-chat', 'pairing.json');
    expect(JSON.parse(readFileSync(pairingFile, 'utf8'))).toEqual({
      endpoint: offer.endpoint,
      publicKeyB64: offer.publicKeyB64,
      deviceToken: offer.deviceToken,
    });
    expect(statSync(pairingFile).mode & 0o777).toBe(0o600);
  });

  it('guides the next step without leaking ENOENT or file paths when Orca is not running', async () => {
    for (const [spawnResult, expected] of [
      [
        {
          status: 1,
          stdout: JSON.stringify({
            ok: false,
            error: {
              code: 'runtime_unavailable',
              message:
                'Could not read Orca runtime metadata at /secret/home/.config/orca/orca-runtime.json.',
            },
          }),
          stderr: '',
        },
        'Orca is not running',
      ],
      [
        {error: Object.assign(new Error('spawnSync orca ENOENT'), {code: 'ENOENT'})},
        "'orca' command not found",
      ],
    ] as const) {
      const home = makeTempDir('orca-cli-pair-err-');
      const out = capture();
      const err = capture();
      const res = await startCli(['pair'], {
        home,
        env: {LANG: 'en_US.UTF-8'},
        stdout: out.stream,
        stderr: err.stream,
        orcaSpawn: () => spawnResult,
      });
      expect(res.code).toBe(1);
      expect(res.server).toBeUndefined();
      expect(err.read()).toContain(expected);
      expect(err.read()).not.toMatch(/ENOENT|pairing\.json|\/secret\/home|orca environment add/);
      expect(out.read()).toBe('');
      expect(existsSync(join(home, '.local', 'state', 'orca-bot-chat', 'pairing.json'))).toBe(false);
    }
  });

  it('keeps pair messages in English even when LANG is ja', async () => {
    const home = makeTempDir('orca-cli-pair-ja-');
    const out = capture();
    const err = capture();
    const res = await startCli(['pair'], {
      home,
      env: {LANG: 'ja_JP.UTF-8'},
      stdout: out.stream,
      stderr: err.stream,
      orcaSpawn: okSpawn,
    });
    expect(res.code).toBe(0);
    expect(err.read()).toBe('');
    expect(out.read()).toContain('Connected to Orca');
    expect(out.read()).not.toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);

    const out2 = capture();
    const err2 = capture();
    const missing = await startCli(['pair'], {
      home,
      env: {LANG: 'ja_JP.UTF-8'},
      stdout: out2.stream,
      stderr: err2.stream,
      orcaSpawn: () => ({error: Object.assign(new Error('ENOENT'), {code: 'ENOENT'})}),
    });
    expect(missing.code).toBe(1);
    expect(err2.read()).toContain('orca');
    expect(err2.read()).not.toContain('ENOENT');
  });

  it('accepts pair in parseCliArgs', () => {
    expect(parseCliArgs(['pair'], {})).toMatchObject({pair: true, demo: false});
    expect(parseCliArgs([], {})).toMatchObject({pair: false});
  });
});

describe('CLI usage push', () => {
  const nowMs = Date.parse('2026-12-29T00:00:00.000Z');

  function ompFixture() {
    return {
      generatedAt: nowMs,
      reports: [
        {
          provider: 'stencil',
          fetchedAt: nowMs,
          limits: [
            {
              id: 'stencil:5h',
              label: 'omp pass',
              scope: {provider: 'stencil', windowId: '5h', shared: true},
              window: {
                id: '5h',
                label: '5 Hour',
                durationMs: 18_000_000,
                resetsAt: nowMs + 3600_000,
              },
              amount: {usedFraction: 0.5849},
            },
            {
              id: 'stencil:7d',
              label: 'omp pass',
              scope: {provider: 'stencil', windowId: '7d', shared: true},
              window: {
                id: '7d',
                label: 'Weekly',
                durationMs: 604_800_000,
                resetsAt: nowMs + 2 * 86400_000,
              },
              amount: {usedFraction: 0.3606},
            },
          ],
          metadata: {
            endpoint: 'https://cloud.stencil.so/v1/usage',
            email: 'owner-secret@example.com',
            accountId: 'acct-secret-account',
            workspaceId: 'secret-folder-name',
            subscriptionPlan: 'Core Contract',
          },
        },
      ],
    };
  }

  function pushOptions(home: string, overrides: Record<string, unknown> = {}) {
    return {
      home,
      env: {ORCA_BOT_CHAT_STATE: join(home, '.local', 'state', 'orca-bot-chat')},
      runOmpCommand: async () => JSON.stringify(ompFixture()),
      loadOmpModels: async () => ({models: []}),
      now: () => nowMs,
      ...overrides,
    };
  }

  it('parses usage push options and requires --to', () => {
    const parsed = parseCliArgs(
      ['usage', 'push', '--to', 'https://example.ts.net:9900', '--label', 'Scout', '--dry-run'],
      {},
    );
    expect(parsed).toMatchObject({
      usagePush: true,
      to: 'https://example.ts.net:9900',
      label: 'Scout',
      dryRun: true,
    });
    expect(() => parseCliArgs(['usage', 'push', '--label', 'Scout'], {})).toThrow(/--to/);
    expect(() => parseCliArgs(['usage', 'push', '--to', 'https://example.ts.net:9900', '--bogus'], {})).toThrow();
  });

  it('prints only the payload in dry-run and never sends omp metadata', async () => {
    const home = makeTempDir('orca-cli-push-dry-');
    const out = capture();
    const err = capture();
    let fetchCalls = 0;
    const result = await startCli(
      [
        'usage',
        'push',
        '--to',
        'https://example.ts.net:9900',
        '--label',
        'Scout',
        '--dry-run',
      ],
      pushOptions(home, {
        stdout: out.stream,
        stderr: err.stream,
        fetchImpl: async () => {
          fetchCalls += 1;
          throw new Error('dry-run must not send');
        },
      }),
    );
    expect(result.code).toBe(0);
    expect(fetchCalls).toBe(0);
    expect(err.read()).toBe('');
    const text = out.read();
    const payload = JSON.parse(text);
    expect(payload.label).toBe('Scout');
    expect(Object.keys(payload).sort()).toEqual(['label', 'windows']);
    expect(payload.windows).toEqual([
      {
        id: '5h',
        label: '5h window',
        usedPercent: 58.5,
        resetsAt: nowMs + 3600_000,
        windowMinutes: 300,
        localCostUsd: 0,
      },
      {
        id: '7d',
        label: 'Weekly',
        usedPercent: 36.1,
        resetsAt: nowMs + 2 * 86400_000,
        windowMinutes: 10080,
        localCostUsd: 0,
      },
    ]);
    for (const secret of [
      'owner-secret@example.com',
      'acct-secret-account',
      'secret-folder-name',
      'Core Contract',
      'cloud.stencil.so',
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it('posts the payload to /api/usage/push with the screen origin', async () => {
    const home = makeTempDir('orca-cli-push-send-');
    const out = capture();
    const err = capture();
    const requests: Array<{
      url: string;
      headers: Record<string, string>;
      body: string;
    }> = [];
    const result = await startCli(
      [
        'usage',
        'push',
        '--to',
        'https://example.ts.net:9900/',
        '--label',
        'Scout',
      ],
      pushOptions(home, {
        stdout: out.stream,
        stderr: err.stream,
        fetchImpl: async (input: unknown, init?: RequestInit) => {
          requests.push({
            url: String(input),
            headers: (init?.headers ?? {}) as Record<string, string>,
            body: String(init?.body ?? ''),
          });
          return new Response(JSON.stringify({ok: true}), {
            status: 200,
            headers: {'content-type': 'application/json'},
          });
        },
      }),
    );
    expect(result.code).toBe(0);
    expect(err.read()).toBe('');
    expect(requests).toHaveLength(1);
    expect(requests[0]!.url).toBe('https://example.ts.net:9900/api/usage/push');
    expect(requests[0]!.headers).toMatchObject({
      'content-type': 'application/json',
      origin: 'https://example.ts.net:9900',
    });
    const body = JSON.parse(requests[0]!.body);
    expect(body.label).toBe('Scout');
    expect(body.windows).toHaveLength(2);
    expect(Object.keys(body).sort()).toEqual(['label', 'windows']);
    expect(Object.keys(body.windows[0]).sort()).toEqual([
      'id',
      'label',
      'localCostUsd',
      'resetsAt',
      'usedPercent',
      'windowMinutes',
    ]);
  });

  it('returns a failure when the screen rejects the push', async () => {
    const home = makeTempDir('orca-cli-push-fail-');
    const out = capture();
    const err = capture();
    const result = await startCli(
      ['usage', 'push', '--to', 'https://example.ts.net:9900', '--label', 'Scout'],
      pushOptions(home, {
        stdout: out.stream,
        stderr: err.stream,
        fetchImpl: async () =>
          new Response(JSON.stringify({ok: false, error: 'Invalid usage push payload'}), {
            status: 400,
            headers: {'content-type': 'application/json'},
          }),
      }),
    );
    expect(result.code).toBe(1);
    expect(out.read()).toBe('');
    expect(err.read()).toContain('400');
  });
});
