import {spawnSync} from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import {homedir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createAccessGate, resolveAccessConfigPath} from './accessGate.mjs';
import {
  createDemoDeferredStore,
  createDemoPushCoordinator,
  createDemoRpcClient,
  createDemoUsageCollector,
} from './demo.mjs';
import {createInboxHttpServer, ownerLoginFromTailscale} from './index.mjs';
import {OrcaMultiHostClient} from './orcaRpc.mjs';
import {requestPairingOffer} from './pair.mjs';
import {generateVapidKeyPair, loadVapidKeyPair} from './webpush.mjs';

function resolveDefaultPackageRoot() {
  const raw = import.meta.url;
  if (typeof raw === 'string' && raw.startsWith('file://')) {
    try {
      return dirname(dirname(fileURLToPath(raw.split('?')[0])));
    } catch {}
  }
  return process.cwd();
}
const PACKAGE_ROOT = resolveDefaultPackageRoot();
function resolveDefaultDistDir(packageRoot) {
  const raw = import.meta.url;
  if (typeof raw === 'string' && raw.startsWith('file://')) {
    try {
      const moduleDir = dirname(fileURLToPath(raw.split('?')[0]));
      if (moduleDir === join(packageRoot, 'plugin')) {
        const webDir = join(moduleDir, 'web');
        if (existsSync(join(webDir, 'index.html'))) return webDir;
      }
    } catch {}
  }
  return join(packageRoot, 'dist');
}
// Separate default ports so the demo and live app do not share localStorage.
const DEFAULT_LIVE_PORT = 19900;
const DEFAULT_DEMO_PORT = 19700;

const CLI_TEXT = {
  en: {
    portRange: (label) => `${label} must be a port number from 1 to 65535`,
    unknownArg: (arg) => `Unknown argument: ${arg}`,
    error: (message) => `Error: ${message}\nRun --help for usage.\n`,
    help: (version) => `Orca Bot Chat (unofficial) v${version}
Starts this unofficial web UI for chatting with your Orca bots in one command.

Usage:
  node orca-bot-chat [--demo] [--port <port>]
  node orca-bot-chat pair

Get started:
  git clone --depth 1 https://github.com/mibuki-dev/orca-bot-chat
  node orca-bot-chat --demo

Connect to your Orca (Orca must be running):
  node orca-bot-chat pair

Options:
  --demo         Start the demo with 3 sample bots and try every screen without Orca
                 (also enabled by ORCA_BOT_CHAT_DEMO=1)
  --port <port>  Port to listen on (live default: ${DEFAULT_LIVE_PORT}, demo default: ${DEFAULT_DEMO_PORT})
  -h, --help     Show this help
  -v, --version  Show the version

First run:
  - Finds your Orca config automatically (such as ~/.config/orca)
  - Creates a Web Push VAPID key in ~/.config/orca-bot-chat/push-vapid.json if it is missing
  - Prints an example command to expose it with Tailscale Serve:

    tailscale serve --bg --https=9900 http://127.0.0.1:19900

  - Listens on 127.0.0.1 (localhost) only
`,
    tailscaleUnavailable: (detail) =>
      `Could not read Tailscale status (${detail}). Starting on localhost (127.0.0.1) only. To use it through Tailscale, start tailscale and run again.\n`,
    distMissing: (distDir) => `dist/index.html not found: ${distDir}`,
    distNotBuilt: 'The built dist/ is missing. Run npm install && npm run build.',
    buildingDist: 'Building dist/...\n',
    buildFailed: 'Build failed. Check the output of npm run build.',
    loopbackOnly: 'Bind to 127.0.0.1 or ::1 (loopback) only.\n',
    portInUse: (port) => `Port ${port} is in use. Choose another port with --port.`,
    serverStartFailed: (detail) => `Could not start the server: ${detail}`,
    demoBanner: (version, url) =>
      [
        `Orca Bot Chat demo (in memory) v${version}`,
        `  Open: ${url}`,
        '  Try Needs You, Chats, Usage and Settings with 3 sample bots: Atlas, Nova, Scout.',
        '  Does not connect to Orca or write to disk. Press Ctrl+C to stop.',
        '',
      ].join('\n'),
    configFound: (where) => `  Orca config: ${where} (found)`,
    liveUnpairedBanner: ({version, url}) =>
      [
        `Orca Bot Chat (unofficial) v${version}`,
        `  Open: ${url}`,
        '  Not connected to Orca yet. In another terminal, run:',
        '    node orca-bot-chat pair',
        '  Then reload this page.',
        '  Press Ctrl+C to stop.',
        '',
      ].join('\n'),
    pairSuccess: 'Connected to Orca. Start or reload Orca Bot Chat.\n',
    pairError: (reason) =>
      reason === 'orca-missing'
        ? "'orca' command not found. Install Orca, open it, then run this command again.\n"
        : reason === 'orca-not-running'
          ? 'Orca is not running. Open Orca, then run this command again.\n'
          : reason === 'invalid'
            ? 'Could not read the pairing Orca returned. Update Orca, then try again.\n'
            : 'Could not get a pairing from Orca. Open Orca, then run this command again.\n',
    vapidStatus: (file, status) => `  Web Push key: ${file} (${status})`,
    vapidCreated: 'created',
    vapidExisting: 'using existing',
    liveBanner: ({version, url, configLine, vapidLine, port}) =>
      [
        `Orca Bot Chat (unofficial) v${version}`,
        `  Open: ${url}`,
        configLine,
        vapidLine,
        '  To open it from outside with Tailscale Serve:',
        `    tailscale serve --bg --https=9900 http://127.0.0.1:${port}`,
        '  Press Ctrl+C to stop.',
        '',
      ].join('\n'),
  },
};

function nonEmptyEnv(env, key) {
  return typeof env?.[key] === 'string' ? env[key].trim() : '';
}

function parsePortNumber(raw, label, text) {
  if (raw === undefined || raw === '' || !/^\d+$/.test(raw)) {
    throw new Error(text.portRange(label));
  }
  const port = Number.parseInt(raw, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(text.portRange(label));
  }
  return port;
}

export function parseCliArgs(argv, env = process.env) {
  const text = CLI_TEXT.en;
  let demo = nonEmptyEnv(env, 'ORCA_BOT_CHAT_DEMO') === '1';
  let portOverride = null;
  let help = false;
  let version = false;
  let pair = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (arg === '--version' || arg === '-v') {
      version = true;
      continue;
    }
    if (arg === 'pair') {
      pair = true;
      continue;
    }
    if (arg === '--demo') {
      demo = true;
      continue;
    }
    if (arg === '--port' || arg.startsWith('--port=')) {
      const raw = arg === '--port' ? argv[++index] : arg.slice('--port='.length);
      portOverride = parsePortNumber(raw, '--port', text);
      continue;
    }
    throw new Error(text.unknownArg(arg));
  }

  const envPortRaw = nonEmptyEnv(env, 'ORCA_BOT_CHAT_PORT');
  const envPort =
    !help && !version && portOverride === null && envPortRaw
      ? parsePortNumber(envPortRaw, 'ORCA_BOT_CHAT_PORT', text)
      : null;

  return {
    help,
    version,
    demo,
    pair,
    port: portOverride ?? envPort ?? (demo ? DEFAULT_DEMO_PORT : DEFAULT_LIVE_PORT),
  };
}

function readVersion(packageRoot) {
  try {
    return String(JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')).version ?? '0.0.0');
  } catch {
    return '0.0.0';
  }
}

function helpText(version, text) {
  return text.help(version);
}

export function detectOrcaConfig({
  home = homedir(),
  platform = process.platform,
  env = process.env,
} = {}) {
  const configDirs =
    platform === 'darwin'
      ? [join(home, 'Library', 'Application Support', 'orca'), join(home, '.config', 'orca')]
      : [join(home, '.config', 'orca')];
  const configDir = configDirs.find((dir) => existsSync(dir)) ?? null;

  const firstExisting = (paths) => paths.find((path) => existsSync(path)) ?? null;

  const envEnvironments = nonEmptyEnv(env, 'ORCA_BOT_CHAT_ENVIRONMENTS');
  const environmentCandidates = configDirs.map((dir) => join(dir, 'orca-environments.json'));
  const environmentsFoundPath = firstExisting(environmentCandidates);
  const environmentsFile = envEnvironments || environmentsFoundPath || environmentCandidates[0];
  const environmentsFound = envEnvironments
    ? existsSync(envEnvironments)
    : Boolean(environmentsFoundPath);

  const envSqlite = nonEmptyEnv(env, 'ORCA_BOT_CHAT_SQLITE');
  const sqliteFoundPath = firstExisting(configDirs.map((dir) => join(dir, 'bot-items.sqlite')));
  const sqlitePath = envSqlite || sqliteFoundPath || null;

  const envState = nonEmptyEnv(env, 'ORCA_BOT_CHAT_STATE');
  const stateDir = envState || join(home, '.local', 'state', 'orca-bot-chat');

  const envPairing = nonEmptyEnv(env, 'ORCA_BOT_CHAT_PAIRING');
  const pairingFile = envPairing || join(stateDir, 'pairing.json');
  const pairingFound = envPairing ? existsSync(envPairing) : existsSync(pairingFile);

  const accessConfigFile = resolveAccessConfigPath({home, env});
  const vapidKeyFile = join(home, '.config', 'orca-bot-chat', 'push-vapid.json');

  return {
    found: Boolean(configDir || environmentsFound || sqlitePath || pairingFound),
    configDir,
    environmentsFile,
    environmentsFound,
    sqlitePath,
    pairingFile,
    pairingFound,
    stateDir,
    accessConfigFile,
    vapidKeyFile,
  };
}

function readValidVapidFile(file) {
  if (!file || !existsSync(file)) return null;
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof saved?.privateKey === 'string' && saved.privateKey) {
      loadVapidKeyPair(saved.privateKey);
      return saved;
    }
  } catch {
    return null;
  }
  return null;
}

function writePrivateJsonFile(file, value) {
  const configDir = dirname(file);
  mkdirSync(configDir, {recursive: true, mode: 0o700});
  chmodSync(configDir, 0o700);
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(value, null, 2), {mode: 0o600});
  chmodSync(tmp, 0o600);
  renameSync(tmp, file);
}

function runPair({home, platform, env, stdout, stderr, text, orcaSpawn}) {
  try {
    const offer = requestPairingOffer({env, spawn: orcaSpawn});
    const config = detectOrcaConfig({home, platform, env});
    writePrivateJsonFile(config.pairingFile, offer);
    stdout.write(text.pairSuccess);
    return {code: 0, pairingFile: config.pairingFile};
  } catch (error) {
    const reason = typeof error?.reason === 'string' ? error.reason : 'failed';
    stderr.write(text.pairError(reason));
    return {code: 1};
  }
}

export function ensureVapidKey(configDir) {
  const file = join(configDir, 'push-vapid.json');
  if (readValidVapidFile(file)) return {file, created: false};
  const pair = generateVapidKeyPair();
  writePrivateJsonFile(file, {privateKey: pair.pem});
  return {file, created: true};
}

function listenOnce(server, port, host) {
  const {promise, resolve, reject} = Promise.withResolvers();
  const onError = (error) => {
    server.off('listening', onListening);
    reject(error);
  };
  const onListening = () => {
    server.off('error', onError);
    resolve();
  };
  server.once('error', onError);
  server.once('listening', onListening);
  server.listen(port, host);
  return promise;
}

export function startPushScan(server, env = process.env) {
  if (typeof server?.scanPushOnce !== 'function') return null;
  const scan = () => {
    try {
      void Promise.resolve(server.scanPushOnce()).catch(() => {});
    } catch {}
  };
  scan();
  const intervalMs = Number.parseInt(nonEmptyEnv(env, 'ORCA_BOT_CHAT_PUSH_INTERVAL_MS') || '15000', 10);
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return null;
  const timer = setInterval(scan, intervalMs);
  timer.unref?.();
  return timer;
}

function resolveOwnerLogin(env, stderr, text) {
  try {
    return ownerLoginFromTailscale(env);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    stderr.write(text.tailscaleUnavailable(detail));
    return null;
  }
}

function ensureDist({packageRoot, distDir, explicitDist, stdout, text}) {
  const indexFile = join(distDir, 'index.html');
  if (existsSync(indexFile)) return {ok: true};
  if (explicitDist) {
    return {ok: false, error: text.distMissing(distDir)};
  }
  if (!existsSync(join(packageRoot, 'src')) || !existsSync(join(packageRoot, 'node_modules'))) {
    return {ok: false, error: text.distNotBuilt};
  }
  stdout.write(text.buildingDist);
  const built = spawnSync('npm', ['run', 'build'], {cwd: packageRoot, stdio: 'inherit'});
  if (built.status !== 0 || !existsSync(indexFile)) {
    return {ok: false, error: text.buildFailed};
  }
  return {ok: true};
}

export async function startCli(argv, options = {}) {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const home = options.home ?? homedir();
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  const packageRoot = options.packageRoot ?? PACKAGE_ROOT;
  const version = readVersion(packageRoot);
  const text = CLI_TEXT.en;

  let args;
  try {
    args = parseCliArgs(argv, env);
  } catch (error) {
    stderr.write(text.error(error instanceof Error ? error.message : String(error)));
    return {code: 2};
  }
  if (args.help) {
    stdout.write(helpText(version, text));
    return {code: 0};
  }
  if (args.version) {
    stdout.write(`${version}\n`);
    return {code: 0};
  }
  if (args.pair) {
    return runPair({home, platform, env, stdout, stderr, text, orcaSpawn: options.orcaSpawn});
  }

  const host = (nonEmptyEnv(env, 'ORCA_BOT_CHAT_HOST') || '127.0.0.1').trim();
  if (host !== '127.0.0.1' && host !== '::1') {
    stderr.write(text.loopbackOnly);
    return {code: 1};
  }

  const explicitDist = options.distDir || nonEmptyEnv(env, 'ORCA_BOT_CHAT_DIST') || '';
  const distDir = explicitDist || resolveDefaultDistDir(packageRoot);
  const dist = ensureDist({packageRoot, distDir, explicitDist, stdout, text});
  if (!dist.ok) {
    stderr.write(`${dist.error}\n`);
    return {code: 1};
  }

  const bindHost = host === '::1' ? '[::1]' : host;
  const url = `http://${bindHost}:${args.port}/`;
  const publicOrigin = (
    nonEmptyEnv(env, 'ORCA_BOT_CHAT_PUBLIC_ORIGIN') || `http://${bindHost}:${args.port}`
  ).replace(/\/+$/, '');

  if (args.demo) {
    const server = createInboxHttpServer({
      distDir,
      stateDir: join(home, '.local', 'state', 'orca-bot-chat'),
      publicOrigin,
      checkAccess: createAccessGate({
        ownerLogin: null,
        accessConfigFile: join(home, '.config', 'orca-bot-chat', 'access.json'),
      }),
      rpcClient: createDemoRpcClient(),
      usageCollector: createDemoUsageCollector(),
      pushCoordinator: createDemoPushCoordinator(),
      deferredStore: createDemoDeferredStore(),
      demo: true,
    });
    try {
      await listenOnce(server, args.port, host);
    } catch (error) {
      const message =
        error?.code === 'EADDRINUSE'
          ? text.portInUse(args.port)
          : text.serverStartFailed(error instanceof Error ? error.message : String(error));
      stderr.write(`${message}\n`);
      return {code: 1};
    }
    stdout.write(text.demoBanner(version, url));
    return {code: 0, server, url};
  }

  const config = detectOrcaConfig({home, platform, env});
  const vapid = ensureVapidKey(join(home, '.config', 'orca-bot-chat'));
  const checkAccess = createAccessGate({
    ownerLogin: resolveOwnerLogin(env, stderr, text),
    accessConfigFile: config.accessConfigFile,
  });
  const rpcClient = new OrcaMultiHostClient({
    pairingFilePath: config.pairingFile,
    environmentsFilePath: config.environmentsFile,
  });
  const needsPairing = rpcClient.needsPairing();
  const server = createInboxHttpServer({
    distDir,
    stateDir: config.stateDir,
    publicOrigin,
    checkAccess,
    rpcClient,
    sqlitePath: config.sqlitePath || undefined,
    expectedUserVersion: 8,
    vapidKeyFile: vapid.file,
  });
  try {
    await listenOnce(server, args.port, host);
  } catch (error) {
    const message =
      error?.code === 'EADDRINUSE'
        ? text.portInUse(args.port)
        : text.serverStartFailed(error instanceof Error ? error.message : String(error));
    stderr.write(`${message}\n`);
    return {code: 1};
  }

  startPushScan(server, env);

  const vapidStatus = vapid.created ? text.vapidCreated : text.vapidExisting;
  if (needsPairing) {
    stdout.write(text.liveUnpairedBanner({version, url}));
    return {code: 0, server, url, config, vapid};
  }
  stdout.write(
    text.liveBanner({
      version,
      url,
      configLine: text.configFound(config.configDir || config.environmentsFile),
      vapidLine: text.vapidStatus(vapid.file, vapidStatus),
      port: args.port,
    }),
  );
  return {code: 0, server, url, config, vapid};
}
