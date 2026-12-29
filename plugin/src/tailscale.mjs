import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';
import {delimiter, join} from 'node:path';

export const DEFAULT_LOCAL_PORT = 19900;
export const TAILSCALE_HTTPS_PORT = 9900;
export const TAILSCALE_DOWNLOAD_URL = 'https://tailscale.com/download';

export function tailscaleCandidates(platform = process.platform) {
  if (platform === 'darwin') {
    return [
      '/Applications/Tailscale.app/Contents/MacOS/Tailscale',
      '/opt/homebrew/bin/tailscale',
      '/usr/local/bin/tailscale',
    ];
  }
  if (platform === 'win32') {
    return ['C:\\Program Files\\Tailscale\\tailscale.exe', 'C:\\Program Files (x86)\\Tailscale\\tailscale.exe'];
  }
  return ['/usr/bin/tailscale', '/usr/local/bin/tailscale'];
}

export function resolveTailscaleCommand({platform = process.platform, env = process.env, exists = existsSync} = {}) {
  const names = platform === 'win32' ? ['tailscale.exe', 'tailscale'] : ['tailscale'];
  const pathValue = env.PATH || env.Path || '';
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

export function parseTailscaleStatus(stdout) {
  let data;
  try {
    data = JSON.parse(stdout);
  } catch {
    return null;
  }
  const backend = typeof data?.BackendState === 'string' ? data.BackendState : '';
  const rawName = typeof data?.Self?.DNSName === 'string' ? data.Self.DNSName.trim() : '';
  return {backend, dnsName: rawName.replace(/\.$/, '')};
}

function isLoopbackHost(hostname) {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1' || hostname === '[::1]';
}

export function serveMatchesPort(stdout, localPort, httpsPort = TAILSCALE_HTTPS_PORT) {
  let data;
  try {
    data = JSON.parse(stdout);
  } catch {
    return false;
  }
  const web = data?.Web && typeof data.Web === 'object' ? data.Web : {};
  for (const [key, entry] of Object.entries(web)) {
    if (!key.endsWith(`:${httpsPort}`)) continue;
    const proxy = entry?.Handlers?.['/']?.Proxy;
    if (typeof proxy !== 'string' || !proxy) continue;
    try {
      const url = new URL(proxy);
      if (url.protocol !== 'http:') continue;
      if (!isLoopbackHost(url.hostname)) continue;
      if (Number(url.port) === localPort) return true;
    } catch {}
  }
  return false;
}

export function serveCommand(localPort, httpsPort = TAILSCALE_HTTPS_PORT) {
  return `tailscale serve --bg --https=${httpsPort} http://127.0.0.1:${localPort}`;
}

export function runTailscale(command, args, {timeoutMs = 2000} = {}) {
  const {promise, resolve} = Promise.withResolvers();
  execFile(
    command,
    args,
    {encoding: 'utf8', timeout: timeoutMs, maxBuffer: 512 * 1024, windowsHide: true},
    (error, stdout) => resolve(error ? null : String(stdout)),
  );
  return promise;
}

export async function readTailscale({command, port, exec = runTailscale, httpsPort = TAILSCALE_HTTPS_PORT}) {
  if (!command) return {state: 'needs-install'};
  const statusRaw = await exec(command, ['status', '--json']);
  const status = statusRaw ? parseTailscaleStatus(statusRaw) : null;
  if (!status || status.backend !== 'Running' || !status.dnsName) {
    return {state: 'needs-login', command: 'tailscale up'};
  }
  const serveRaw = await exec(command, ['serve', 'status', '--json']);
  if (serveRaw && serveMatchesPort(serveRaw, port, httpsPort)) {
    const portPart = httpsPort === 443 ? '' : `:${httpsPort}`;
    return {state: 'ready', url: `https://${status.dnsName}${portPart}/`, host: status.dnsName};
  }
  return {state: 'needs-serve', command: serveCommand(port, httpsPort)};
}
