import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

const OMP_PROVIDER_NAMES = new Map([
  ['stencil', 'Oh My Pi Pass'],
  ['anthropic', 'Claude'],
  ['openai-codex', 'Codex'],
  ['opencode-go', 'OpenCode Go'],
  ['commandcode', 'Command Code'],
  ['cursor', 'Cursor'],
  ['github-copilot', 'GitHub Copilot'],
  ['xai-oauth', 'Grok'],
  ['xai', 'Grok'],
  ['ollama-cloud', 'Ollama Cloud'],
]);

export function ompProviderName(providerId) {
  if (typeof providerId !== 'string' || !providerId.trim()) return null;
  return OMP_PROVIDER_NAMES.get(providerId) || providerId;
}

// omp reads .omp under HOME. Match HOME and any PI_CODING_AGENT_DIR override to the homeDir being inspected.
export function runOmpCommand(args, { homeDir = homedir(), signal } = {}) {
  const env = { ...process.env, HOME: homeDir };
  if (homeDir !== homedir()) env.PI_CODING_AGENT_DIR = join(homeDir, '.omp', 'agent');
  const { promise, resolve, reject } = Promise.withResolvers();
  execFile(
    'omp',
    args,
    { env, signal, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
    (error, stdout) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(stdout);
    },
  );
  return promise;
}
