// Builds the pairing.json this app reads from the link returned by `orca pair`.
import {spawnSync} from 'node:child_process';

export class PairingError extends Error {
  constructor(reason) {
    super(reason);
    this.name = 'PairingError';
    this.reason = reason;
  }
}

export function parsePairingUrl(pairingUrl) {
  if (typeof pairingUrl !== 'string' || !pairingUrl.trim()) {
    throw new PairingError('invalid');
  }
  let parsed;
  try {
    parsed = new URL(pairingUrl.trim());
  } catch {
    throw new PairingError('invalid');
  }
  if (parsed.protocol !== 'orca:' || parsed.hostname !== 'pair') {
    throw new PairingError('invalid');
  }
  const code = parsed.searchParams.get('code');
  if (!code) throw new PairingError('invalid');
  let offer;
  try {
    offer = JSON.parse(Buffer.from(code, 'base64url').toString('utf8'));
  } catch {
    throw new PairingError('invalid');
  }
  const endpoint = typeof offer?.endpoint === 'string' ? offer.endpoint.trim() : '';
  const publicKeyB64 = typeof offer?.publicKeyB64 === 'string' ? offer.publicKeyB64.trim() : '';
  const deviceToken = typeof offer?.deviceToken === 'string' ? offer.deviceToken.trim() : '';
  if (!/^wss?:\/\//i.test(endpoint) || !publicKeyB64 || !deviceToken) {
    throw new PairingError('invalid');
  }
  try {
    if (Buffer.from(publicKeyB64, 'base64').byteLength < 32) {
      throw new Error('short key');
    }
  } catch {
    throw new PairingError('invalid');
  }
  return {endpoint, publicKeyB64, deviceToken};
}

export function requestPairingOffer({env = process.env, spawn = spawnSync} = {}) {
  const result = spawn('orca', ['pair', '--rotate', '--json'], {
    encoding: 'utf8',
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 20_000,
    windowsHide: true,
  });
  if (result?.error?.code === 'ENOENT') {
    throw new PairingError('orca-missing');
  }
  let parsed = null;
  try {
    parsed = JSON.parse(String(result?.stdout || ''));
  } catch {}
  if (parsed?.error) {
    if (parsed.error.code === 'runtime_unavailable') {
      throw new PairingError('orca-not-running');
    }
    throw new PairingError('failed');
  }
  if (result?.status !== 0 || parsed?.ok !== true) {
    throw new PairingError('failed');
  }
  return parsePairingUrl(parsed.result?.pairingUrl);
}
