import {spawn as nodeSpawn} from 'node:child_process';
import {closeSync, mkdirSync, openSync} from 'node:fs';
import {request as httpRequest} from 'node:http';
import {connect as netConnect} from 'node:net';
import {homedir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DEFAULT_LOCAL_PORT, readTailscale, resolveTailscaleCommand, runTailscale} from './tailscale.mjs';

const STORAGE_KEY = 'server';
const START_TIMEOUT_MS = 8000;
const STOP_TIMEOUT_MS = 3000;

export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

export function checkHealth(port, {timeoutMs = 800} = {}) {
  const {promise, resolve} = Promise.withResolvers();
  const req = httpRequest(
    {host: '127.0.0.1', port, path: '/healthz', method: 'GET', timeout: timeoutMs, agent: false},
    (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        if (body.length < 4096) body += chunk;
      });
      res.on('end', () => {
        try {
          resolve(res.statusCode === 200 && JSON.parse(body)?.ok === true);
        } catch {
          resolve(false);
        }
      });
    },
  );
  req.on('timeout', () => {
    req.destroy();
    resolve(false);
  });
  req.on('error', () => resolve(false));
  req.end();
  return promise;
}

export function checkPortInUse(port, {timeoutMs = 500} = {}) {
  const {promise, resolve} = Promise.withResolvers();
  const socket = netConnect({host: '127.0.0.1', port});
  const finish = (value) => {
    socket.destroy();
    resolve(value);
  };
  socket.setTimeout(timeoutMs, () => finish(false));
  socket.once('connect', () => finish(true));
  socket.once('error', () => finish(false));
  return promise;
}

export function buildChildEnv(env, {webDist, tailscaleCommand}) {
  const childEnv = {};
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === 'string') childEnv[key] = value;
  }
  childEnv.ELECTRON_RUN_AS_NODE = '1';
  childEnv.ORCA_BOT_CHAT_DIST = webDist;
  if (tailscaleCommand) {
    const pathKey = Object.prototype.hasOwnProperty.call(childEnv, 'Path') ? 'Path' : 'PATH';
    const current = childEnv[pathKey] || '';
    const dir = dirname(tailscaleCommand);
    childEnv[pathKey] = current ? `${dir}${process.platform === 'win32' ? ';' : ':'}${current}` : dir;
  }
  return childEnv;
}

export function createPluginController(orca, options = {}) {
  const pluginRoot = options.pluginRoot;
  const cliPath = options.cliPath ?? join(pluginRoot, 'plugin/cli.mjs');
  const webDist = options.webDist ?? join(pluginRoot, 'plugin/web');
  const spawnProcess = options.spawnProcess ?? nodeSpawn;
  const execPath = options.execPath ?? process.execPath;
  const env = options.env ?? process.env;
  const home = options.home ?? homedir();
  const logFile = options.logFile ?? join(home, '.local', 'state', 'orca-bot-chat', 'plugin-server.log');
  const isAlive = options.isAlive ?? isProcessAlive;
  const health = options.health ?? checkHealth;
  const portInUse = options.portInUse ?? checkPortInUse;
  const killProcess = options.killProcess ?? ((pid, signal) => process.kill(pid, signal));
  const resolveTailscale = options.resolveTailscaleCommand ?? (() => resolveTailscaleCommand({env}));
  const execTailscale = options.runTailscale ?? runTailscale;
  const wait = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const now = options.now ?? Date.now;
  const startTimeoutMs = options.startTimeoutMs ?? START_TIMEOUT_MS;
  const stopTimeoutMs = options.stopTimeoutMs ?? STOP_TIMEOUT_MS;

  let tracked = null;
  let loaded = false;
  let lastError = null;
  let startPromise = null;
  let childExited = false;

  async function loadTracked() {
    if (loaded) return;
    loaded = true;
    const stored = await orca.storage.get(STORAGE_KEY);
    if (
      stored &&
      typeof stored === 'object' &&
      Number.isInteger(stored.pid) &&
      stored.pid > 0 &&
      Number.isInteger(stored.port) &&
      stored.port >= 1 &&
      stored.port <= 65535
    ) {
      tracked = {pid: stored.pid, port: stored.port};
    }
  }

  async function clearTracked() {
    tracked = null;
    await orca.storage.delete(STORAGE_KEY);
  }

  async function configuredPort() {
    const raw = await orca.settings.get('port');
    return Number.isInteger(raw) && raw >= 1024 && raw <= 65535 ? raw : DEFAULT_LOCAL_PORT;
  }

  async function terminate(pid) {
    if (!isAlive(pid)) return;
    try {
      killProcess(pid, 'SIGTERM');
    } catch {}
    const deadline = now() + stopTimeoutMs;
    while (now() < deadline) {
      if (!isAlive(pid)) return;
      await wait(80);
    }
    try {
      killProcess(pid, 'SIGKILL');
    } catch {}
    for (let attempt = 0; attempt < 10 && isAlive(pid); attempt += 1) {
      await wait(50);
    }
  }

  async function status() {
    await loadTracked();
    if (tracked && !isAlive(tracked.pid)) {
      await clearTracked();
    }
    let running = false;
    if (tracked) {
      running = await health(tracked.port);
    }
    const port = running ? tracked.port : await configuredPort();
    const phone = await readTailscale({
      command: resolveTailscale(),
      port,
      exec: execTailscale,
    });
    return {
      running,
      port,
      localUrl: `http://127.0.0.1:${port}/`,
      phone,
      error: running ? null : lastError,
    };
  }

  async function doStart() {
    lastError = null;
    await loadTracked();
    if (tracked && isAlive(tracked.pid) && (await health(tracked.port))) {
      return status();
    }
    if (tracked) {
      await terminate(tracked.pid);
      await clearTracked();
    }
    const port = await configuredPort();
    if (await portInUse(port)) {
      lastError = 'port-in-use';
      return status();
    }
    const tailscaleCommand = resolveTailscale();
    const childEnv = buildChildEnv(env, {webDist, tailscaleCommand});
    mkdirSync(dirname(logFile), {recursive: true});
    const logFd = openSync(logFile, 'a');
    let child;
    try {
      child = spawnProcess(execPath, [cliPath, '--port', String(port)], {
        cwd: pluginRoot,
        env: childEnv,
        detached: true,
        stdio: ['ignore', logFd, logFd],
        windowsHide: true,
      });
    } catch {
      closeSync(logFd);
      lastError = 'start-failed';
      return status();
    }
    closeSync(logFd);
    const pid = child?.pid;
    if (!Number.isInteger(pid) || pid <= 0) {
      lastError = 'start-failed';
      return status();
    }
    childExited = false;
    child.once?.('exit', () => {
      childExited = true;
    });
    child.once?.('error', () => {
      childExited = true;
    });
    child.unref?.();
    tracked = {pid, port};
    await orca.storage.set(STORAGE_KEY, tracked);
    const deadline = now() + startTimeoutMs;
    while (now() < deadline) {
      if (childExited || !isAlive(pid)) {
        await clearTracked();
        lastError = 'start-failed';
        return status();
      }
      if (await health(port)) {
        return status();
      }
      await wait(120);
    }
    await terminate(pid);
    await clearTracked();
    lastError = 'start-timeout';
    return status();
  }

  async function start() {
    if (!startPromise) {
      startPromise = doStart().finally(() => {
        startPromise = null;
      });
    }
    return startPromise;
  }

  async function stop() {
    if (startPromise) {
      try {
        await startPromise;
      } catch {}
    }
    await loadTracked();
    if (tracked) {
      await terminate(tracked.pid);
      await clearTracked();
    }
    lastError = null;
    return status();
  }

  return {status, start, stop};
}

export default async function activate(orca) {
  const pluginRoot = dirname(dirname(fileURLToPath(import.meta.url)));
  const controller = createPluginController(orca, {pluginRoot});
  const handle = (name, handler) => {
    if (typeof orca.panels?.handle === 'function') orca.panels.handle(name, handler);
  };
  handle('status', () => controller.status());
  handle('start', () => controller.start());
  handle('stop', () => controller.stop());
}
