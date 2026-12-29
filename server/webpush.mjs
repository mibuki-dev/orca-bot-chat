import {
  createCipheriv,
  createECDH,
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  sign as cryptoSign,
} from 'node:crypto';
import http from 'node:http';
import https from 'node:https';

export const PUSH_ENDPOINT_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.clients.google.com',
  'web.push.apple.com',
  'updates.push.services.mozilla.com',
]);

const MAX_ENDPOINT_LENGTH = 2048;
const RECORD_SIZE = 4096;
const B64URL_RE = /^[A-Za-z0-9_-]+={0,2}$/;
const TOPIC_RE = /^[A-Za-z0-9_-]{1,32}$/;

export function pushTopicForUid(uid) {
  return createHash('sha256').update(String(uid), 'utf8').digest('base64url').slice(0, 32);
}

export function b64urlEncode(buf) {
  return Buffer.from(buf).toString('base64url');
}

export function b64urlDecode(text) {
  if (typeof text !== 'string' || !text || !B64URL_RE.test(text) || text.length % 4 === 1) {
    throw new Error('Invalid base64url value');
  }
  return Buffer.from(text, 'base64url');
}

function publicKeyUncompressedB64(keyObject) {
  const pub = keyObject.type === 'public' ? keyObject : createPublicKey(keyObject);
  const jwk = pub.export({ format: 'jwk' });
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y) {
    throw new Error('Not a P-256 key');
  }
  const x = Buffer.from(jwk.x, 'base64url');
  const y = Buffer.from(jwk.y, 'base64url');
  if (x.length !== 32 || y.length !== 32) {
    throw new Error('Invalid P-256 public key length');
  }
  return b64urlEncode(Buffer.concat([Buffer.from([0x04]), x, y]));
}

export function generateVapidKeyPair() {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString('utf8');
  const publicKeyB64 = publicKeyUncompressedB64(privateKey);
  return { privateKey, pem, publicKeyB64 };
}

export function loadVapidKeyPair(pem) {
  if (typeof pem !== 'string' || !pem.includes('PRIVATE KEY')) {
    throw new Error('Invalid VAPID private key format');
  }
  const privateKey = createPrivateKey({ key: pem, format: 'pem' });
  if (
    privateKey.asymmetricKeyType !== 'ec' ||
    privateKey.asymmetricKeyDetails?.namedCurve !== 'prime256v1'
  ) {
    throw new Error('VAPID private key is not a P-256 key');
  }
  return {
    privateKey,
    pem,
    publicKeyB64: publicKeyUncompressedB64(privateKey),
  };
}

export function buildVapidJwt(endpoint, privateKey, subject, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof endpoint !== 'string' || typeof subject !== 'string' || !subject) {
    throw new Error('Invalid VAPID parameters');
  }
  const parsed = new URL(endpoint);
  const aud = `${parsed.protocol}//${parsed.host}`;
  const headerB64 = b64urlEncode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claimsB64 = b64urlEncode(
    JSON.stringify({
      aud,
      exp: nowSeconds + 12 * 3600,
      sub: subject,
    }),
  );
  const signingInput = `${headerB64}.${claimsB64}`;
  const rawSig = cryptoSign('sha256', Buffer.from(signingInput, 'ascii'), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${signingInput}.${b64urlEncode(rawSig)}`;
}

export function validateEndpoint(
  endpoint,
  { allowedHosts = PUSH_ENDPOINT_HOSTS, allowHttp = false } = {},
) {
  if (typeof endpoint !== 'string' || !endpoint || endpoint.length > MAX_ENDPOINT_LENGTH) {
    throw new Error('Invalid notification endpoint');
  }
  for (let i = 0; i < endpoint.length; i += 1) {
    const code = endpoint.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f || endpoint[i] === '\\') {
      throw new Error('Invalid notification endpoint');
    }
  }
  let parsed;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error('Invalid notification endpoint');
  }
  const isHttps = parsed.protocol === 'https:';
  const isHttp = parsed.protocol === 'http:' && allowHttp;
  if (!isHttps && !isHttp) {
    throw new Error('Invalid notification endpoint protocol');
  }
  if (!parsed.hostname || parsed.username || parsed.password || parsed.hash) {
    throw new Error('Invalid notification endpoint');
  }
  if (parsed.port && !allowHttp) {
    throw new Error('A port cannot be specified for the notification endpoint');
  }
  if (!allowedHosts.has(parsed.hostname)) {
    throw new Error('Notification host is not allowed');
  }
  return endpoint;
}

function assertValidP256UncompressedPoint(raw) {
  if (!Buffer.isBuffer(raw) || raw.length !== 65 || raw[0] !== 0x04) {
    throw new Error('Invalid p256dh public key length');
  }
  const x = raw.subarray(1, 33).toString('base64url');
  const y = raw.subarray(33, 65).toString('base64url');
  try {
    createPublicKey({
      key: { kty: 'EC', crv: 'P-256', x, y },
      format: 'jwk',
    });
  } catch {
    throw new Error('The p256dh public key is not a point on the curve');
  }
}

export function validateSubscription(
  data,
  { allowedHosts = PUSH_ENDPOINT_HOSTS, allowHttp = false } = {},
) {
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid subscription data');
  }
  const endpoint = validateEndpoint(data.endpoint, { allowedHosts, allowHttp });
  const keys = data.keys;
  if (!keys || typeof keys !== 'object') {
    throw new Error('Subscription keys are missing');
  }
  const p256dhRaw = b64urlDecode(keys.p256dh);
  assertValidP256UncompressedPoint(p256dhRaw);
  const authRaw = b64urlDecode(keys.auth);
  if (authRaw.length !== 16) {
    throw new Error('Invalid auth key length');
  }
  return {
    endpoint,
    p256dh: b64urlEncode(p256dhRaw),
    auth: b64urlEncode(authRaw),
  };
}

export function encryptPayload(payloadBuf, uaPublicRaw, authRaw, { salt = randomBytes(16) } = {}) {
  const payload = Buffer.from(payloadBuf);
  const uaPublic = Buffer.from(uaPublicRaw);
  const auth = Buffer.from(authRaw);
  assertValidP256UncompressedPoint(uaPublic);
  if (auth.length !== 16 || salt.length !== 16) {
    throw new Error('Invalid encryption parameter length');
  }

  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);

  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\x00', 'ascii'), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync('sha256', shared, auth, keyInfo, 32));
  const cek = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\x00', 'ascii'), 16),
  );
  const nonce = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\x00', 'ascii'), 12),
  );

  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([
    cipher.update(Buffer.concat([payload, Buffer.from([0x02])])),
    cipher.final(),
    cipher.getAuthTag(),
  ]);

  const header = Buffer.alloc(16 + 4 + 1 + asPublic.length);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(asPublic.length, 20);
  asPublic.copy(header, 21);

  return Buffer.concat([header, encrypted]);
}

export function sendWebPush(
  subscription,
  payloadBuf,
  {
    privateKey,
    publicKeyB64,
    subject = 'mailto:noreply@example.com',
    allowHttp = false,
    timeoutMs = 10_000,
    topic,
    ttl = '86400',
  },
) {
  return new Promise((resolveResult) => {
    try {
      const endpoint = subscription?.endpoint;
      if (typeof endpoint !== 'string' || !endpoint) {
        resolveResult('error');
        return;
      }
      const parsed = new URL(endpoint);
      if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && allowHttp)) {
        resolveResult('error');
        return;
      }
      const body = encryptPayload(
        Buffer.from(payloadBuf),
        b64urlDecode(subscription.p256dh),
        b64urlDecode(subscription.auth),
      );
      const token = buildVapidJwt(endpoint, privateKey, subject);
      const transport = parsed.protocol === 'https:' ? https : http;

      const headers = {
        Authorization: `vapid t=${token}, k=${publicKeyB64}`,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(body.length),
        TTL: String(ttl),
        Urgency: 'high',
      };
      if (typeof topic === 'string' && TOPIC_RE.test(topic)) {
        headers.Topic = topic;
      }
      const req = transport.request(
        parsed,
        {
          method: 'POST',
          timeout: timeoutMs,
          headers,
        },
        (res) => {
          res.resume();
          const code = res.statusCode || 0;
          if (code >= 200 && code < 300) {
            resolveResult('ok');
          } else if (code === 404 || code === 410) {
            resolveResult('gone');
          } else {
            resolveResult('error');
          }
        },
      );
      req.on('timeout', () => {
        req.destroy();
        resolveResult('error');
      });
      req.on('error', () => {
        resolveResult('error');
      });
      req.end(body);
    } catch {
      resolveResult('error');
    }
  });
}
