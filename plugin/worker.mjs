// plugin/src/worker.mjs
import { spawn as nodeSpawn } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { connect as netConnect } from "node:net";
import { homedir } from "node:os";
import { dirname, join as join2 } from "node:path";
import { fileURLToPath } from "node:url";

// plugin/src/tailscale.mjs
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { delimiter, join } from "node:path";
var DEFAULT_LOCAL_PORT = 19900;
var TAILSCALE_HTTPS_PORT = 9900;
function tailscaleCandidates(platform = process.platform) {
  if (platform === "darwin") {
    return [
      "/Applications/Tailscale.app/Contents/MacOS/Tailscale",
      "/opt/homebrew/bin/tailscale",
      "/usr/local/bin/tailscale"
    ];
  }
  if (platform === "win32") {
    return ["C:\\Program Files\\Tailscale\\tailscale.exe", "C:\\Program Files (x86)\\Tailscale\\tailscale.exe"];
  }
  return ["/usr/bin/tailscale", "/usr/local/bin/tailscale"];
}
function resolveTailscaleCommand({ platform = process.platform, env = process.env, exists = existsSync } = {}) {
  const names = platform === "win32" ? ["tailscale.exe", "tailscale"] : ["tailscale"];
  const pathValue = env.PATH || env.Path || "";
  for (const dir of pathValue.split(delimiter).filter(Boolean)) {
    for (const name of names) {
      const candidate = join(dir, name);
      if (exists(candidate)) return candidate;
    }
  }
  for (const candidate of tailscaleCandidates(platform)) {
    if (exists(candidate)) return candidate;
  }
  return null;
}
function parseTailscaleStatus(stdout) {
  let data;
  try {
    data = JSON.parse(stdout);
  } catch {
    return null;
  }
  const backend = typeof data?.BackendState === "string" ? data.BackendState : "";
  const rawName = typeof data?.Self?.DNSName === "string" ? data.Self.DNSName.trim() : "";
  return { backend, dnsName: rawName.replace(/\.$/, "") };
}
function isLoopbackHost(hostname) {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1" || hostname === "[::1]";
}
function serveMatchesPort(stdout, localPort, httpsPort = TAILSCALE_HTTPS_PORT) {
  let data;
  try {
    data = JSON.parse(stdout);
  } catch {
    return false;
  }
  const web = data?.Web && typeof data.Web === "object" ? data.Web : {};
  for (const [key, entry] of Object.entries(web)) {
    if (!key.endsWith(`:${httpsPort}`)) continue;
    const proxy = entry?.Handlers?.["/"]?.Proxy;
    if (typeof proxy !== "string" || !proxy) continue;
    try {
      const url = new URL(proxy);
      if (url.protocol !== "http:") continue;
      if (!isLoopbackHost(url.hostname)) continue;
      if (Number(url.port) === localPort) return true;
    } catch {
    }
  }
  return false;
}
function serveCommand(localPort, httpsPort = TAILSCALE_HTTPS_PORT) {
  return `tailscale serve --bg --https=${httpsPort} http://127.0.0.1:${localPort}`;
}
function runTailscale(command, args, { timeoutMs = 2e3 } = {}) {
  const { promise, resolve } = Promise.withResolvers();
  execFile(
    command,
    args,
    { encoding: "utf8", timeout: timeoutMs, maxBuffer: 512 * 1024, windowsHide: true },
    (error, stdout) => resolve(error ? null : String(stdout))
  );
  return promise;
}
async function readTailscale({ command, port, exec = runTailscale, httpsPort = TAILSCALE_HTTPS_PORT }) {
  if (!command) return { state: "needs-install" };
  const statusRaw = await exec(command, ["status", "--json"]);
  const status = statusRaw ? parseTailscaleStatus(statusRaw) : null;
  if (!status || status.backend !== "Running" || !status.dnsName) {
    return { state: "needs-login", command: "tailscale up" };
  }
  const serveRaw = await exec(command, ["serve", "status", "--json"]);
  if (serveRaw && serveMatchesPort(serveRaw, port, httpsPort)) {
    const portPart = httpsPort === 443 ? "" : `:${httpsPort}`;
    return { state: "ready", url: `https://${status.dnsName}${portPart}/`, host: status.dnsName };
  }
  return { state: "needs-serve", command: serveCommand(port, httpsPort) };
}

// plugin/src/worker.mjs
var STORAGE_KEY = "server";
var START_TIMEOUT_MS = 8e3;
var STOP_TIMEOUT_MS = 3e3;
function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}
function checkHealth(port, { timeoutMs = 800 } = {}) {
  const { promise, resolve } = Promise.withResolvers();
  const req = httpRequest(
    { host: "127.0.0.1", port, path: "/healthz", method: "GET", timeout: timeoutMs, agent: false },
    (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        if (body.length < 4096) body += chunk;
      });
      res.on("end", () => {
        try {
          resolve(res.statusCode === 200 && JSON.parse(body)?.ok === true);
        } catch {
          resolve(false);
        }
      });
    }
  );
  req.on("timeout", () => {
    req.destroy();
    resolve(false);
  });
  req.on("error", () => resolve(false));
  req.end();
  return promise;
}
function checkPortInUse(port, { timeoutMs = 500 } = {}) {
  const { promise, resolve } = Promise.withResolvers();
  const socket = netConnect({ host: "127.0.0.1", port });
  const finish = (value) => {
    socket.destroy();
    resolve(value);
  };
  socket.setTimeout(timeoutMs, () => finish(false));
  socket.once("connect", () => finish(true));
  socket.once("error", () => finish(false));
  return promise;
}
function buildChildEnv(env, { webDist, tailscaleCommand }) {
  const childEnv = {};
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === "string") childEnv[key] = value;
  }
  childEnv.ELECTRON_RUN_AS_NODE = "1";
  childEnv.ORCA_BOT_CHAT_DIST = webDist;
  if (tailscaleCommand) {
    const pathKey = Object.prototype.hasOwnProperty.call(childEnv, "Path") ? "Path" : "PATH";
    const current = childEnv[pathKey] || "";
    const dir = dirname(tailscaleCommand);
    childEnv[pathKey] = current ? `${dir}${process.platform === "win32" ? ";" : ":"}${current}` : dir;
  }
  return childEnv;
}
function createPluginController(orca, options = {}) {
  const pluginRoot = options.pluginRoot;
  const cliPath = options.cliPath ?? join2(pluginRoot, "plugin/cli.mjs");
  const webDist = options.webDist ?? join2(pluginRoot, "plugin/web");
  const spawnProcess = options.spawnProcess ?? nodeSpawn;
  const execPath = options.execPath ?? process.execPath;
  const env = options.env ?? process.env;
  const home = options.home ?? homedir();
  const logFile = options.logFile ?? join2(home, ".local", "state", "orca-bot-chat", "plugin-server.log");
  const isAlive = options.isAlive ?? isProcessAlive;
  const health = options.health ?? checkHealth;
  const portInUse = options.portInUse ?? checkPortInUse;
  const killProcess = options.killProcess ?? ((pid, signal) => process.kill(pid, signal));
  const resolveTailscale = options.resolveTailscaleCommand ?? (() => resolveTailscaleCommand({ env }));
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
    if (stored && typeof stored === "object" && Number.isInteger(stored.pid) && stored.pid > 0 && Number.isInteger(stored.port) && stored.port >= 1 && stored.port <= 65535) {
      tracked = { pid: stored.pid, port: stored.port };
    }
  }
  async function clearTracked() {
    tracked = null;
    await orca.storage.delete(STORAGE_KEY);
  }
  async function configuredPort() {
    const raw = await orca.settings.get("port");
    return Number.isInteger(raw) && raw >= 1024 && raw <= 65535 ? raw : DEFAULT_LOCAL_PORT;
  }
  async function terminate(pid) {
    if (!isAlive(pid)) return;
    try {
      killProcess(pid, "SIGTERM");
    } catch {
    }
    const deadline = now() + stopTimeoutMs;
    while (now() < deadline) {
      if (!isAlive(pid)) return;
      await wait(80);
    }
    try {
      killProcess(pid, "SIGKILL");
    } catch {
    }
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
      exec: execTailscale
    });
    return {
      running,
      port,
      localUrl: `http://127.0.0.1:${port}/`,
      phone,
      error: running ? null : lastError
    };
  }
  async function doStart() {
    lastError = null;
    await loadTracked();
    if (tracked && isAlive(tracked.pid) && await health(tracked.port)) {
      return status();
    }
    if (tracked) {
      await terminate(tracked.pid);
      await clearTracked();
    }
    const port = await configuredPort();
    if (await portInUse(port)) {
      lastError = "port-in-use";
      return status();
    }
    const tailscaleCommand = resolveTailscale();
    const childEnv = buildChildEnv(env, { webDist, tailscaleCommand });
    mkdirSync(dirname(logFile), { recursive: true });
    const logFd = openSync(logFile, "a");
    let child;
    try {
      child = spawnProcess(execPath, [cliPath, "--port", String(port)], {
        cwd: pluginRoot,
        env: childEnv,
        detached: true,
        stdio: ["ignore", logFd, logFd],
        windowsHide: true
      });
    } catch {
      closeSync(logFd);
      lastError = "start-failed";
      return status();
    }
    closeSync(logFd);
    const pid = child?.pid;
    if (!Number.isInteger(pid) || pid <= 0) {
      lastError = "start-failed";
      return status();
    }
    childExited = false;
    child.once?.("exit", () => {
      childExited = true;
    });
    child.once?.("error", () => {
      childExited = true;
    });
    child.unref?.();
    tracked = { pid, port };
    await orca.storage.set(STORAGE_KEY, tracked);
    const deadline = now() + startTimeoutMs;
    while (now() < deadline) {
      if (childExited || !isAlive(pid)) {
        await clearTracked();
        lastError = "start-failed";
        return status();
      }
      if (await health(port)) {
        return status();
      }
      await wait(120);
    }
    await terminate(pid);
    await clearTracked();
    lastError = "start-timeout";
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
      } catch {
      }
    }
    await loadTracked();
    if (tracked) {
      await terminate(tracked.pid);
      await clearTracked();
    }
    lastError = null;
    return status();
  }
  return { status, start, stop };
}
async function activate(orca) {
  const pluginRoot = dirname(dirname(fileURLToPath(import.meta.url)));
  const controller = createPluginController(orca, { pluginRoot });
  const handle = (name, handler) => {
    if (typeof orca.panels?.handle === "function") orca.panels.handle(name, handler);
  };
  handle("status", () => controller.status());
  handle("start", () => controller.start());
  handle("stop", () => controller.stop());
}
export {
  buildChildEnv,
  checkHealth,
  checkPortInUse,
  createPluginController,
  activate as default,
  isProcessAlive
};
