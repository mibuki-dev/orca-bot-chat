import {createDecipheriv, createECDH, createHash, createPublicKey, hkdfSync, randomBytes, verify as cryptoVerify} from 'node:crypto';
import {mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync} from 'node:fs';
import {createServer as createHttpServer, request as httpRequest} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {brotliDecompressSync, gunzipSync} from 'node:zlib';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {createAccessGate, deviceAllowed, parseAccessConfig, renderDeniedPage, resolveAccessConfigPath} from './accessGate.mjs';
import {buildSandboxedVisualDocument, createInboxHttpServer, normalizeChatThreadItems} from './index.mjs';
import {localizeServerError, resolveLocale} from './messages.mjs';
import {createUsageCollector} from './providerUsage.mjs';
import {USAGE_PUSH_MAX_BYTES, USAGE_PUSH_RATE_LIMIT, createUsagePushStore} from './usagePush.mjs';
import {extractItemLinks, formatOwnerAnswerComment, OrcaMultiHostClient, OrcaPairedRpcClient, splitOptionLabel} from './orcaRpc.mjs';
import {
  b64urlDecode,
  buildVapidJwt,
  encryptPayload,
  generateVapidKeyPair,
  loadVapidKeyPair,
  pushTopicForUid,
  sendWebPush,
  validateSubscription,
} from './webpush.mjs';

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, {recursive: true, force: true});
  }
});

describe('Owner device gate, answer formatting, and Web Push notifications', () => {
  it('admits only owner-phone, iPad, and work-laptop and rejects blocked-phone, unregistered PCs, and other users', async () => {
    const sourcesJson = JSON.stringify({computers: ['work-laptop'], blocked: ['blocked-phone']});
    expect(deviceAllowed(parseAccessConfig(sourcesJson), {name: 'owner-phone', os: 'android'})).toBe(true);
    expect(deviceAllowed(parseAccessConfig(sourcesJson), {name: 'owner-tablet', os: 'iOS'})).toBe(true);
    expect(deviceAllowed(parseAccessConfig(sourcesJson), {name: 'work-laptop', os: 'macOS'})).toBe(true);
    expect(deviceAllowed(parseAccessConfig(sourcesJson), {name: 'blocked-phone', os: 'android'})).toBe(false);
    expect(deviceAllowed(parseAccessConfig(sourcesJson), {name: 'owner-pc', os: 'linux'})).toBe(false);

    const devicesByIp = {
      '100.64.0.21': {name: 'owner-phone', os: 'android'},
      '100.64.0.22': {name: 'blocked-phone', os: 'android'},
    };
    const gate = createAccessGate({
      ownerLogin: 'owner@example.com',
      accessConfigFile: '/virtual/access.json',
      loadConfigText: () => sourcesJson,
      lookupDevice: async (ip: string) => devicesByIp[ip as keyof typeof devicesByIp] ?? null,
    });

    const okRes = await gate([
      'Tailscale-User-Login',
      'owner@example.com',
      'X-Forwarded-For',
      '100.64.0.21',
    ]);
    expect(okRes.admitted).toBe(true);

    const blockedRes = await gate([
      'Tailscale-User-Login',
      'owner@example.com',
      'X-Forwarded-For',
      '100.64.0.22',
    ]);
    expect(blockedRes.admitted).toBe(false);
    expect(blockedRes.deviceName).toBe('blocked-phone');

    const noHeaderRes = await gate(['X-Forwarded-For', '100.64.0.21']);
    expect(noHeaderRes.admitted).toBe(false);
  });

  it('allows only 127.0.0.1 and ::1 without config and checks Tailscale requests against the config file', async () => {
    const devicesByIp: Record<string, {name: string; os: string}> = {
      '100.64.0.11': {name: 'owner-phone', os: 'android'},
      '100.64.0.12': {name: 'blocked-phone', os: 'android'},
    };
    const gate = createAccessGate({
      ownerLogin: 'owner@example.com',
      accessConfigFile: '/virtual/access.json',
      loadConfigText: () =>
        JSON.stringify({computers: ['work-laptop'], blocked: ['blocked-phone']}),
      lookupDevice: async (ip: string) => devicesByIp[ip] ?? null,
    });

    expect((await gate([], {remoteAddress: '127.0.0.1'})).admitted).toBe(true);
    expect((await gate([], {remoteAddress: '::1'})).admitted).toBe(true);
    expect((await gate([], {remoteAddress: '100.64.0.11'})).admitted).toBe(false);
    const phoneRes = await gate(
      ['Tailscale-User-Login', 'owner@example.com', 'X-Forwarded-For', '100.64.0.11'],
      {remoteAddress: '127.0.0.1'},
    );
    expect(phoneRes.admitted).toBe(true);
    const blockedRes = await gate(
      ['Tailscale-User-Login', 'owner@example.com', 'X-Forwarded-For', '100.64.0.12'],
      {remoteAddress: '127.0.0.1'},
    );
    expect(blockedRes.admitted).toBe(false);
    expect(renderDeniedPage('blocked-phone')).toContain('Access denied');
    expect(renderDeniedPage('blocked-phone', 'en')).toContain('Device: blocked-phone');
    expect(renderDeniedPage('blocked-phone', 'ja')).toContain('管理者');
  });

  it('denied page defaults to English regardless of Accept-Language and switches to Japanese with ?lang=ja', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-denied-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-denied-dist-'));
    tempDirs.push(stateDir, distDir);
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: false, deviceName: 'blocked-phone'}),
      rpcClient: {fetchAllInbox: async () => ({bots: {}, items: []})},
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;
    try {
      const en = await fetch(`${base}/`, {headers: {'accept-language': 'ja-JP,ja;q=0.9,en;q=0.8'}});
      expect(en.status).toBe(403);
      const enHtml = await en.text();
      expect(enHtml).toContain('<html lang="en">');
      expect(enHtml).toContain('Access denied');
      expect(enHtml).toContain('Device: blocked-phone');
      expect(enHtml).not.toContain('開けません');

      const ja = await fetch(`${base}/?lang=ja`);
      expect(ja.status).toBe(403);
      const jaHtml = await ja.text();
      expect(jaHtml).toContain('<html lang="ja">');
      expect(jaHtml).toContain('開けません');

      const fallback = await fetch(`${base}/`);
      expect(fallback.status).toBe(403);
      expect(await fallback.text()).toContain('Access denied');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('resolves the access config from ORCA_BOT_CHAT_ACCESS_CONFIG or ~/.config/orca-bot-chat/access.json', () => {
    expect(resolveAccessConfigPath({home: '/home/user', env: {}})).toBe(
      '/home/user/.config/orca-bot-chat/access.json',
    );
    expect(
      resolveAccessConfigPath({
        home: '/home/user',
        env: {ORCA_BOT_CHAT_ACCESS_CONFIG: ' /custom/access.json '},
      }),
    ).toBe('/custom/access.json');
  });

  it('formats single and multiple answers in Orca Question to Answer format and keeps ｜ option labels', () => {
    const opt = splitOptionLabel('ログインできた｜Google Play のトップが出た');
    expect(opt.label).toBe('ログインできた');
    expect(opt.detail).toBe('Google Play のトップが出た');
    expect(opt.rawLabel).toBe('ログインできた｜Google Play のトップが出た');

    const single = formatOwnerAnswerComment(
      [{question: 'ログインできましたか?'}],
      [opt.rawLabel],
      '',
    );
    expect(single).toBe('ログインできた｜Google Play のトップが出た');

    const multi = formatOwnerAnswerComment(
      [
        {question: 'どの飲み物を用意しますか?'},
        {question: '開始時刻は何時にしますか?'},
      ],
      ['紅茶', '10時'],
      '進めてください',
    );
    expect(multi).toBe(
      'どの飲み物を用意しますか? → 紅茶\n開始時刻は何時にしますか? → 10時\n進めてください',
    );
  });

  it('decrypts and verifies RFC 8291 aes128gcm, VAPID ES256 signatures, and subscription host checks per spec', () => {
    const vapid = generateVapidKeyPair();
    const loaded = loadVapidKeyPair(vapid.pem);
    expect(loaded.publicKeyB64).toBe(vapid.publicKeyB64);

    const jwt = buildVapidJwt(
      'https://fcm.googleapis.com/fcm/send/abc',
      loaded.privateKey,
      'mailto:noreply@example.com',
      1_700_000_000,
    );
    const [h, c, s] = jwt.split('.');
    const pubRaw = b64urlDecode(loaded.publicKeyB64);
    const pubKey = createPublicKey({
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: pubRaw.subarray(1, 33).toString('base64url'),
        y: pubRaw.subarray(33, 65).toString('base64url'),
      },
      format: 'jwk',
    });
    expect(
      cryptoVerify('sha256', Buffer.from(`${h}.${c}`, 'ascii'), {
        key: pubKey,
        dsaEncoding: 'ieee-p1363',
      }, b64urlDecode(s)),
    ).toBe(true);

    const ua = createECDH('prime256v1');
    ua.generateKeys();
    const uaPub = ua.getPublicKey();
    const auth = randomBytes(16);
    const plain = Buffer.from(JSON.stringify({title: 'Atlas から返事待ち', body: '確認お願いします'}), 'utf8');
    const encrypted = encryptPayload(plain, uaPub, auth);

    const salt = encrypted.subarray(0, 16);
    const idlen = encrypted.readUInt8(20);
    const asPub = encrypted.subarray(21, 21 + idlen);
    const cipherAndTag = encrypted.subarray(21 + idlen);
    const ciphertext = cipherAndTag.subarray(0, cipherAndTag.length - 16);
    const tag = cipherAndTag.subarray(cipherAndTag.length - 16);

    const shared = ua.computeSecret(asPub);
    const ikm = Buffer.from(
      hkdfSync('sha256', shared, auth, Buffer.concat([Buffer.from('WebPush: info\x00'), uaPub, asPub]), 32),
    );
    const cek = Buffer.from(
      hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\x00'), 16),
    );
    const nonce = Buffer.from(
      hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\x00'), 12),
    );
    const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
    decipher.setAuthTag(tag);
    const decryptedWithPad = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    expect(decryptedWithPad[decryptedWithPad.length - 1]).toBe(0x02);
    expect(decryptedWithPad.subarray(0, decryptedWithPad.length - 1).toString('utf8')).toBe(
      plain.toString('utf8'),
    );

    expect(() =>
      validateSubscription({
        endpoint: 'https://evil.example/push',
        keys: {p256dh: uaPub.toString('base64url'), auth: auth.toString('base64url')},
      }),
    ).toThrow();
  });

  it('serves the Web Push public key, saves subscriptions, and sends one encrypted push when a new Needs You item appears', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-push-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-dist-'));
    tempDirs.push(stateDir, distDir);

    let currentItems = [
      {
        uid: 'existing-1',
        number: 506,
        botId: 'Atlas',
        questionId: 'e100',
        question: '既存の質問ですか？',
        status: 'needs_you',
      },
    ];

    const sentPayloads: Array<{endpoint: string; title: string; body: string; url: string}> = [];

    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:8990',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: {
        fetchAllInbox: async () => ({
          bots: {Atlas: {name: 'Atlas'}},
          items: currentItems,
          imagePathsByUid: new Map(),
        }),
      },
      pushSender: async (sub: {endpoint: string}, payloadBytes: Buffer) => {
        const parsed = JSON.parse(payloadBytes.toString('utf8'));
        sentPayloads.push({
          endpoint: sub.endpoint,
          title: parsed.title,
          body: parsed.body,
          url: parsed.url,
        });
        return 'ok';
      },
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const cfgRes = await fetch(`${base}/api/push/config`);
      expect(cfgRes.status).toBe(200);
      const cfg = (await cfgRes.json()) as {ok: boolean; publicKey: string};
      expect(cfg.ok).toBe(true);
      expect(cfg.publicKey.length).toBeGreaterThan(80);

      const ecdh = createECDH('prime256v1');
      ecdh.generateKeys();
      const p256dh = ecdh.getPublicKey().toString('base64url');
      const auth = randomBytes(16).toString('base64url');
      const endpoint = 'https://fcm.googleapis.com/fcm/send/device-phone';

      const subRes = await fetch(`${base}/api/push/subscribe`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:8990',
        },
        body: JSON.stringify({endpoint, keys: {p256dh, auth}}),
      });
      expect(subRes.status).toBe(200);

      await (server as unknown as {scanPushOnce: () => Promise<void>}).scanPushOnce();
      expect(sentPayloads).toHaveLength(0);

      currentItems = [
        ...currentItems,
        {
          uid: 'new-580',
          number: 580,
          botId: 'Nova',
          questionId: 'e580',
          question: '新しいストア文言で出してよいですか？',
          status: 'needs_you',
        },
      ];
      await (server as unknown as {scanPushOnce: () => Promise<void>}).scanPushOnce();
      expect(sentPayloads).toHaveLength(1);
      expect(sentPayloads[0]).toMatchObject({
        endpoint,
        title: 'Nova is waiting for your reply',
        body: '新しいストア文言で出してよいですか？',
        url: '/?uid=new-580',
      });

      await (server as unknown as {scanPushOnce: () => Promise<void>}).scanPushOnce();
      expect(sentPayloads).toHaveLength(1);

      const testRes = await fetch(`${base}/api/push/test`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:8990',
        },
        body: JSON.stringify({endpoint}),
      });
      expect(testRes.status).toBe(200);
      expect(sentPayloads).toHaveLength(2);
      expect(sentPayloads[1]).toMatchObject({
        endpoint,
        title: 'Orca Bot Chat — Test notification',
        body: 'Notifications work. You will be notified here when a bot has a new question.',
        url: '/',
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('derives a monogram and deterministic color from the bot name without depending on a fixed bot list', async () => {
    const client = new OrcaPairedRpcClient('/unused');
    (client as unknown as {withSession: (fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>) => Promise<unknown>}).withSession =
      async (fn) =>
        fn(async (method) => {
          if (method === 'bots.list') {
            return {
              ok: true,
              result: {
                bots: [
                  {id: 'bot-atlas', name: 'Atlas'},
                  {id: 'bot-nova', name: 'Nova'},
                  {id: 'bot-scout', name: 'Scout'},
                ],
              },
            };
          }
          if (method === 'bots.items.owner.list') return {ok: true, result: {items: []}};
          throw new Error(`unexpected ${method}`);
        });

    const fetched = await client.fetchAllInbox();
    expect(fetched.bots.Atlas).toMatchObject({
      name: 'Atlas',
      monogram: 'At',
      role: 'Bot',
      toneClass: 'bot-tone-teal',
    });
    expect(fetched.bots.Nova).toMatchObject({monogram: 'No', toneClass: 'bot-tone-stone'});
    expect(fetched.bots.Scout).toMatchObject({monogram: 'Sc', toneClass: 'bot-tone-ink'});
  });

  it('reports one bot owner.list failure in failedBots and builds deterministic answer requestIds', async () => {
    const client = new OrcaPairedRpcClient('/unused');
    (client as unknown as {withSession: (fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>) => Promise<unknown>}).withSession =
      async (fn) =>
        fn(async (method, params) => {
          if (method === 'bots.list') {
            return {
              ok: true,
              result: {
                bots: [
                  {id: 'bot-atlas', name: 'Atlas'},
                  {id: 'bot-Nova', name: 'Nova'},
                ],
              },
            };
          }
          if (method === 'bots.items.owner.list') {
            if (params.botId === 'bot-Nova') {
              return {ok: false, error: {message: 'timeout'}};
            }
            return {
              ok: true,
              result: {
                items: [
                  {
                    uid: 'uid-atlas-1',
                    number: 569,
                    title: '購入確認',
                    status: 'needs_you',
                    question: {
                      eventId: 'e7802',
                      decisions: [{question: 'ログインできましたか?', replies: [{label: 'はい'}]}],
                    },
                  },
                ],
              },
            };
          }
          throw new Error(`unexpected ${method}`);
        });

    const fetched = await client.fetchAllInbox();
    expect(fetched.items).toHaveLength(1);
    expect((fetched as {failedBots?: string[]}).failedBots).toEqual(['Nova']);

    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-idemp-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-dist2-'));
    tempDirs.push(stateDir, distDir);

    const submittedReqIds: string[] = [];
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:8990',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: {
        fetchAllInbox: async () => fetched,
        submitAnswer: async (args: {requestId: string}) => {
          submittedReqIds.push(args.requestId);
          return {eventId: 'e7900'};
        },
      },
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const inboxRes = await (await fetch(`${base}/api/inbox`)).json();
      expect(inboxRes.failedBots).toEqual(['Nova']);

      const postAnswer = () =>
        fetch(`${base}/api/items/uid-atlas-1/answer`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://inbox.example.ts.net:8990',
          },
          body: JSON.stringify({
            orcaBotId: 'bot-atlas',
            itemNumber: 569,
            questionId: 'e7802',
            text: 'はい',
          }),
        });

      expect((await postAnswer()).status).toBe(200);
      expect((await postAnswer()).status).toBe(200);
      expect(submittedReqIds).toHaveLength(2);
      expect(submittedReqIds[0]).toBe(submittedReqIds[1]);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('saves and clears Later state, restores active on a new question, and serves bot avatar.png', async () => {
    const botsRoot = mkdtempSync(join(tmpdir(), 'orca-bots-root-'));
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-later-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-dist3-'));
    tempDirs.push(botsRoot, stateDir, distDir);

    mkdirSync(join(botsRoot, 'a'), {recursive: true});
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    writeFileSync(join(botsRoot, 'a', 'avatar.png'), fakePng);

    let currentQuestionId = 'e7802';
    const client = new OrcaPairedRpcClient('/unused', {botsRootDir: botsRoot});
    (client as unknown as {withSession: (fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>) => Promise<unknown>}).withSession =
      async (fn) =>
        fn(async (method) => {
          if (method === 'bots.list') {
            return {
              ok: true,
              result: {
                bots: [
                  {id: 'bot-atlas', name: 'Atlas', folder: 'a', avatarRevision: 3},
                  {id: 'bot-evil', name: 'Evil', folder: '../etc', avatarRevision: 1},
                ],
              },
            };
          }
          if (method === 'bots.items.owner.list') {
            return {
              ok: true,
              result: {
                items: [
                  {
                    uid: 'uid-atlas-569',
                    number: 569,
                    title: '購入確認',
                    status: 'needs_you',
                    question: {
                      eventId: currentQuestionId,
                      decisions: [{question: 'ログインできましたか?', replies: [{label: 'はい'}]}],
                    },
                  },
                ],
              },
            };
          }
          throw new Error(`unexpected ${method}`);
        });

    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:8990',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: client,
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const initial = await (await fetch(`${base}/api/inbox`)).json();
      expect(initial.bots.Atlas.avatarUrl).toBe('./api/bots/Atlas/avatar?rev=3');
      expect(initial.bots.Evil.avatarUrl).toBeUndefined();
      expect(initial.items[0].deferred).toBeFalsy();

      const avatarRes = await fetch(`${base}/api/bots/Atlas/avatar`);
      expect(avatarRes.status).toBe(200);
      expect(avatarRes.headers.get('content-type')).toBe('image/png');
      expect(Buffer.from(await avatarRes.arrayBuffer())).toEqual(fakePng);

      const missingAvatarRes = await fetch(`${base}/api/bots/Evil/avatar`);
      expect(missingAvatarRes.status).toBe(404);

      const deferRes = await fetch(`${base}/api/items/uid-atlas-569/later`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:8990',
        },
        body: JSON.stringify({deferred: true, questionKey: 'uid-atlas-569::e7802'}),
      });
      expect(deferRes.status).toBe(200);

      const afterDefer = await (await fetch(`${base}/api/inbox`)).json();
      expect(afterDefer.items[0].deferred).toBe(true);

      currentQuestionId = 'e7905';
      const afterNewQuestion = await (await fetch(`${base}/api/inbox`)).json();
      expect(afterNewQuestion.items[0].deferred).toBe(false);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('merges Local and orca-environments work-laptop with per-host answers, remote avatar no-store, sleep tolerance, no new-host notification spam, and no body persistence', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-multi-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-multidist-'));
    tempDirs.push(stateDir, distDir);

    const localPairPath = join(stateDir, 'local-pairing.json');
    const envsPath = join(stateDir, 'orca-environments.json');
    writeFileSync(
      localPairPath,
      JSON.stringify({endpoint: 'ws://127.0.0.1:19991', publicKeyB64: 'AA==', deviceToken: 'tok-local'}),
    );
    writeFileSync(
      envsPath,
      JSON.stringify({
        version: 1,
        environments: [
          {
            id: 'env-remote',
            name: 'work-laptop',
            endpoints: [
              {
                id: 'ep-1',
                kind: 'websocket',
                endpoint: 'ws://100.64.0.23:19992',
                publicKeyB64: 'BB==',
                deviceToken: 'tok-remote',
              },
            ],
          },
        ],
      }),
    );

    let remoteOnline = true;
    let remoteItems = [
      {
        uid: 'uid-juno-1',
        number: 12,
        title: '社外秘プロジェクトAの確認',
        status: 'needs_you',
        question: {
          gist: '社外秘の質問本文がディスクに残らないこと',
          images: [{path: '/Users/me/shot.png', name: 'shot.png'}],
          decisions: [{question: '承認しますか?', replies: [{label: '承認'}]}],
        },
      },
    ];
    const answeredByHost: Array<{host: string; itemNumber: number; text: string}> = [];
    const remotePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x55]);

    const multi = new OrcaMultiHostClient({
      pairingFilePath: localPairPath,
      environmentsFilePath: envsPath,
      createHostClient: (hostCfg: {hostId: string; hostName: string; isLocal: boolean}) => {
        const c = new OrcaPairedRpcClient('/unused', {...hostCfg, botsRootDir: join(stateDir, 'nobots')});
        (c as unknown as {withSession: (fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>) => Promise<unknown>}).withSession =
          async (fn) => {
            if (hostCfg.hostId === 'work-laptop' && !remoteOnline) {
              throw new Error('work-laptop connection timeout');
            }
            return fn(async (method, params) => {
              if (hostCfg.hostId === 'local') {
                if (method === 'bots.list') {
                  return {ok: true, result: {bots: [{id: 'bot-atlas', name: 'Atlas'}]}};
                }
                if (method === 'bots.items.owner.list') {
                  return {
                    ok: true,
                    result: {
                      items: [
                        {
                          uid: 'uid-atlas-1',
                          number: 506,
                          title: 'サンプル確認',
                          status: 'needs_you',
                          question: {
                            eventId: 'e506',
                            decisions: [{question: '進めますか?', replies: [{label: 'はい'}]}],
                          },
                        },
                      ],
                    },
                  };
                }
                if (method === 'bots.items.owner.comment') {
                  answeredByHost.push({
                    host: 'local',
                    itemNumber: Number(params.item),
                    text: String(params.text),
                  });
                  return {ok: true, result: {eventId: 'e901'}};
                }
              } else {
                if (method === 'bots.list') {
                  return {
                    ok: true,
                    result: {
                      bots: [
                        {
                          id: 'bot-juno',
                          name: 'Juno',
                          avatar: 'upload:cf8073',
                          avatarRevision: 2,
                          folderWorkspaceId: 'fw-juno',
                        },
                      ],
                    },
                  };
                }
                if (method === 'bots.items.owner.list') {
                  return {ok: true, result: {items: remoteItems}};
                }
                if (method === 'files.readChatImage') {
                  expect(params).toEqual({worktree: 'folder:fw-juno', path: '/Users/me/shot.png'});
                  return {ok: true, result: {content: remotePng.toString('base64'), mimeType: 'image/png'}};
                }
                if (method === 'bots.avatar.read') {
                  return {ok: true, result: {png: remotePng.toString('base64'), avatar: 'upload:cf8073'}};
                }
                if (method === 'bots.items.owner.comment') {
                  answeredByHost.push({
                    host: 'work-laptop',
                    itemNumber: Number(params.item),
                    text: String(params.text),
                  });
                  return {ok: true, result: {eventId: 'e902'}};
                }
              }
              throw new Error(`unexpected ${hostCfg.hostId} ${method}`);
            });
          };
        return c;
      },
    });

    writeFileSync(
      join(stateDir, 'push-notified.json'),
      JSON.stringify({seeded: true, keys: ['local::uid-atlas-1::e506']}),
    );

    const pushSent: Array<{title: string}> = [];
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:8990',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: multi,
      pushSender: async (_sub: unknown, payloadBytes: Buffer) => {
        pushSent.push(JSON.parse(payloadBytes.toString('utf8')));
        return 'ok';
      },
    });

    const ecdh = createECDH('prime256v1');
    ecdh.generateKeys();
    writeFileSync(
      join(stateDir, 'push-subscriptions.json'),
      JSON.stringify({
        subscriptions: [
          {
            endpoint: 'https://fcm.googleapis.com/fcm/send/phone-a',
            keys: {
              p256dh: ecdh.getPublicKey().toString('base64url'),
              auth: randomBytes(16).toString('base64url'),
            },
          },
        ],
      }),
    );

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const inbox1 = await (await fetch(`${base}/api/inbox`)).json();
      expect(inbox1.items).toHaveLength(2);
      const junoItem = inbox1.items.find((i: {botId: string}) => i.botId === 'Juno');
      expect(junoItem.hostId).toBe('work-laptop');
      expect(inbox1.bots.Juno.avatarUrl).toContain('/api/bots/Juno/avatar');

      const avRes = await fetch(`${base}/api/bots/Juno/avatar`);
      expect(avRes.status).toBe(200);
      expect(avRes.headers.get('cache-control')).toBe('no-store');
      expect(Buffer.from(await avRes.arrayBuffer())).toEqual(remotePng);

      expect(junoItem.images).toEqual([{name: 'shot.png', url: './api/items/uid-juno-1/images/0'}]);
      const imageRes = await fetch(`${base}/api/items/uid-juno-1/images/0`);
      expect(imageRes.status).toBe(200);
      expect(imageRes.headers.get('cache-control')).toBe('no-store');
      expect(imageRes.headers.get('content-type')).toBe('image/png');
      expect(Buffer.from(await imageRes.arrayBuffer())).toEqual(remotePng);

      await (server as unknown as {scanPushOnce: () => Promise<void>}).scanPushOnce();
      expect(pushSent).toHaveLength(0);

      remoteItems = [
        ...remoteItems,
        {
          uid: 'uid-juno-2',
          number: 13,
          title: '新規確認',
          status: 'needs_you',
          question: {
            eventId: 'e13',
            decisions: [{question: '新しい質問ですか?', replies: [{label: 'はい'}]}],
          },
        },
      ];
      await (server as unknown as {scanPushOnce: () => Promise<void>}).scanPushOnce();
      expect(pushSent).toHaveLength(1);
      expect(pushSent[0].title).toBe('Juno is waiting for your reply');

      const inboxWithKey = await (await fetch(`${base}/api/inbox`)).json();
      const g1 = inboxWithKey.items.find((i: {uid: string}) => i.uid === 'uid-juno-1');
      await fetch(`${base}/api/items/uid-juno-1/later`, {
        method: 'POST',
        headers: {'content-type': 'application/json', origin: 'https://inbox.example.ts.net:8990'},
        body: JSON.stringify({deferred: true, questionKey: g1.questionKey}),
      });

      const notifiedRaw = readFileSync(join(stateDir, 'push-notified.json'), 'utf8');
      const deferredRaw = readFileSync(join(stateDir, 'deferred.json'), 'utf8');
      expect(notifiedRaw).not.toContain('社外秘');
      expect(notifiedRaw).not.toContain('承認しますか');
      expect(deferredRaw).not.toContain('社外秘');
      expect(deferredRaw).not.toContain('承認しますか');

      remoteOnline = false;
      await (server as unknown as {scanPushOnce: () => Promise<void>}).scanPushOnce();
      const offlineInbox = await (await fetch(`${base}/api/inbox`)).json();
      expect(offlineInbox.ok).toBe(true);
      expect(offlineInbox.items).toHaveLength(1);
      expect(offlineInbox.offlineHosts).toEqual(['work-laptop']);

      remoteOnline = true;
      const wokeInbox = await (await fetch(`${base}/api/inbox?fresh=1`)).json();
      expect(wokeInbox.items.find((i: {uid: string}) => i.uid === 'uid-juno-1').deferred).toBe(true);

      const ansRes = await fetch(`${base}/api/items/uid-juno-2/answer`, {
        method: 'POST',
        headers: {'content-type': 'application/json', origin: 'https://inbox.example.ts.net:8990'},
        body: JSON.stringify({
          hostId: 'work-laptop',
          orcaBotId: 'bot-juno',
          itemNumber: 13,
          questionId: 'e13',
          text: 'はい',
        }),
      });
      expect(ansRes.status).toBe(200);
      expect(answeredByHost).toEqual([{host: 'work-laptop', itemNumber: 13, text: 'はい'}]);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('Listing without waiting on other machines and preventing wrong hosts', () => {
  type FakeResult = {bots: Record<string, unknown>; items: Array<Record<string, unknown>>};
  type FakeClient = {
    fetchAllInbox: () => Promise<FakeResult>;
    submitAnswer: (args: {itemNumber: number}) => Promise<unknown>;
  };

  const inboxOf = (hostId: string, bot: string, numbers: number[]): FakeResult => ({
    bots: {[bot]: {name: bot, orcaBotId: `bot-${bot}`, hostId}},
    items: numbers.map((n) => ({
      uid: `${bot}-${n}`,
      number: n,
      botId: bot,
      orcaBotId: `bot-${bot}`,
      questionId: `e${n}`,
      question: `質問${n}`,
      status: 'needs_you',
      unread: true,
      updatedAtMinutesAgo: n,
    })),
  });

  const twoHosts = (remote: FakeClient, localAnswers: number[] = []) => {
    const dir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-two-'));
    tempDirs.push(dir);
    const offer = {publicKeyB64: 'AA==', deviceToken: 'tok'};
    writeFileSync(join(dir, 'pairing.json'), JSON.stringify({endpoint: 'ws://127.0.0.1:1', ...offer}));
    writeFileSync(
      join(dir, 'orca-environments.json'),
      JSON.stringify({
        environments: [
          {name: 'work-laptop', endpoints: [{id: 'ep', kind: 'websocket', endpoint: 'ws://127.0.0.1:2', ...offer}]},
        ],
      }),
    );
    const local: FakeClient = {
      fetchAllInbox: async () => inboxOf('local', 'Atlas', [1]),
      submitAnswer: async ({itemNumber}) => {
        localAnswers.push(itemNumber);
        return {};
      },
    };
    const multi = new OrcaMultiHostClient({
      pairingFilePath: join(dir, 'pairing.json'),
      environmentsFilePath: join(dir, 'orca-environments.json'),
      createHostClient: (cfg: {hostId: string}) => (cfg.hostId === 'local' ? local : remote),
    });
    return {dir, multi};
  };

  const never = () => new Promise<FakeResult>(() => {});
  const withoutWaiting = <T,>(p: Promise<T>) =>
    Promise.race([p, new Promise<'待たされた'>((resolve) => setTimeout(() => resolve('待たされた'), 200))]);

  it('returns the last scanned result from another machine immediately and does not wait on unreachable hosts', async () => {
    const remote: FakeClient = {
      fetchAllInbox: async () => inboxOf('work-laptop', 'Juno', [12]),
      submitAnswer: async () => ({}),
    };
    const {multi} = twoHosts(remote);

    await multi.fetchAllInbox(undefined, {fresh: true});
    remote.fetchAllInbox = never;
    expect(await withoutWaiting(multi.fetchAllInbox())).toMatchObject({
      items: [{uid: 'Atlas-1'}, {uid: 'Juno-12'}],
      offlineHosts: [],
    });

    remote.fetchAllInbox = async () => {
      throw new Error('接続がタイムアウトしました');
    };
    await multi.fetchAllInbox(undefined, {fresh: true});
    remote.fetchAllInbox = never;
    expect(await withoutWaiting(multi.fetchAllInbox())).toMatchObject({
      items: [{uid: 'Atlas-1'}],
      offlineHosts: ['work-laptop'],
    });
  });

  it('does not reuse a pre-send result after replying to another machine', async () => {
    let numbers = [12, 13];
    let release!: () => void;
    const remote: FakeClient = {
      fetchAllInbox: async () => inboxOf('work-laptop', 'Juno', numbers),
      submitAnswer: async ({itemNumber}) => {
        numbers = numbers.filter((n) => n !== itemNumber);
        return {};
      },
    };
    const {multi} = twoHosts(remote);
    const answer = (itemNumber: number) =>
      multi.submitAnswer({
        hostId: 'work-laptop',
        orcaBotId: 'bot-Juno',
        itemNumber,
        text: 'はい',
        questionId: `e${itemNumber}`,
        requestId: `r${itemNumber}`,
      });
    const remoteNumbers = async () =>
      (await multi.fetchAllInbox()).items
        .filter((i: {hostId: string}) => i.hostId === 'work-laptop')
        .map((i: {number: number}) => i.number);

    await multi.fetchAllInbox(undefined, {fresh: true});
    await answer(12);
    expect(await remoteNumbers()).toEqual([13]);

    const before = inboxOf('work-laptop', 'Juno', numbers);
    const readNow = remote.fetchAllInbox;
    remote.fetchAllInbox = () =>
      new Promise<FakeResult>((resolve) => {
        release = () => resolve(before);
      });
    const slowScan = multi.fetchAllInbox(undefined, {fresh: true});
    remote.fetchAllInbox = readNow;
    await answer(13);
    release();
    await slowScan;
    expect(await remoteNumbers()).toEqual([]);
  });

  it('rejects sending locally when the target host was removed from settings', async () => {
    const localAnswers: number[] = [];
    const {dir, multi} = twoHosts(
      {fetchAllInbox: async () => inboxOf('work-laptop', 'Juno', [12]), submitAnswer: async () => ({})},
      localAnswers,
    );
    await multi.fetchAllInbox(undefined, {fresh: true});
    writeFileSync(join(dir, 'orca-environments.json'), JSON.stringify({environments: []}));
    await multi.fetchAllInbox(undefined, {fresh: true});

    await expect(
      multi.submitAnswer({
        hostId: 'work-laptop',
        orcaBotId: 'bot-Juno',
        itemNumber: 12,
        text: 'はい',
        questionId: 'e12',
        requestId: 'r12',
      }),
    ).rejects.toThrow('work-laptop');
    await expect(
      multi.submitAnswer({orcaBotId: 'bot-unknown', itemNumber: 12, text: 'はい', questionId: 'e12', requestId: 'r13'}),
    ).rejects.toThrow('Target host not found (unknown)');
    expect(localAnswers).toEqual([]);
  });

  it('notifies the first later question from a connected machine even when it had no waiting items', async () => {
    let numbers: number[] = [];
    const {dir, multi} = twoHosts({
      fetchAllInbox: async () => inboxOf('work-laptop', 'Juno', numbers),
      submitAnswer: async () => ({}),
    });
    const ecdh = createECDH('prime256v1');
    ecdh.generateKeys();
    writeFileSync(
      join(dir, 'push-subscriptions.json'),
      JSON.stringify({
        subscriptions: [
          {
            endpoint: 'https://fcm.googleapis.com/fcm/send/phone-a',
            keys: {p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url')},
          },
        ],
      }),
    );
    const sent: string[] = [];
    const server = createInboxHttpServer({
      distDir: dir,
      stateDir: dir,
      publicOrigin: 'https://inbox.example.ts.net:8990',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: multi,
      pushSender: async (_sub: unknown, payload: Buffer) => {
        sent.push(JSON.parse(payload.toString('utf8')).body);
        return 'ok';
      },
    }) as unknown as {scanPushOnce: () => Promise<void>};

    await server.scanPushOnce();
    numbers = [12];
    await server.scanPushOnce();
    expect(sent).toEqual(['質問12']);
  });
});

describe('Bot chat API and multi-provider usage API', () => {
  it('lists per-bot chats, strips Orca system preambles, loads HTML visuals, starts new threads, sends, and aggregates provider usage', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orca-three-tabs-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>ok</title>');

    const sentChats: Array<{hostId: string; sessionId: string; text: string}> = [];
    const fakeRpc = {
      fetchAllInbox: async () => ({bots: {}, items: [], failedBots: [], offlineHosts: []}),
      fetchAllChats: async () => ({
        offlineHosts: [],
        groups: [
          {
            groupKey: 'local::bot-atlas',
            botId: 'Atlas',
            orcaBotId: 'bot-atlas',
            hostId: 'local',
            hostName: 'local',
            bot: {
              id: 'Atlas',
              orcaBotId: 'bot-atlas',
              name: 'Atlas',
              role: '進行役',
              monogram: 'At',
              toneClass: 'bot-tone-teal',
            },
            homeChat: {
              sessionId: 'sess-home',
              title: 'Home',
              isHome: true,
              live: 'idle',
              unread: true,
              preview: '準備ができました',
              updatedAtMs: Date.now() - 60_000,
              updatedLabel: '1分前',
            },
            subChats: [
              {
                sessionId: 'sess-sub-1',
                title: '内容の確認',
                isHome: false,
                live: 'replying',
                unread: false,
                preview: '一覧を出しました',
                updatedAtMs: Date.now() - 120_000,
                updatedLabel: '2分前',
              },
            ],
            unreadCount: 1,
            latestAtMs: Date.now() - 60_000,
          },
        ],
      }),
      fetchChatThread: async ({sessionId}: {sessionId: string}) => ({
        sessionId,
        fence: 'fence-1',
        working: false,
        rawItems: [
          {
            itemId: 'u1',
            body: {
              kind: 'message',
              role: 'user',
              blocks: [
                {
                  type: 'text',
                  text: '[Orca: your live work now]\n<<<\n#12 needs you\n>>>\n\n進捗どうなってる？',
                },
              ],
            },
          },
          {
            itemId: 't1',
            body: {kind: 'tool-call', name: 'Bash', state: 'completed'},
          },
          {
            itemId: 'a1',
            body: {
              kind: 'message',
              role: 'assistant',
              blocks: [
                {
                  type: 'text',
                  text: '一覧にまとめました。\n\n::orca-visual{file="summary.html" title="進捗表"}',
                },
              ],
            },
          },
        ],
      }),
      readChatVisual: async ({file}: {sessionId: string; file: string}) => ({
        ok: true,
        html: `<!doctype html><h1>${file}</h1>`,
      }),
      startBotSubChat: async ({orcaBotId}: {hostId?: string; orcaBotId: string}) => ({
        sessionId: `new-sub-${orcaBotId}`,
      }),
      sendChatMessage: async ({
        hostId,
        sessionId,
        text,
      }: {
        hostId?: string;
        sessionId: string;
        text: string;
      }) => {
        sentChats.push({hostId: hostId || 'local', sessionId, text});
        return {accepted: true};
      },
      fetchOrcaUsage: async () => [
        {
          id: 'orca-claude-local',
          name: 'Claude',
          source: 'orca',
          hostName: 'Local',
          configured: true,
          error: null,
          plan: 'MAX 20x',
          email: 'secret-should-be-stripped@example.com',
          windows: [
            {id: '5h', label: '5時間枠', usedPercent: 18, resetsAt: Date.now() + 3600_000},
            {id: 'weekly', label: '週次枠', usedPercent: 42, resetsAt: Date.now() + 86400_000},
          ],
          creditsRemainingUsd: null,
          creditsLimitUsd: null,
          updatedAt: Date.now(),
        },
      ],
    };

    const server = createInboxHttpServer({
      distDir: dir,
      stateDir: dir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: fakeRpc,
      usageCollector: async () => ({
        updatedAt: Date.now(),
        providers: [
          {
            id: 'claude',
            name: 'Claude',
            source: 'orca',
            configured: true,
            error: null,
            plan: 'MAX 20x',
            windows: [{id: '5h', label: '5時間枠', usedPercent: 18, resetsAt: null}],
            creditsRemainingUsd: null,
            creditsLimitUsd: null,
          },
          {
            id: 'openkodo',
            name: 'OpenKodo',
            source: 'external',
            configured: true,
            error: null,
            plan: 'Pro',
            email: 'secret-should-be-stripped@example.com',
            accountId: 'acct-should-be-stripped',
            accountFingerprint: 'fp-should-be-stripped',
            workspaceId: 'wrk-should-be-stripped',
            orgId: 'org-should-be-stripped',
            windows: [{id: '5h', label: '5時間枠', usedPercent: 24, resetsAt: null}],
            creditsRemainingUsd: 213.8,
            creditsLimitUsd: 250,
          },
        ],
      }),
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    try {
      const port = (server.address() as {port: number}).port;
      const base = `http://127.0.0.1:${port}`;

      const chatsJson = await (await fetch(`${base}/api/chats`)).json();
      expect(chatsJson.ok).toBe(true);
      expect(chatsJson.groups).toHaveLength(1);
      expect(chatsJson.groups[0].homeChat.sessionId).toBe('sess-home');
      expect(chatsJson.groups[0].subChats[0].title).toBe('内容の確認');

      const threadJson = await (await fetch(`${base}/api/chats/sess-home?host=local`)).json();
      expect(threadJson.ok).toBe(true);
      const userEntry = threadJson.entries.find((e: {role?: string}) => e.role === 'user');
      expect(userEntry.text).toBe('進捗どうなってる？');
      expect(userEntry.text).not.toContain('Orca: your live work');
      const botEntry = threadJson.entries.find((e: {role?: string}) => e.role === 'assistant');
      expect(botEntry.visuals).toEqual([{file: 'summary.html', title: '進捗表'}]);

      const visJson = await (
        await fetch(`${base}/api/chats/sess-home/visual?host=local&file=summary.html`)
      ).json();
      expect(visJson.ok).toBe(true);
      expect(visJson.html).toContain('summary.html');

      const visFrameRes = await fetch(
        `${base}/api/chats/sess-home/visual/frame?host=local&file=summary.html&mode=dark&id=f-1`,
      );
      expect(visFrameRes.status).toBe(200);
      expect(visFrameRes.headers.get('content-security-policy')).toContain('sandbox allow-scripts');
      const visFrameHtml = await visFrameRes.text();
      expect(visFrameHtml).toContain('__orcaVisualId');
      expect(visFrameHtml).toContain('__orcaVisualPointer');

      const newRes = await (
        await fetch(`${base}/api/chats/new`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://inbox.example.ts.net:9900',
          },
          body: JSON.stringify({hostId: 'local', orcaBotId: 'bot-atlas'}),
        })
      ).json();
      expect(newRes).toMatchObject({ok: true, sessionId: 'new-sub-bot-atlas'});

      const sendRes = await (
        await fetch(`${base}/api/chats/sess-home/send`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://inbox.example.ts.net:9900',
          },
          body: JSON.stringify({
            hostId: 'local',
            text: 'この案で進めて',
            expectedRuntimeFence: 'fence-1',
          }),
        })
      ).json();
      expect(sendRes.ok).toBe(true);
      expect(sentChats).toEqual([{hostId: 'local', sessionId: 'sess-home', text: 'この案で進めて'}]);

      const usageText = await (await fetch(`${base}/api/usage`)).text();
      expect(usageText).not.toContain('secret-should-be-stripped');
      expect(usageText).not.toContain('acct-should-be-stripped');
      expect(usageText).not.toContain('fp-should-be-stripped');
      expect(usageText).not.toContain('wrk-should-be-stripped');
      expect(usageText).not.toContain('org-should-be-stripped');
      const usageJson = JSON.parse(usageText);
      expect(usageJson.ok).toBe(true);
      expect(usageJson.providers.map((p: {name: string}) => p.name)).toEqual([
        'Claude',
        'OpenKodo',
      ]);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('accepts memory-only Oh My Pi Pass pushes and rejects invalid, oversized, denied, or cross-origin requests', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orca-usage-push-'));
    tempDirs.push(dir);
    const distDir = join(dir, 'dist');
    mkdirSync(distDir);
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>ok</title>');
    const home = join(dir, 'home');
    const stateDir = join(dir, 'state');
    mkdirSync(join(home, '.omp', 'agent'), {recursive: true});
    mkdirSync(stateDir, {recursive: true});
    const now = {value: Date.parse('2026-12-29T00:00:00.000Z')};
    const pushStore = createUsagePushStore({now: () => now.value});
    let admitted = true;
    const rpcClient = {
      needsPairing: () => false,
      fetchOrcaUsage: async () => [],
    };
    const usageCollector = createUsageCollector({
      rpcClient,
      homeDir: home,
      stateDir,
      platform: 'linux',
      xdgConfigHome: join(home, '.config'),
      fetchImpl: async () => new Response('{}'),
      now: () => now.value,
      hostName: 'work-laptop',
      log: () => {},
      runOmpCommand: async () => '{}',
      loadOmpModels: async () => ({models: []}),
      usagePushStore: pushStore,
    });
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () =>
        admitted
          ? {admitted: true, device: {name: 'owner-phone', os: 'android'}}
          : {admitted: false, deviceName: 'blocked-phone'},
      rpcClient,
      usageCollector,
      usagePushStore: pushStore,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    try {
      const port = (server.address() as {port: number}).port;
      const base = `http://127.0.0.1:${port}`;
      const origin = 'https://inbox.example.ts.net:9900';
      const push = (body: unknown, headers: Record<string, string> = {}) =>
        fetch(`${base}/api/usage/push`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin,
            ...headers,
          },
          body: typeof body === 'string' ? body : JSON.stringify(body),
        });
      const windows = (usedPercent: number, localCostUsd: number) => [
        {
          id: '5h',
          label: '5h window',
          usedPercent,
          resetsAt: now.value + 3600_000,
          windowMinutes: 300,
          localCostUsd,
        },
      ];

      expect(
        await (
          await push(
            {label: 'Atlas', windows: windows(57.3, 12.34)},
            {origin: 'https://evil.example'},
          )
        ).status,
      ).toBe(403);
      expect(await (await push({label: 'Atlas', windows: windows(57.3, 12.34)})).status).toBe(200);
      expect(await (await push({label: 'Scout', windows: windows(41.2, 4.56)})).status).toBe(200);
      const usage = await (await fetch(`${base}/api/usage`)).json();
      const cards = usage.providers.filter((p: {name: string}) => p.name === 'Oh My Pi Pass');
      expect(cards.map((p: {hostName: string}) => p.hostName)).toEqual(['Atlas', 'Scout']);
      expect(cards.every((p: {memoryOnly?: boolean}) => p.memoryOnly === true)).toBe(true);
      expect(cards[0]?.windows?.[0]).toMatchObject({
        id: '5h',
        label: '5h window',
        usedPercent: 57.3,
        resetsAt: now.value + 3600_000,
        windowMinutes: 300,
        localCostUsd: 12.34,
      });

      for (const invalid of [
        null,
        {},
        {label: 'Atlas'},
        {label: '', windows: windows(10, 1)},
        {label: 'Atlas', windows: []},
        {label: 'Atlas', windows: [{id: '5h', usedPercent: 120}]},
        {label: 'Atlas', windows: [{id: '5h', usedPercent: 10}], email: 'secret@example.com'},
      ]) {
        expect(await (await push(invalid)).status, JSON.stringify(invalid)).toBe(400);
      }
      const oversized = JSON.stringify({
        label: 'x'.repeat(USAGE_PUSH_MAX_BYTES),
        windows: windows(10, 1),
      });
      expect((await push(oversized)).status).toBe(413);

      const stateText = readdirSync(stateDir)
        .filter((name) => name.endsWith('.json'))
        .map((name) => readFileSync(join(stateDir, name), 'utf8'))
        .join('\n');
      expect(stateText).not.toContain('Atlas');
      expect(stateText).not.toContain('Scout');
      expect(stateText).not.toContain('57.3');
      expect(stateText).not.toContain('12.34');

      admitted = false;
      expect(await (await push({label: 'Nova', windows: windows(10, 1)})).status).toBe(403);
      admitted = true;
      const afterDenied = await (await fetch(`${base}/api/usage`)).json();
      expect(
        afterDenied.providers.filter((p: {name: string}) => p.name === 'Oh My Pi Pass'),
      ).toHaveLength(2);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('limits usage pushes to a fixed number per minute', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orca-usage-push-limit-'));
    tempDirs.push(dir);
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>ok</title>');
    const server = createInboxHttpServer({
      distDir: dir,
      stateDir: join(dir, 'state'),
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: {fetchAllInbox: async () => ({bots: {}, items: []})},
      usageCollector: async () => ({providers: []}),
      usagePushStore: createUsagePushStore(),
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    try {
      const port = (server.address() as {port: number}).port;
      const body = JSON.stringify({
        label: 'Atlas',
        windows: [{id: '5h', label: '5h window', usedPercent: 10, resetsAt: Date.now() + 3600_000}],
      });
      const push = () =>
        fetch(`http://127.0.0.1:${port}/api/usage/push`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://inbox.example.ts.net:9900',
          },
          body,
        });
      for (let i = 0; i < USAGE_PUSH_RATE_LIMIT; i += 1) {
        expect((await push()).status).toBe(200);
      }
      expect((await push()).status).toBe(429);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('forwards messageId for Send now, annotates queued entries with messageId and support, and returns failure reasons', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orca-queued-send-'));
    tempDirs.push(dir);
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>ok</title>');
    const sentQueued: Array<Record<string, unknown>> = [];
    let failNext = false;
    const fakeRpc = {
      fetchAllInbox: async () => ({bots: {}, items: [], failedBots: [], offlineHosts: []}),
      fetchAllChats: async () => ({groups: [], offlineHosts: []}),
      fetchChatThread: async ({sessionId}: {sessionId: string}) => ({
        sessionId,
        fence: 9,
        working: true,
        queuedMessageSendSupported: true,
        rawItems: [],
        queuedMessages: [
          {
            messageId: 'qm-1',
            state: 'waiting',
            body: {kind: 'message', role: 'user', blocks: [{type: 'text', text: 'いま送って'}]},
          },
          {
            messageId: 'qm-2',
            state: 'waiting',
            body: {kind: 'message', role: 'user', blocks: [{type: 'text', text: 'これも送って'}]},
          },
        ],
      }),
      sendQueuedMessage: async (params: Record<string, unknown>) => {
        sentQueued.push(params);
        if (failNext) throw new Error('This queued message was already sent.');
        return {accepted: true};
      },
    };
    const server = createInboxHttpServer({
      distDir: dir,
      stateDir: dir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: fakeRpc,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as {port: number}).port;
    const base = `http://127.0.0.1:${port}`;
    const postQueued = (body: unknown) =>
      fetch(`${base}/api/chats/sess-q/queued-message-send`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:9900',
        },
        body: JSON.stringify(body),
      });
    try {
      const thread = (await (await fetch(`${base}/api/chats/sess-q?host=local`)).json()) as {
        ok: boolean;
        queuedMessageSendSupported: boolean;
        entries: Array<{id: string; queued?: boolean; queuedMessageId?: string; text?: string}>;
      };
      expect(thread.ok).toBe(true);
      expect(thread.queuedMessageSendSupported).toBe(true);
      expect(
        thread.entries
          .filter((entry) => entry.queued)
          .map((entry) => ({id: entry.id, queuedMessageId: entry.queuedMessageId, text: entry.text})),
      ).toEqual([
        {id: 'queued-qm-1', queuedMessageId: 'qm-1', text: 'いま送って'},
        {id: 'queued-qm-2', queuedMessageId: 'qm-2', text: 'これも送って'},
      ]);

      const sendRes = await postQueued({
        hostId: 'local',
        orcaBotId: 'bot-atlas',
        messageId: 'qm-2',
        expectedRuntimeFence: 9,
      });
      expect(sendRes.status).toBe(200);
      expect(await sendRes.json()).toMatchObject({ok: true});
      expect(sentQueued).toEqual([
        {
          hostId: 'local',
          orcaBotId: 'bot-atlas',
          sessionId: 'sess-q',
          messageId: 'qm-2',
          expectedRuntimeFence: 9,
        },
      ]);

      const missingRes = await postQueued({hostId: 'local', orcaBotId: 'bot-atlas'});
      expect(missingRes.status).toBe(400);
      expect((await missingRes.json()).ok).toBe(false);

      failNext = true;
      const failRes = await postQueued({
        hostId: 'local',
        orcaBotId: 'bot-atlas',
        messageId: 'qm-2',
      });
      expect(failRes.status).toBe(502);
      expect(await failRes.json()).toMatchObject({
        ok: false,
        error: 'This queued message was already sent.',
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('returns the first unread entry ID on GET, keeps the seen tail in memory, and marks only the next reply unread', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orca-unread-boundary-'));
    tempDirs.push(dir);
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>ok</title>');
    const sessions = new Map<string, Array<Record<string, unknown>>>();
    const fakeRpc = {
      fetchAllInbox: async () => ({bots: {}, items: [], failedBots: [], offlineHosts: []}),
      fetchAllChats: async () => ({offlineHosts: [], groups: []}),
      fetchChatThread: async ({sessionId}: {sessionId: string}) => ({
        sessionId,
        fence: 'fence-1',
        working: false,
        rawItems: sessions.get(sessionId) ?? [],
        queuedMessages: [],
      }),
    };
    const server = createInboxHttpServer({
      distDir: dir,
      stateDir: dir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: fakeRpc,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    try {
      const port = (server.address() as {port: number}).port;
      const base = `http://127.0.0.1:${port}`;
      const msg = (itemId: string, role: 'user' | 'assistant', text: string) => ({
        itemId,
        body: {kind: 'message', role, blocks: [{type: 'text', text}]},
      });
      const tool = (itemId: string) => ({
        itemId,
        body: {kind: 'tool-call', name: 'Bash', input: {}},
      });

      sessions.set('sess-u', [
        msg('u1', 'user', '最初の質問'),
        tool('t1'),
        msg('a1', 'assistant', '既読の返答'),
        msg('u2', 'user', '追加の質問'),
        tool('t2'),
        msg('silent', 'assistant', 'NO_REPLY'),
        msg('a2', 'assistant', '未読の返答'),
        msg('a3', 'assistant', '続きの返答'),
      ]);
      const first = await (await fetch(`${base}/api/chats/sess-u?host=local&unread=1`)).json();
      expect(first.ok).toBe(true);
      expect(first.firstUnreadEntryId).toBe('a2');
      const entries = first.entries as Array<{id: string}>;
      expect(entries.some((e) => e.id === 'silent')).toBe(false);

      const afterSeen = await (await fetch(`${base}/api/chats/sess-u?host=local`)).json();
      expect(afterSeen.firstUnreadEntryId).toBeNull();

      sessions.get('sess-u')!.push(tool('t3'), msg('a4', 'assistant', '新着の返答'));
      const next = await (await fetch(`${base}/api/chats/sess-u?host=local`)).json();
      expect(next.firstUnreadEntryId).toBe('a4');
      const settled = await (await fetch(`${base}/api/chats/sess-u?host=local`)).json();
      expect(settled.firstUnreadEntryId).toBeNull();

      sessions.set('sess-auto', [
        msg('auto-1', 'assistant', '前回の自動返答'),
        tool('auto-t1'),
        msg('auto-2', 'assistant', '新しい自動返答'),
        msg('auto-3', 'assistant', '続きの自動返答'),
      ]);
      const auto = await (await fetch(`${base}/api/chats/sess-auto?host=local&unread=1`)).json();
      expect(auto.firstUnreadEntryId).toBe('auto-2');

      sessions.set('sess-read', [
        msg('r-u', 'user', '確認して'),
        msg('r-a', 'assistant', '確認しました'),
      ]);
      const readFirst = await (await fetch(`${base}/api/chats/sess-read?host=local`)).json();
      expect(readFirst.firstUnreadEntryId).toBeNull();
      sessions.get('sess-read')!.push(msg('r-a2', 'assistant', '追加で確認しました'));
      const readNext = await (await fetch(`${base}/api/chats/sess-read?host=local`)).json();
      expect(readNext.firstUnreadEntryId).toBe('r-a2');

      const mail = (itemId: string, subject: string) => ({
        itemId,
        body: {
          kind: 'message',
          role: 'user',
          from: {kind: 'agent', senders: [{label: 'Worker'}]},
          blocks: [{type: 'text', text: `──── From: Worker ────\nSubject: ${subject}\n自動実行の完了報告です。`}],
        },
      });
      sessions.set('sess-mail-chain', [
        msg('mc-u0', 'user', '最初の依頼'),
        mail('msg-1', '作業1'),
        msg('mc-a1', 'assistant', '1ターン目の返答'),
        mail('mc-m2', '作業2'),
        msg('mc-a2', 'assistant', '2ターン目の返答'),
        mail('mc-m3', '作業3'),
        msg('mc-a3', 'assistant', '最新ターンの返答'),
        msg('mc-a4', 'assistant', '最新ターンの続き'),
      ]);
      const mailChain = await (
        await fetch(`${base}/api/chats/sess-mail-chain?host=local&unread=1`)
      ).json();
      expect(mailChain.firstUnreadEntryId).toBe('mc-a3');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('updates Orca acknowledgedAgentsByPaneKey via agentActivity.setRead, keeps read items read on refresh, and omits the divider in read history', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-read-sync-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-read-sync-dist-'));
    tempDirs.push(stateDir, distDir);
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>ok</title>');
    writeFileSync(
      join(stateDir, 'pairing.json'),
      JSON.stringify({endpoint: 'ws://127.0.0.1:1', publicKeyB64: 'AA==', deviceToken: 'tok-sync'}),
    );

    const sessionId = 'sess-read-sync-1';
    const hash = createHash('sha256').update(sessionId, 'utf8').digest('hex').slice(0, 32);
    const expectedPaneKey = `structured-agent-session-${sessionId}:${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
    const assistantObservedAt = 1_700_000_000_000;
    const acknowledgedAgentsByPaneKey: Record<string, number> = {};
    const rpcCalls: Array<{method: string; params: Record<string, unknown>}> = [];
    const tailItems = [
      {
        itemId: 'sync-u1',
        observedAt: assistantObservedAt - 2000,
        body: {kind: 'message', role: 'user', blocks: [{type: 'text', text: '直して'}]},
      },
      {
        itemId: 'sync-a1',
        observedAt: assistantObservedAt,
        body: {kind: 'message', role: 'assistant', blocks: [{type: 'text', text: '直したよ'}]},
      },
    ];

    const multi = new OrcaMultiHostClient({
      pairingFilePath: join(stateDir, 'pairing.json'),
      environmentsFilePath: join(stateDir, 'no-environments.json'),
      createHostClient: (hostCfg: {hostId: string; hostName: string; isLocal: boolean}) => {
        const client = new OrcaPairedRpcClient('/unused', {...hostCfg});
        (
          client as unknown as {
            withSession: (
              fn: (
                call: (m: string, p: Record<string, unknown>) => Promise<unknown>,
              ) => Promise<unknown>,
            ) => Promise<unknown>;
          }
        ).withSession = async (fn) =>
          fn(async (method, params = {}) => {
            rpcCalls.push({method, params});
            if (method === 'runtime.clientCapabilities.update') return {ok: true};
            if (method === 'bots.list') {
              return {ok: true, result: {bots: [{id: 'bot-atlas', name: 'Atlas', agent: 'claude'}]}};
            }
            if (method === 'bots.chatTree') {
              return {
                ok: true,
                result: {
                  chats: [
                    {
                      chatId: sessionId,
                      title: '既読同期',
                      origin: 'side',
                      tab: true,
                      live: 'idle',
                      unread: true,
                      closed: false,
                      lastActiveAt: assistantObservedAt,
                      preview: '直したよ',
                    },
                  ],
                },
              };
            }
            if (method === 'bots.chats') {
              return {
                ok: true,
                result: {
                  chats: [
                    {
                      id: sessionId,
                      title: '既読同期',
                      lastActivityAt: assistantObservedAt,
                      lastAsked: '直して',
                      lastSaid: '直したよ',
                      home: false,
                      closed: false,
                    },
                  ],
                },
              };
            }
            if (method === 'agentSession.history') {
              return {
                ok: true,
                result: {
                  page: {
                    sessionId,
                    fence: 1,
                    working: false,
                    hasOlder: false,
                    items: tailItems,
                  },
                },
              };
            }
            if (method === 'ui.get') {
              return {
                ok: true,
                result: {ui: {acknowledgedAgentsByPaneKey: {...acknowledgedAgentsByPaneKey}}},
              };
            }
            if (method === 'agentActivity.setRead') {
              const keys = Array.isArray(params.paneKeys) ? params.paneKeys : [];
              const upTo = Math.min(Number(params.upToTimestamp ?? Date.now()), Date.now());
              for (const key of keys) {
                if (typeof key === 'string') acknowledgedAgentsByPaneKey[key] = upTo;
              }
              return {ok: true, result: {applied: true}};
            }
            if (method === 'bots.chats.seen') {
              return {ok: true, result: {ok: true}};
            }
            throw new Error(`unexpected ${method}`);
          });
        return client;
      },
    });

    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: multi,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as {port: number}).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      const before = (await (await fetch(`${base}/api/chats?fresh=1`)).json()) as {
        groups: Array<{
          unreadCount: number;
          subChats: Array<{sessionId: string; unread: boolean}>;
        }>;
      };
      expect(before.groups[0]?.subChats[0]?.unread).toBe(true);
      expect(before.groups[0]?.unreadCount).toBe(1);

      const seenRes = await fetch(`${base}/api/chats/${sessionId}/seen`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:9900',
        },
        body: JSON.stringify({hostId: 'local', orcaBotId: 'bot-atlas'}),
      });
      expect(seenRes.status).toBe(200);
      const setReadCall = rpcCalls.find((c) => c.method === 'agentActivity.setRead');
      expect(setReadCall?.params).toEqual({
        paneKeys: [expectedPaneKey],
        read: true,
        upToTimestamp: expect.any(Number),
      });
      expect(acknowledgedAgentsByPaneKey[expectedPaneKey]).toBeGreaterThan(assistantObservedAt);

      const after = (await (await fetch(`${base}/api/chats?fresh=1`)).json()) as {
        groups: Array<{
          unreadCount: number;
          subChats: Array<{sessionId: string; unread: boolean}>;
        }>;
      };
      expect(after.groups[0]?.subChats[0]?.unread).toBe(false);
      expect(after.groups[0]?.unreadCount).toBe(0);

      const thread = (await (
        await fetch(`${base}/api/chats/${sessionId}?host=local&unread=1`)
      ).json()) as {ok: boolean; firstUnreadEntryId: string | null};
      expect(thread.ok).toBe(true);
      expect(thread.firstUnreadEntryId).toBeNull();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('keeps only open-tab (tab:true) sub-chats like Orca Mobile and excludes scheduled or closed history', async () => {
    const {shouldIncludeSubChatInTree, summarizeChatPreview} = await import('./orcaRpc.mjs');
    expect(
      shouldIncludeSubChatInTree({
        chatId: 'sub-open',
        origin: 'side',
        tab: true,
        closed: false,
      }),
    ).toBe(true);
    expect(
      shouldIncludeSubChatInTree({
        chatId: 'sub-cron',
        origin: 'automation',
        tab: false,
        closed: false,
      }),
    ).toBe(false);
    expect(
      shouldIncludeSubChatInTree({
        chatId: 'sub-bg',
        origin: 'side',
        tab: false,
        closed: false,
      }),
    ).toBe(false);
    expect(
      summarizeChatPreview(
        '──── From: Atlas on work-laptop (status) ────\nSubject: 確認依頼\n本日の資料を更新しました。',
      ),
    ).toBe('本日の資料を更新しました。');

    const {OrcaPairedRpcClient: RpcCls, computeOrcaOperationFingerprint} = await import(
      './orcaRpc.mjs'
    );
    const sendClient = new RpcCls('/unused');
    let sentPayload: Record<string, unknown> | null = null;
    (sendClient as unknown as {withSession: (fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>) => Promise<unknown>}).withSession =
      async (fn) =>
        fn(async (method, params) => {
          if (method === 'session.enableCapabilities') return {ok: true};
          if (method === 'agentSession.history') {
            return {ok: true, result: {page: {fence: 197}}};
          }
          if (method === 'agentSession.send') {
            sentPayload = params;
            return {ok: true, result: {ok: true}};
          }
          throw new Error(`unexpected ${method}`);
        });

    await sendClient.sendChatMessage({
      sessionId: 'sess-orion',
      text: '今何が浮いてて何が浮いてない？',
      expectedRuntimeFence: '197' as unknown as number,
    });
    const env = (sentPayload as {envelope: Record<string, unknown>}).envelope;
    expect(env.expectedRuntimeFence).toBe(197);
    expect(String(env.payloadFingerprint)).toMatch(/^[0-9a-f]{64}$/);
    expect(env.payloadFingerprint).toBe(
      computeOrcaOperationFingerprint({
        method: 'agentSession.send',
        sessionId: 'sess-orion',
        fields: {
          body: {
            kind: 'message',
            role: 'user',
            blocks: [{type: 'text', text: '今何が浮いてて何が浮いてない？'}],
          },
          delivery: 'queue-if-active',
        },
      }),
    );
  });

  it('sends one queued message via agentSession.queuedMessageSend and retries with the same operation ID on a stale fence', async () => {
    const {OrcaPairedRpcClient, computeOrcaOperationFingerprint} = await import('./orcaRpc.mjs');
    const client = new OrcaPairedRpcClient('/unused');
    const calls: Array<{method: string; params: Record<string, unknown>}> = [];
    let sendAttempts = 0;
    (
      client as unknown as {
        withSession: (
          fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>,
        ) => Promise<unknown>;
      }
    ).withSession = async (fn) =>
      fn(async (method, params) => {
        calls.push({method, params});
        if (method === 'runtime.clientCapabilities.update') return {ok: true};
        if (method === 'agentSession.history') return {ok: true, result: {page: {fence: 198}}};
        if (method === 'agentSession.queuedMessageSend') {
          sendAttempts += 1;
          if (sendAttempts === 1) {
            return {
              ok: true,
              result: {ok: false, refusal: {code: 'runtime_fence_stale', message: 'stale'}},
            };
          }
          return {ok: true, result: {ok: true, value: {clientMessageId: 'c-1'}}};
        }
        throw new Error(`unexpected ${method}`);
      });

    const sent = await client.sendQueuedMessage({
      sessionId: 'sess-1',
      messageId: 'qm-1',
      expectedRuntimeFence: 197,
    });
    expect(sent.accepted).toBe(true);
    const queuedCalls = calls.filter((call) => call.method === 'agentSession.queuedMessageSend');
    expect(queuedCalls).toHaveLength(2);
    const firstEnvelope = queuedCalls[0]!.params.envelope as Record<string, unknown>;
    const secondEnvelope = queuedCalls[1]!.params.envelope as Record<string, unknown>;
    expect(queuedCalls[0]!.params.messageId).toBe('qm-1');
    expect(firstEnvelope).toMatchObject({
      sessionId: 'sess-1',
      expectedRuntimeFence: 197,
      payloadFingerprint: computeOrcaOperationFingerprint({
        method: 'agentSession.queuedMessageSend',
        sessionId: 'sess-1',
        fields: {messageId: 'qm-1'},
      }),
    });
    expect(secondEnvelope.expectedRuntimeFence).toBe(198);
    expect(secondEnvelope.clientOperationId).toBe(firstEnvelope.clientOperationId);
    expect(String(firstEnvelope.clientOperationId)).toMatch(/^\d{13}-[0-9a-f]{32}$/);
  });

  it('passes through Orca refusal reasons when sending a queued message is rejected', async () => {
    const {OrcaPairedRpcClient} = await import('./orcaRpc.mjs');
    const client = new OrcaPairedRpcClient('/unused');
    (
      client as unknown as {
        withSession: (
          fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>,
        ) => Promise<unknown>;
      }
    ).withSession = async (fn) =>
      fn(async (method) => {
        if (method === 'runtime.clientCapabilities.update') return {ok: true};
        if (method === 'agentSession.queuedMessageSend') {
          return {
            ok: true,
            result: {
              ok: false,
              refusal: {
                code: 'agent_session_operation_invalid',
                message: 'This queued message was already sent.',
              },
            },
          };
        }
        throw new Error(`unexpected ${method}`);
      });
    await expect(
      client.sendQueuedMessage({
        sessionId: 'sess-1',
        messageId: 'qm-1',
        expectedRuntimeFence: 5,
      }),
    ).rejects.toThrow('This queued message was already sent.');
  });

  it('returns Send now support from status.get capabilities in chat history', async () => {
    const {OrcaPairedRpcClient} = await import('./orcaRpc.mjs');
    for (const [capabilities, expected] of [
      [['agent-session.queued-messages.v2'], true],
      [[], false],
    ] as const) {
      const client = new OrcaPairedRpcClient('/unused');
      (
        client as unknown as {
          withSession: (
            fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>,
          ) => Promise<unknown>;
        }
      ).withSession = async (fn) =>
        fn(async (method) => {
          if (method === 'runtime.clientCapabilities.update') return {ok: true};
          if (method === 'agentSession.history') {
            return {
              ok: true,
              result: {
                page: {
                  sessionId: 'sess-1',
                  fence: 3,
                  working: true,
                  hasOlder: false,
                  items: [],
                  queuedMessages: [],
                },
              },
            };
          }
          if (method === 'ui.get') return {ok: true, result: {ui: {}}};
          if (method === 'status.get') return {ok: true, result: {capabilities}};
          throw new Error(`unexpected ${method}`);
        });
      const thread = await client.fetchChatThread({sessionId: 'sess-1'});
      expect(thread.queuedMessageSendSupported).toBe(expected);
    }
  });

  it('merges same-account Claude, Codex, and Antigravity cards across Local and work-laptop even when percentages differ', async () => {
    const localRpc = new OrcaPairedRpcClient('/unused', {hostId: 'local', hostName: 'local', isLocal: true});
    const remote = new OrcaPairedRpcClient('/unused', {
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      isLocal: false,
    });
    type SessionCall = (method: string) => Promise<unknown>;
    const stub = (
      client: OrcaPairedRpcClient,
      sections: Record<string, unknown>,
      rateLimits: Record<string, unknown>,
    ) => {
      Object.assign(client, {
        withSession: async (fn: (call: SessionCall) => Promise<unknown>) =>
          fn(async (method) => {
            if (method === 'session.enableCapabilities') return {ok: true};
            if (method === 'accounts.list') {
              return {ok: true, result: {...sections, rateLimits}};
            }
            throw new Error(`unexpected ${method}`);
          }),
      });
    };

    stub(
      localRpc,
      {
        claude: {accounts: [{id: 'local-claude-profile', email: 'same@example.com'}]},
        codex: {systemDefault: {email: 'same-codex@example.com', providerAccountId: 'codex-account-1'}},
      },
      {
        claude: {
          status: 'ok',
          provider: 'claude',
          planType: 'max_20x',
          usageMetadata: {readingAccount: {accountId: 'local-claude-profile'}},
          session: {usedPercent: 40, resetsAt: 1798276800000, windowMinutes: 300},
          weekly: {usedPercent: 21, resetsAt: 1798473600000, windowMinutes: 10080},
        },
        codex: {
          status: 'ok',
          provider: 'codex',
          planType: 'plus',
          usageMetadata: {readingAccount: {accountId: null}},
          session: {usedPercent: 12, resetsAt: 1798276800000, windowMinutes: 300},
          weekly: {usedPercent: 34, resetsAt: 1798473600000, windowMinutes: 10080},
        },
        antigravity: {
          status: 'ok',
          provider: 'antigravity',
          usageMetadata: {
            readingAccount: {accountId: 'localRpc-local-uuid'},
            account: {id: null, email: 'same-ag@example.com'},
          },
          buckets: [
            {
              id: 'gemini-5h',
              usedPercent: 30,
              resetsAt: 1798272043000,
              windowMinutes: 300,
            },
          ],
        },
      },
    );

    stub(
      remote,
      {
        claude: {accounts: [{id: 'remote-claude-profile', email: 'same@example.com'}]},
        codex: {systemDefault: {email: 'same-codex@example.com', providerAccountId: 'codex-account-1'}},
      },
      {
        claude: {
          status: 'ok',
          provider: 'claude',
          planType: 'max_20x',
          usageMetadata: {readingAccount: {accountId: 'remote-claude-profile'}},
          session: {usedPercent: 44, resetsAt: 1798276800000, windowMinutes: 300},
          weekly: {usedPercent: 25, resetsAt: 1798473600000, windowMinutes: 10080},
        },
        codex: {
          status: 'ok',
          provider: 'codex',
          planType: 'plus',
          usageMetadata: {readingAccount: {accountId: null}},
          session: {usedPercent: 16, resetsAt: 1798276800000, windowMinutes: 300},
          weekly: {usedPercent: 38, resetsAt: 1798473600000, windowMinutes: 10080},
        },
        antigravity: {
          status: 'ok',
          provider: 'antigravity',
          usageMetadata: {
            readingAccount: {accountId: 'remote-ag-uuid'},
            account: {id: 'remote-ag-account', email: 'same-ag@example.com'},
          },
          buckets: [
            {
              id: 'gemini-5h',
              usedPercent: 47,
              resetsAt: 1798272043000,
              windowMinutes: 300,
            },
          ],
        },
      },
    );

    const multi = new OrcaMultiHostClient({});
    Object.assign(multi, {
      refreshClients: () => [
        {config: {hostId: 'work-laptop', isLocal: false}, client: remote},
        {config: {hostId: 'local', isLocal: true}, client: localRpc},
      ],
    });

    const merged = await multi.fetchOrcaUsage();
    expect(merged.map((p: {name: string; hostName: string}) => `${p.name}@${p.hostName}`)).toEqual([
      'Claude@Local · work-laptop',
      'Codex@Local · work-laptop',
      'Antigravity@Local · work-laptop',
    ]);
    const percentages = (name: string) =>
      merged
        .find((p: {name: string}) => p.name === name)
        ?.windows.map((w: {usedPercent: number}) => w.usedPercent);
    expect(percentages('Claude')).toEqual([40, 21]);
    expect(percentages('Codex')).toEqual([12, 34]);
    expect(percentages('Antigravity')).toEqual([30]);
    const mergedClaude = merged.find((p: {name: string}) => p.name === 'Claude');
    expect(
      mergedClaude?.windows.map((w: {id: string; windowMinutes?: number | null}) => [
        w.id,
        w.windowMinutes ?? null,
      ]),
    ).toEqual([
      ['5h', 300],
      ['weekly', 10080],
    ]);
    const mergedAntigravity = merged.find((p: {name: string}) => p.name === 'Antigravity');
    const antigravityWindows: Array<{windowMinutes?: number | null}> =
      mergedAntigravity?.windows ?? [];
    expect(antigravityWindows[0]?.windowMinutes ?? null).toBe(300);
    const serialized = JSON.stringify(merged);
    for (const hidden of [
      'same@example.com',
      'same-codex@example.com',
      'same-ag@example.com',
      'local-claude-profile',
      'remote-claude-profile',
      'codex-account-1',
      'remote-ag-account',
    ]) {
      expect(serialized).not.toContain(hidden);
    }
  });

  it('keeps cards for different accounts separate and labels each with its host', async () => {
    const localRpc = new OrcaPairedRpcClient('/unused', {hostId: 'local', hostName: 'local', isLocal: true});
    const remote = new OrcaPairedRpcClient('/unused', {
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      isLocal: false,
    });
    const stub = (client: OrcaPairedRpcClient, email: string) => {
      Object.assign(client, {
        withSession: async (fn: (call: (m: string) => Promise<unknown>) => Promise<unknown>) =>
          fn(async (method) => {
            if (method === 'session.enableCapabilities') return {ok: true};
            if (method === 'accounts.list') {
              return {
                ok: true,
                result: {
                  claude: {accounts: [{id: `${email}-id`, email}]},
                  rateLimits: {
                    claude: {
                      status: 'ok',
                      provider: 'claude',
                      usageMetadata: {readingAccount: {accountId: `${email}-id`}},
                      session: {usedPercent: 40, resetsAt: 1798276800000, windowMinutes: 300},
                    },
                    antigravity: {
                      status: 'ok',
                      provider: 'antigravity',
                      usageMetadata: {account: {id: null, email}},
                      buckets: [
                        {id: 'gemini-5h', usedPercent: 30, resetsAt: 1798272043000, windowMinutes: 300},
                      ],
                    },
                  },
                },
              };
            }
            throw new Error(`unexpected ${method}`);
          }),
      });
    };
    stub(localRpc, 'local@example.com');
    stub(remote, 'remote@example.com');

    const multi = new OrcaMultiHostClient({});
    Object.assign(multi, {
      refreshClients: () => [
        {config: {hostId: 'work-laptop', isLocal: false}, client: remote},
        {config: {hostId: 'local', isLocal: true}, client: localRpc},
      ],
    });

    const merged = await multi.fetchOrcaUsage();
    expect(merged.map((p: {name: string; hostName: string}) => `${p.name}@${p.hostName}`)).toEqual([
      'Claude@Local',
      'Antigravity@Local',
      'Claude@work-laptop',
      'Antigravity@work-laptop',
    ]);
  });

  it('prefers the shared account id over host-local reading account ids when email is missing', async () => {
    const localRpc = new OrcaPairedRpcClient('/unused', {hostId: 'local', hostName: 'local', isLocal: true});
    const remote = new OrcaPairedRpcClient('/unused', {
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      isLocal: false,
    });
    const stub = (
      client: OrcaPairedRpcClient,
      readingAccountId: string,
      usedPercent: number,
    ) => {
      Object.assign(client, {
        withSession: async (fn: (call: (m: string) => Promise<unknown>) => Promise<unknown>) =>
          fn(async (method) => {
            if (method === 'session.enableCapabilities') return {ok: true};
            if (method === 'accounts.list') {
              return {
                ok: true,
                result: {
                  rateLimits: {
                    antigravity: {
                      status: 'ok',
                      provider: 'antigravity',
                      usageMetadata: {
                        readingAccount: {accountId: readingAccountId},
                        account: {id: 'shared-ag-account', email: null},
                      },
                      buckets: [
                        {id: 'gemini-weekly', usedPercent, resetsAt: 1798947230000, windowMinutes: 10080},
                      ],
                    },
                  },
                },
              };
            }
            throw new Error(`unexpected ${method}`);
          }),
      });
    };
    stub(localRpc, 'local-ag-reading-id', 48);
    stub(remote, 'remote-ag-reading-id', 47);

    const multi = new OrcaMultiHostClient({});
    Object.assign(multi, {
      refreshClients: () => [
        {config: {hostId: 'work-laptop', isLocal: false}, client: remote},
        {config: {hostId: 'local', isLocal: true}, client: localRpc},
      ],
    });

    const merged = await multi.fetchOrcaUsage();
    expect(merged.map((p: {name: string; hostName: string}) => `${p.name}@${p.hostName}`)).toEqual([
      'Antigravity@Local · work-laptop',
    ]);
  });

  it('does not use used percentages as account identity when account details are missing', async () => {
    const localRpc = new OrcaPairedRpcClient('/unused', {hostId: 'local', hostName: 'local', isLocal: true});
    const remote = new OrcaPairedRpcClient('/unused', {
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      isLocal: false,
    });
    const stub = (client: OrcaPairedRpcClient, usedPercent: number) => {
      Object.assign(client, {
        withSession: async (fn: (call: (m: string) => Promise<unknown>) => Promise<unknown>) =>
          fn(async (method) => {
            if (method === 'session.enableCapabilities') return {ok: true};
            if (method === 'accounts.list') {
              return {
                ok: true,
                result: {
                  rateLimits: {
                    antigravity: {
                      status: 'ok',
                      provider: 'antigravity',
                      buckets: [
                        {id: 'gemini-weekly', usedPercent, resetsAt: 1798947230000, windowMinutes: 10080},
                      ],
                    },
                  },
                },
              };
            }
            throw new Error(`unexpected ${method}`);
          }),
      });
    };
    stub(localRpc, 48);
    stub(remote, 47);

    const multi = new OrcaMultiHostClient({});
    Object.assign(multi, {
      refreshClients: () => [
        {config: {hostId: 'work-laptop', isLocal: false}, client: remote},
        {config: {hostId: 'local', isLocal: true}, client: localRpc},
      ],
    });

    const merged = await multi.fetchOrcaUsage();
    expect(merged.map((p: {name: string; hostName: string}) => `${p.name}@${p.hostName}`)).toEqual([
      'Antigravity@Local · work-laptop',
    ]);
  });

  it('returns a failure when usage cannot be fetched from any Orca host', async () => {
    const multi = new OrcaMultiHostClient({});
    (multi as unknown as {refreshClients: () => unknown[]}).refreshClients = () => [
      {
        config: {hostId: 'local', isLocal: true},
        client: {
          fetchOrcaUsage: async () => {
            throw new Error('offline');
          },
        },
      },
    ];
    await expect(multi.fetchOrcaUsage()).rejects.toThrow('offline');
  });

  it('adds attachment URLs to returned queued files so they can be uploaded again', async () => {
    const paths: string[] = [];
    const entries = normalizeChatThreadItems([], {
      queuedMessages: [
        {
          messageId: 'qm-att-1',
          state: 'returned',
          returnedReason: 'The bot stopped',
          body: {
            kind: 'message',
            role: 'user',
            blocks: [
              {
                type: 'text',
                text: '写真つき\n[Attachment: notes.txt (/tmp/notes.txt)]',
              },
            ],
          },
        },
      ],
      registerAttachmentPath: (filePath: string) => {
        paths.push(filePath);
        return './api/chats/sess-att/attachment?token=t1';
      },
    });
    expect(paths).toContain('/tmp/notes.txt');
    expect(entries).toEqual([
      expect.objectContaining({
        id: 'queued-qm-att-1',
        queuedMessageId: 'qm-att-1',
        queued: true,
        queuedState: 'returned',
        returnedReason: 'The bot stopped',
        text: '写真つき',
        files: [
          {
            name: 'notes.txt',
            url: './api/chats/sess-att/attachment?token=t1',
          },
        ],
      }),
    ]);
  });

  it('separates agent mail and item notices into one-line mail notices instead of owner bubbles', async () => {
    const {normalizeChatThreadItems} = await import('./index.mjs');
    const entries = normalizeChatThreadItems([
      {
        itemId: 'm-agent',
        body: {
          kind: 'message',
          role: 'user',
          from: {kind: 'agent', senders: [{label: 'Juno'}]},
          blocks: [
            {
              type: 'text',
              text: '──── From: Juno on work-laptop (status) ────\nSubject: Re: 予定の確認完了\n動作確認が完了しました。',
            },
          ],
        },
      },
      {
        itemId: 'm-human',
        body: {
          kind: 'message',
          role: 'user',
          typedBy: {by: 'device', deviceId: 'dev-1'},
          blocks: [{type: 'text', text: '予定表はいつ頃できそうですか'}],
        },
      },
    ]);
    expect(entries).toEqual([
      {id: 'm-agent', kind: 'mail', summary: 'Juno on work-laptop · Re: 予定の確認完了'},
      {id: 'm-human', kind: 'message', role: 'user', text: '予定表はいつ頃できそうですか', visuals: []},
    ]);
  });

  it('uploads images and general files separately to the Orca attachment store, sends without text, and reads history images with no-store tokens', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-chat-att-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-chat-att-dist-'));
    tempDirs.push(stateDir, distDir);
    const localPairPath = join(stateDir, 'pairing.json');
    writeFileSync(
      localPairPath,
      JSON.stringify({endpoint: 'ws://127.0.0.1:19995', publicKeyB64: 'AA==', deviceToken: 'tok-att'}),
    );

    const samplePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x42, 0x99]);
    const samplePdf = Buffer.from('%PDF-1.7\nhello-spec\n', 'utf8');
    const uploads = new Map<string, {name: string; expected: number; chunks: Buffer[]}>();
    let uploadSeq = 0;
    let lastSendParams: Record<string, unknown> | null = null;

    const multi = new OrcaMultiHostClient({
      pairingFilePath: localPairPath,
      createHostClient: (hostCfg: {hostId: string; hostName: string; isLocal: boolean}) => {
        const c = new OrcaPairedRpcClient('/unused', {...hostCfg, botsRootDir: join(stateDir, 'nobots')});
        (c as unknown as {
          withSession: (
            fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>,
          ) => Promise<unknown>;
        }).withSession = async (fn) =>
          fn(async (method, params) => {
            if (method === 'session.enableCapabilities') return {ok: true};
            if (method === 'agentSessionAttachment.uploadStart') {
              const id = `up-${++uploadSeq}`;
              uploads.set(id, {
                name: String(params.name),
                expected: Number(params.byteLength),
                chunks: [],
              });
              return {ok: true, result: {uploadId: id}};
            }
            if (method === 'agentSessionAttachment.uploadAppend') {
              const up = uploads.get(String(params.uploadId));
              if (!up) throw new Error('unknown uploadId');
              up.chunks.push(Buffer.from(String(params.contentBase64), 'base64'));
              return {ok: true, result: {}};
            }
            if (method === 'agentSessionAttachment.uploadCommit') {
              const id = String(params.uploadId);
              const up = uploads.get(id);
              if (!up) throw new Error('unknown uploadId');
              const joined = Buffer.concat(up.chunks);
              expect(joined.byteLength).toBe(up.expected);
              return {
                ok: true,
                result: {
                  path: `/orca-attach/${id}/${up.name}`,
                  name: up.name,
                  byteLength: joined.byteLength,
                },
              };
            }
            if (method === 'agentSession.send') {
              lastSendParams = params;
              return {ok: true, result: {ok: true}};
            }
            if (method === 'agentSession.history') {
              return {
                ok: true,
                result: {
                  page: {
                    sessionId: 'sess-att-1',
                    fence: 42,
                    working: false,
                    items: [
                      {
                        itemId: 'msg-att-1',
                        body: {
                          kind: 'message',
                          role: 'user',
                          typedBy: {by: 'device', deviceId: 'dev-1'},
                          blocks: [
                            {
                              type: 'text',
                              text: '[Attachment: spec.pdf (/orca-attach/up-2/spec.pdf)]\n[添付ファイル: notes.txt (/orca-attach/up-3/notes.txt)]',
                            },
                            {
                              type: 'image-ref',
                              path: '/orca-attach/up-1/shot.png',
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              };
            }
            if (method === 'agentSessionAttachment.read') {
              expect(params).toEqual({path: '/orca-attach/up-1/shot.png'});
              return {
                ok: true,
                result: {
                  content: samplePng.toString('base64'),
                  mimeType: 'image/png',
                  isBinary: true,
                  isImage: true,
                },
              };
            }
            throw new Error(`unexpected ${method}`);
          });
        return c;
      },
    });

    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: multi,
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const sendRes = await fetch(`${base}/api/chats/sess-att-1/send`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:9900',
        },
        body: JSON.stringify({
          hostId: 'local',
          orcaBotId: 'bot-atlas',
          text: '',
          expectedRuntimeFence: 42,
          attachments: [
            {
              name: 'shot.png',
              mimeType: 'image/png',
              contentBase64: samplePng.toString('base64'),
            },
            {
              name: 'spec.pdf',
              mimeType: 'application/pdf',
              contentBase64: samplePdf.toString('base64'),
            },
          ],
        }),
      });
      expect(sendRes.status).toBe(200);
      expect(await sendRes.json()).toMatchObject({ok: true});

      expect(lastSendParams).toBeTruthy();
      const sentBody = (lastSendParams as {body: {blocks: Array<Record<string, string>>}}).body;
      expect(sentBody.blocks).toEqual([
        {type: 'text', text: '[Attachment: spec.pdf (/orca-attach/up-2/spec.pdf)]'},
        {type: 'image-ref', path: '/orca-attach/up-1/shot.png'},
      ]);
      const sentEnv = (lastSendParams as {envelope: {payloadFingerprint: string}}).envelope;
      expect(sentEnv.payloadFingerprint).toMatch(/^[0-9a-f]{64}$/);

      const histRes = await fetch(`${base}/api/chats/sess-att-1?host=local`);
      expect(histRes.status).toBe(200);
      const histJson = (await histRes.json()) as {
        ok: boolean;
        entries: Array<{
          id: string;
          text: string;
          images?: Array<{url: string; alt: string}>;
          files?: Array<{name: string}>;
        }>;
      };
      expect(histJson.ok).toBe(true);
      expect(histJson.entries).toHaveLength(1);
      expect(histJson.entries[0]!.text).toBe('');
      expect(histJson.entries[0]!.files).toEqual([{name: 'spec.pdf'}, {name: 'notes.txt'}]);
      expect(histJson.entries[0]!.images).toHaveLength(1);
      const imgUrl = histJson.entries[0]!.images![0]!.url;
      expect(imgUrl).not.toContain('/orca-attach/');

      const attRes = await fetch(new URL(imgUrl, `${base}/`).toString());
      expect(attRes.status).toBe(200);
      expect(attRes.headers.get('content-type')).toBe('image/png');
      expect(attRes.headers.get('cache-control')).toBe('no-store');
      expect(Buffer.from(await attRes.arrayBuffer())).toEqual(samplePng);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('proxies sub-chat close (agentSession.close) and voice dictation (speech.dictation.*)', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-voice-close-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-voice-close-dist-'));
    tempDirs.push(stateDir, distDir);
    const localPairPath = join(stateDir, 'pairing.json');
    writeFileSync(
      localPairPath,
      JSON.stringify({endpoint: 'ws://127.0.0.1:19996', publicKeyB64: 'AA==', deviceToken: 'tok-vc'}),
    );

    const closedSessions: string[] = [];
    const dictationCalls: Array<{method: string; params: Record<string, unknown>}> = [];
    const pasteJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x11, 0x22]);

    const multi = new OrcaMultiHostClient({
      pairingFilePath: localPairPath,
      createHostClient: (hostCfg: {hostId: string; hostName: string; isLocal: boolean}) => {
        const c = new OrcaPairedRpcClient('/unused', {...hostCfg, botsRootDir: join(stateDir, 'nobots')});
        (c as unknown as {
          withSession: (
            fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>,
          ) => Promise<unknown>;
        }).withSession = async (fn) =>
          fn(async (method, params) => {
            if (method === 'bots.list') {
              return {
                ok: true,
                result: {
                  bots: [{id: 'bot-atlas', name: 'Atlas', folder: 'a', folderWorkspaceId: 'ws-atlas'}],
                },
              };
            }
            if (method === 'agentSession.history') {
              return {
                ok: true,
                result: {
                  page: {
                    sessionId: 'sess-paste-1',
                    fence: 7,
                    working: false,
                    hasOlder: false,
                    items: [
                      {
                        itemId: 'u-paste',
                        body: {
                          kind: 'message',
                          role: 'user',
                          blocks: [
                            {type: 'text', text: 'この画面見て'},
                            {type: 'image-ref', path: '/tmp/orca-paste-12345.jpg'},
                          ],
                        },
                      },
                      {
                        itemId: 'a-mdimg',
                        body: {
                          kind: 'message',
                          role: 'assistant',
                          blocks: [
                            {type: 'text', text: '確認しました。\n![結果画像](/tmp/orca-result-1.jpg)'},
                          ],
                        },
                      },
                    ],
                  },
                },
              };
            }
            if (method === 'agentSessionAttachment.read') {
              return {ok: false, error: {message: 'Not an attachment image'}};
            }
            if (method === 'files.readChatImage') {
              expect(params.worktree).toBe('folder:ws-atlas');
              return {
                ok: true,
                result: {content: pasteJpeg.toString('base64'), mimeType: 'image/jpeg'},
              };
            }
            if (method === 'agentSession.close') {
              closedSessions.push(String(params.sessionId));
              return {ok: true, result: {ok: true}};
            }
            if (method.startsWith('speech.dictation.')) {
              dictationCalls.push({method, params});
              if (method === 'speech.dictation.start') {
                return {ok: true, result: {dictationId: params.dictationId}};
              }
              if (method === 'speech.dictation.chunk') {
                return {ok: true, result: {dictationId: params.dictationId}};
              }
              if (method === 'speech.dictation.finish') {
                return {ok: true, result: {dictationId: params.dictationId, text: '音声で入力したテスト文'}};
              }
            }
            return {ok: true, result: {}};
          });
        return c;
      },
    });

    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: multi,
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const closeRes = await fetch(`${base}/api/chats/sess-sub-99/close`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:9900',
        },
        body: JSON.stringify({hostId: 'local', orcaBotId: 'bot-atlas'}),
      });
      expect(closeRes.status).toBe(200);
      expect(await closeRes.json()).toEqual({ok: true});
      expect(closedSessions).toEqual(['sess-sub-99']);

      const pcm = Buffer.alloc(3200, 0x12);
      const voiceRes = await fetch(`${base}/api/voice/transcribe`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:9900',
        },
        body: JSON.stringify({pcm16Base64: pcm.toString('base64'), sampleRate: 16000}),
      });
      expect(voiceRes.status).toBe(200);
      expect(await voiceRes.json()).toEqual({ok: true, text: '音声で入力したテスト文'});
      expect(dictationCalls.map((c) => c.method)).toEqual([
        'speech.dictation.start',
        'speech.dictation.chunk',
        'speech.dictation.finish',
      ]);

      const histRes = await fetch(`${base}/api/chats/sess-paste-1?host=local`);
      expect(histRes.status).toBe(200);
      const histJson = (await histRes.json()) as {
        ok: boolean;
        entries: Array<{id: string; text: string; images?: Array<{url: string; alt: string}>}>;
      };
      expect(histJson.entries[0]!.images).toHaveLength(1);
      const pasteImgUrl = histJson.entries[0]!.images![0]!.url;
      const pasteRes = await fetch(new URL(pasteImgUrl, `${base}/`).toString());
      expect(pasteRes.status).toBe(200);
      expect(pasteRes.headers.get('content-type')).toBe('image/jpeg');
      expect(Buffer.from(await pasteRes.arrayBuffer())).toEqual(pasteJpeg);
      expect(histJson.entries[1]!.text).toContain('![結果画像](./api/chats/sess-paste-1/attachment?');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('sets cache and ETag (304) for bot icons and assets, keeps known remote icons after transient disconnects, and coalesces first access', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-avatar-cache-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-avatar-cache-dist-'));
    const botsDir = mkdtempSync(join(tmpdir(), 'orca-avatar-cache-bots-'));
    tempDirs.push(stateDir, distDir, botsDir);

    mkdirSync(join(distDir, 'assets'), {recursive: true});
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>Orca Bot Chat</title>');
    writeFileSync(join(distDir, 'assets', 'index-abc12345.js'), 'console.log("app");');
    writeFileSync(join(distDir, 'icon-192.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x01]));

    mkdirSync(join(botsDir, 'a'), {recursive: true});
    const localPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x10, 0x20, 0x30]);
    const localAvatarPath = join(botsDir, 'a', 'avatar.png');
    writeFileSync(localAvatarPath, localPng);
    const remotePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x99, 0x88, 0x77]);

    let fetchInboxCalls = 0;
    let remoteAwake = true;
    const fakeRpc = {
      async fetchAllInbox() {
        fetchInboxCalls += 1;
        await new Promise((r) => setTimeout(r, 25));
        const avatarPathsByBot = new Map<string, string>([['Atlas', localAvatarPath]]);
        const remoteAvatarBots = new Map<
          string,
          {hostId: string; orcaBotId: string; rev: string}
        >();
        if (remoteAwake) {
          remoteAvatarBots.set('Juno', {
            hostId: 'work-laptop',
            orcaBotId: 'bot-juno',
            rev: '1',
          });
        }
        return {
          bots: {
            Atlas: {
              id: 'Atlas',
              orcaBotId: 'bot-atlas',
              name: 'Atlas',
              role: 'サンプル',
              monogram: 'At',
              toneClass: 'bot-tone-slate',
              avatarUrl: './api/bots/Atlas/avatar?rev=3',
            },
          },
          items: [],
          failedBots: [],
          offlineHosts: remoteAwake ? [] : ['work-laptop'],
          imagePathsByUid: new Map(),
          avatarPathsByBot,
          remoteAvatarBots,
        };
      },
      async readRemoteBotAvatar() {
        if (!remoteAwake) throw new Error('work-laptop asleep');
        return remotePng;
      },
    };

    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: fakeRpc,
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const concurrent = await Promise.all([
        fetch(`${base}/api/bots/Atlas/avatar?rev=3`),
        fetch(`${base}/api/bots/Atlas/avatar?rev=3`),
        fetch(`${base}/api/bots/Atlas/avatar?rev=3`),
        fetch(`${base}/api/bots/Juno/avatar?rev=1`),
      ]);
      expect(concurrent.map((r) => r.status)).toEqual([200, 200, 200, 200]);
      expect(fetchInboxCalls).toBe(1);

      const atlasCache = concurrent[0]!.headers.get('cache-control') ?? '';
      expect(atlasCache).toContain('private');
      expect(atlasCache).toContain('max-age=604800');
      const atlasEtag = concurrent[0]!.headers.get('etag');
      expect(atlasEtag).toBeTruthy();

      const notModRes = await fetch(`${base}/api/bots/Atlas/avatar?rev=3`, {
        headers: {'If-None-Match': atlasEtag!},
      });
      expect(notModRes.status).toBe(304);

      expect(concurrent[3]!.headers.get('cache-control')).toBe('no-store');
      expect(Buffer.from(await concurrent[3]!.arrayBuffer())).toEqual(remotePng);

      remoteAwake = false;
      const inboxWhileAsleep = await fetch(`${base}/api/inbox`);
      expect(inboxWhileAsleep.status).toBe(200);

      const junoFromMemRes = await fetch(`${base}/api/bots/Juno/avatar?rev=1`);
      expect(junoFromMemRes.status).toBe(200);
      expect(junoFromMemRes.headers.get('cache-control')).toBe('no-store');
      expect(Buffer.from(await junoFromMemRes.arrayBuffer())).toEqual(remotePng);

      const assetRes = await fetch(`${base}/assets/index-abc12345.js`);
      expect(assetRes.status).toBe(200);
      expect(assetRes.headers.get('cache-control')).toBe(
        'private, max-age=31536000, immutable',
      );
      const assetEtag = assetRes.headers.get('etag');
      expect(assetEtag).toBeTruthy();
      const asset304 = await fetch(`${base}/assets/index-abc12345.js`, {
        headers: {'If-None-Match': assetEtag!},
      });
      expect(asset304.status).toBe(304);

      const htmlRes = await fetch(`${base}/`);
      expect(htmlRes.headers.get('cache-control')).toBe('no-store');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('compresses text assets with br and gzip, sets ETag/304/HEAD/Vary consistently, and leaves images and fonts uncompressed', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-compress-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-compress-dist-'));
    tempDirs.push(stateDir, distDir);
    mkdirSync(join(distDir, 'assets'), {recursive: true});
    const jsBytes = Buffer.from('console.log("Orca Bot Chat 見本");\n'.repeat(200), 'utf8');
    const cssBytes = Buffer.from('.talk-row{display:flex;gap:8px;}\n'.repeat(120), 'utf8');
    const htmlBytes = Buffer.from('<!doctype html><title>Orca Bot Chat</title>\n'.repeat(4), 'utf8');
    const svgBytes = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>',
      'utf8',
    );
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const fontBytes = Buffer.from('wOF2\0\1\2\3sample-font-bytes', 'latin1');
    writeFileSync(join(distDir, 'index.html'), htmlBytes);
    writeFileSync(join(distDir, 'assets', 'index-abc12345.js'), jsBytes);
    writeFileSync(join(distDir, 'assets', 'index-abc12345.css'), cssBytes);
    writeFileSync(join(distDir, 'logo.svg'), svgBytes);
    writeFileSync(join(distDir, 'icon-192.png'), pngBytes);
    writeFileSync(join(distDir, 'font.woff2'), fontBytes);

    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: {},
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;
    const rawRequest = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
      new Promise<{
        status: number;
        headers: Record<string, string | string[] | undefined>;
        body: Buffer;
      }>((resolve, reject) => {
        const req = httpRequest(`${base}${path}`, {method, headers}, (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () =>
            resolve({
              status: res.statusCode ?? 0,
              headers: res.headers as Record<string, string | string[] | undefined>,
              body: Buffer.concat(chunks),
            }),
          );
        });
        req.on('error', reject);
        req.end();
      });

    try {
      const assetPath = '/assets/index-abc12345.js';
      const brRes = await rawRequest(assetPath, {'Accept-Encoding': 'br, gzip'});
      expect(brRes.status).toBe(200);
      expect(brRes.headers['content-encoding']).toBe('br');
      expect(brRes.headers.vary).toBe('Accept-Encoding');
      expect(Number(brRes.headers['content-length'])).toBe(brRes.body.length);
      expect(brRes.body.length).toBeLessThan(jsBytes.length);
      expect(brotliDecompressSync(brRes.body)).toEqual(jsBytes);
      const brEtag = String(brRes.headers.etag);
      expect(brEtag).toBeTruthy();

      const gzipRes = await rawRequest(assetPath, {'Accept-Encoding': 'gzip'});
      expect(gzipRes.status).toBe(200);
      expect(gzipRes.headers['content-encoding']).toBe('gzip');
      expect(gzipRes.headers.vary).toBe('Accept-Encoding');
      expect(Number(gzipRes.headers['content-length'])).toBe(gzipRes.body.length);
      expect(gunzipSync(gzipRes.body)).toEqual(jsBytes);
      const gzipEtag = String(gzipRes.headers.etag);
      expect(gzipEtag).toBeTruthy();
      expect(gzipEtag).not.toBe(brEtag);

      const cssBr = await rawRequest('/assets/index-abc12345.css', {'Accept-Encoding': 'br'});
      expect(cssBr.headers['content-encoding']).toBe('br');
      expect(brotliDecompressSync(cssBr.body)).toEqual(cssBytes);

      const identityRes = await rawRequest(assetPath, {'Accept-Encoding': 'identity'});
      expect(identityRes.status).toBe(200);
      expect(identityRes.headers['content-encoding']).toBeUndefined();
      expect(identityRes.headers.vary).toBe('Accept-Encoding');
      expect(Number(identityRes.headers['content-length'])).toBe(jsBytes.length);
      expect(identityRes.body).toEqual(jsBytes);
      const identityEtag = String(identityRes.headers.etag);
      expect(identityEtag).toBeTruthy();
      expect(new Set([identityEtag, brEtag, gzipEtag]).size).toBe(3);

      const noHeaderRes = await rawRequest(assetPath);
      expect(noHeaderRes.headers['content-encoding']).toBeUndefined();
      expect(noHeaderRes.body).toEqual(jsBytes);
      expect(noHeaderRes.headers.etag).toBe(identityEtag);

      const gzipWhenBrRefused = await rawRequest(assetPath, {
        'Accept-Encoding': 'br;q=0, gzip;q=0.5',
      });
      expect(gzipWhenBrRefused.headers['content-encoding']).toBe('gzip');

      const headRes = await rawRequest(assetPath, {'Accept-Encoding': 'gzip'}, 'HEAD');
      expect(headRes.status).toBe(200);
      expect(headRes.headers['content-encoding']).toBe('gzip');
      expect(headRes.headers.vary).toBe('Accept-Encoding');
      expect(Number(headRes.headers['content-length'])).toBe(gzipRes.body.length);
      expect(headRes.headers.etag).toBe(gzipEtag);
      expect(headRes.body.length).toBe(0);

      const notModified = await rawRequest(assetPath, {
        'Accept-Encoding': 'br, gzip',
        'If-None-Match': brEtag,
      });
      expect(notModified.status).toBe(304);
      expect(notModified.headers.etag).toBe(brEtag);
      expect(notModified.headers.vary).toBe('Accept-Encoding');
      expect(notModified.body.length).toBe(0);

      const crossEncoding = await rawRequest(assetPath, {
        'Accept-Encoding': 'gzip',
        'If-None-Match': brEtag,
      });
      expect(crossEncoding.status).toBe(200);
      expect(crossEncoding.headers['content-encoding']).toBe('gzip');
      expect(crossEncoding.body).toEqual(gzipRes.body);

      const htmlRes = await rawRequest('/', {'Accept-Encoding': 'br'});
      expect(htmlRes.headers['content-encoding']).toBe('br');
      expect(htmlRes.headers.vary).toBe('Accept-Encoding');
      expect(htmlRes.headers['cache-control']).toBe('no-store');
      expect(brotliDecompressSync(htmlRes.body)).toEqual(htmlBytes);

      const svgRes = await rawRequest('/logo.svg', {'Accept-Encoding': 'gzip'});
      expect(svgRes.headers['content-encoding']).toBe('gzip');
      expect(gunzipSync(svgRes.body)).toEqual(svgBytes);

      const pngRes = await rawRequest('/icon-192.png', {'Accept-Encoding': 'br, gzip'});
      expect(pngRes.status).toBe(200);
      expect(pngRes.headers['content-encoding']).toBeUndefined();
      expect(pngRes.headers.vary).toBeUndefined();
      expect(Number(pngRes.headers['content-length'])).toBe(pngBytes.length);
      expect(pngRes.body).toEqual(pngBytes);

      const fontRes = await rawRequest('/font.woff2', {'Accept-Encoding': 'br, gzip'});
      expect(fontRes.status).toBe(200);
      expect(fontRes.headers['content-encoding']).toBeUndefined();
      expect(fontRes.headers.vary).toBeUndefined();
      expect(fontRes.body).toEqual(fontBytes);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('includes clientCapabilities in e2ee_auth, expands queued messages, step details, and orca-visual images, and proxies read APIs', async () => {
    const naclImport = await import('tweetnacl');
    const naclMod = (naclImport as unknown as {default?: typeof naclImport}).default ?? naclImport;
    const {WebSocketServer} = await import('ws');
    const serverKeys = naclMod.box.keyPair();
    const U8 = serverKeys.publicKey.constructor as typeof Uint8Array;
    const toU8 = (buf: Buffer | Uint8Array) => {
      const arr = new U8(buf.length);
      arr.set(buf);
      return arr;
    };
    let receivedAuthPayload: Record<string, unknown> | null = null;
    const seenSessionBatches: string[][] = [];

    const wss = new WebSocketServer({host: '127.0.0.1', port: 0});
    await new Promise<void>((resolve) => {
      if (wss.address()) resolve();
      else wss.once('listening', () => resolve());
    });
    const wsPort = (wss.address() as {port: number}).port;
    const tinyPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    wss.on('connection', (ws) => {
      let sharedKey: Uint8Array | null = null;
      const encrypt = (obj: unknown) => {
        const nonce = naclMod.randomBytes(24);
        const msgBytes = toU8(Buffer.from(JSON.stringify(obj), 'utf8'));
        const box = naclMod.box.after(msgBytes, nonce, sharedKey!);
        const out = new U8(24 + box.length);
        out.set(nonce, 0);
        out.set(box, 24);
        return Buffer.from(out).toString('base64');
      };
      const decrypt = (b64: string) => {
        const rawBuf = Buffer.from(b64, 'base64');
        const nonce = toU8(rawBuf.subarray(0, 24));
        const cipher = toU8(rawBuf.subarray(24));
        const plain = naclMod.box.open.after(cipher, nonce, sharedKey!);
        return JSON.parse(Buffer.from(plain!).toString('utf8')) as Record<string, unknown>;
      };

      ws.on('message', (raw) => {
        const str = raw.toString();
        if (!sharedKey) {
          const hello = JSON.parse(str) as {type: string; publicKeyB64: string};
          const clientPub = toU8(Buffer.from(hello.publicKeyB64, 'base64'));
          sharedKey = naclMod.box.before(clientPub, serverKeys.secretKey);
          ws.send(JSON.stringify({type: 'e2ee_ready'}));
          return;
        }
        const msg = decrypt(str);
        if (msg.type === 'e2ee_auth') {
          receivedAuthPayload = msg;
          ws.send(encrypt({type: 'e2ee_authenticated'}));
          return;
        }
        const id = msg.id;
        const method = String(msg.method);
        if (method === 'runtime.clientCapabilities.update') {
          ws.send(
            encrypt({
              id,
              ok: false,
              error: {code: 'runtime_error', message: 'client_capabilities_update_unsupported'},
            }),
          );
          return;
        }
        if (method === 'agentSession.history') {
          const hasCaps =
            Array.isArray(receivedAuthPayload?.clientCapabilities) &&
            (receivedAuthPayload?.clientCapabilities as string[]).includes(
              'agent-session.structured.claude.v1',
            );
          if (!hasCaps) {
            ws.send(
              encrypt({
                id,
                ok: false,
                error: {code: 'runtime_error', message: 'structured_agent_session_unsupported'},
              }),
            );
            return;
          }
          const reqParams = (msg.params ?? {}) as {sessionId?: string};
          if (reqParams.sessionId === 'sess-turn2-noreply') {
            ws.send(
              encrypt({
                id,
                ok: true,
                result: {
                  page: {
                    sessionId: 'sess-turn2-noreply',
                    fence: 4,
                    working: false,
                    hasOlder: false,
                    items: [
                      {
                        itemId: 'prev-a',
                        body: {
                          kind: 'message',
                          role: 'assistant',
                          blocks: [{type: 'text', text: '前回の返信です。'}],
                        },
                      },
                      {
                        itemId: 'mail-u',
                        body: {
                          kind: 'message',
                          role: 'user',
                          blocks: [{type: 'text', text: '──── From: Worker ────\nSubject: status'}],
                        },
                      },
                      {
                        itemId: 'step-t',
                        body: {kind: 'tool-call', name: 'Bash', input: {command: 'git status'}},
                      },
                      {
                        itemId: 'silent-a',
                        body: {
                          kind: 'message',
                          role: 'assistant',
                          blocks: [{type: 'text', text: 'NO_REPLY'}],
                        },
                      },
                    ],
                  },
                },
              }),
            );
            return;
          }
          if (reqParams.sessionId === 'sess-replied') {
            ws.send(
              encrypt({
                id,
                ok: true,
                result: {
                  page: {
                    sessionId: 'sess-replied',
                    fence: 5,
                    working: false,
                    hasOlder: false,
                    items: [
                      {
                        itemId: 'rep-a',
                        body: {
                          kind: 'message',
                          role: 'assistant',
                          blocks: [{type: 'text', text: '修正が完了しました。'}],
                        },
                      },
                    ],
                  },
                },
              }),
            );
            return;
          }
          ws.send(
            encrypt({
              id,
              ok: true,
              result: {
                page: {
                  sessionId: 'sess-juno-1',
                  fence: 12,
                  working: true,
                  hasOlder: false,
                  items: [
                    {
                      itemId: 'u1',
                      body: {
                        kind: 'message',
                        role: 'user',
                        blocks: [{type: 'text', text: '進捗を図で見せて'}],
                      },
                    },
                    {
                      itemId: 'r1',
                      body: {
                        kind: 'message',
                        role: 'reasoning',
                        blocks: [{type: 'text', text: '直近のログを集計してHTML図を作成します。'}],
                      },
                    },
                    {
                      itemId: 't1',
                      body: {
                        kind: 'tool-call',
                        name: 'read_file',
                        input: {Path: '/workspace/docs/report.md'},
                      },
                    },
                    {
                      itemId: 'd1',
                      body: {
                        kind: 'diff',
                        path: '/workspace/src/chart.html',
                      },
                    },
                    {
                      itemId: 'a1',
                      body: {
                        kind: 'message',
                        role: 'assistant',
                        blocks: [
                          {
                            type: 'text',
                            text: '図を作成しました。\n\n::orca-visual{file="flow.html" title="処理フロー"}',
                          },
                        ],
                      },
                    },
                  ],
                  queuedMessages: [
                    {
                      messageId: 'qm-101',
                      position: 1,
                      state: 'waiting',
                      body: {
                        kind: 'message',
                        role: 'user',
                        blocks: [{type: 'text', text: '続けて来週の予定も追加して'}],
                      },
                    },
                  ],
                },
              },
            }),
          );
          return;
        }
        if (method === 'agentSession.readVisual') {
          ws.send(
            encrypt({
              id,
              ok: true,
              result: {
                ok: true,
                html: '<div><h2>フロー図</h2><img src="shot.png" alt="flow" /></div>',
              },
            }),
          );
          return;
        }
        if (method === 'agentSession.readVisualImage') {
          ws.send(
            encrypt({
              id,
              ok: true,
              result: {
                ok: true,
                mimeType: 'image/png',
                sizeBytes: tinyPng.length,
                offset: 0,
                base64: tinyPng.toString('base64'),
              },
            }),
          );
          return;
        }
        if (method === 'bots.list') {
          ws.send(
            encrypt({
              id,
              ok: true,
              result: {bots: [{id: 'bot-juno', name: 'Juno', agent: 'claude'}]},
            }),
          );
          return;
        }
        if (method === 'bots.chatTree') {
          ws.send(
            encrypt({
              id,
              ok: true,
              result: {
                chats: [
                  {
                    chatId: 'sess-steps-only',
                    title: '作業ステップ中スレッド',
                    origin: 'side',
                    tab: true,
                    live: 'replying',
                    unread: true,
                    closed: false,
                    lastActiveAt: 2000,
                    preview: '原因を調べて',
                  },
                  {
                    chatId: 'sess-noreply',
                    title: '無言完了スレッド',
                    origin: 'side',
                    tab: true,
                    live: 'idle',
                    unread: true,
                    closed: false,
                    lastActiveAt: 1900,
                    preview: 'NO_REPLY',
                  },
                  {
                    chatId: 'sess-turn2-noreply',
                    title: '2巡目作業のみスレッド',
                    origin: 'side',
                    tab: true,
                    live: 'idle',
                    unread: true,
                    closed: false,
                    lastActiveAt: 1850,
                    preview: '前回の返信です。',
                  },
                  {
                    chatId: 'sess-replied',
                    title: '返信完了スレッド',
                    origin: 'side',
                    tab: true,
                    live: 'idle',
                    unread: true,
                    closed: false,
                    lastActiveAt: 1800,
                    preview: '修正が完了しました。',
                  },
                ],
              },
            }),
          );
          return;
        }
        if (method === 'bots.chats') {
          ws.send(
            encrypt({
              id,
              ok: true,
              result: {
                chats: [
                  {
                    id: 'sess-steps-only',
                    title: '作業ステップ中スレッド',
                    lastActivityAt: 2000,
                    lastAsked: '原因を調べて',
                    lastSaid: null,
                    home: false,
                    closed: false,
                  },
                  {
                    id: 'sess-noreply',
                    title: '無言完了スレッド',
                    lastActivityAt: 1900,
                    lastAsked: '状況確認',
                    lastSaid: 'NO_REPLY',
                    home: false,
                    closed: false,
                  },
                  {
                    id: 'sess-turn2-noreply',
                    title: '2巡目作業のみスレッド',
                    lastActivityAt: 1850,
                    lastAsked: '──── From: Worker ────',
                    lastSaid: '前回の返信です。',
                    home: false,
                    closed: false,
                  },
                  {
                    id: 'sess-replied',
                    title: '返信完了スレッド',
                    lastActivityAt: 1800,
                    lastAsked: '直して',
                    lastSaid: '修正が完了しました。',
                    home: false,
                    closed: false,
                  },
                ],
              },
            }),
          );
          return;
        }
        if (method === 'bots.chats.seen') {
          const params = (msg.params ?? {}) as {sessionIds?: string[]};
          seenSessionBatches.push(Array.isArray(params.sessionIds) ? params.sessionIds : []);
          ws.send(encrypt({id, ok: true, result: {ok: true}}));
          return;
        }
        ws.send(encrypt({id, ok: true, result: {}}));
      });
    });

    const stateDir = mkdtempSync(join(tmpdir(), 'orca-remote-queue-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-remote-queue-dist-'));
    tempDirs.push(stateDir, distDir);
    writeFileSync(join(distDir, 'index.html'), '<!doctype html>');
    const pairingPath = join(stateDir, 'pairing.json');
    const envsPath = join(stateDir, 'envs.json');
    const offer = {
      endpoint: `ws://127.0.0.1:${wsPort}`,
      publicKeyB64: Buffer.from(serverKeys.publicKey).toString('base64'),
      deviceToken: 'tok-remote',
    };
    writeFileSync(pairingPath, JSON.stringify(offer));
    writeFileSync(
      envsPath,
      JSON.stringify({
        environments: [{name: 'work-laptop', endpoints: [{id: 'ep-remote', kind: 'websocket', ...offer}]}],
      }),
    );

    const multi = new OrcaMultiHostClient({
      pairingFilePath: pairingPath,
      environmentsFilePath: envsPath,
    });
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: multi,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as {port: number}).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      const threadRes = await fetch(`${base}/api/chats/sess-juno-1?host=work-laptop`);
      expect(threadRes.status).toBe(200);
      const threadJson = (await threadRes.json()) as {
        ok: boolean;
        working: boolean;
        entries: Array<{
          id: string;
          kind: string;
          role?: string;
          queued?: boolean;
          text?: string;
          count?: number;
          steps?: Array<{kind: string; label: string; detail: string}>;
        }>;
      };
      expect(threadJson.ok).toBe(true);
      expect(threadJson.working).toBe(true);

      const actEntry = threadJson.entries.find((e) => e.kind === 'activity');
      expect(actEntry?.count).toBe(3);
      expect(actEntry?.steps).toEqual([
        {kind: 'thought',         label: 'Thinking', detail: '直近のログを集計してHTML図を作成します。'},
        {kind: 'tool', label: 'read_file', detail: 'report.md'},
        {kind: 'diff', label: 'diff', detail: 'chart.html'},
      ]);

      const queuedEntry = threadJson.entries.find((e) => e.queued === true);
      expect(queuedEntry).toMatchObject({
        kind: 'message',
        role: 'user',
        queued: true,
        text: '続けて来週の予定も追加して',
      });

      const visFrameRes = await fetch(
        `${base}/api/chats/sess-juno-1/visual/frame?host=work-laptop&file=flow.html&mode=dark`,
      );
      expect(visFrameRes.status).toBe(200);
      const visHtml = await visFrameRes.text();
      expect(visHtml).toContain(`data:image/png;base64,${tinyPng.toString('base64')}`);

      const chatsRes = await fetch(`${base}/api/chats?fresh=1`);
      expect(chatsRes.status).toBe(200);
      const chatsJson = (await chatsRes.json()) as {
        groups: Array<{
          hostId: string;
          unreadCount: number;
          subChats: Array<{sessionId: string; unread: boolean}>;
        }>;
      };
      const remoteGroup = chatsJson.groups.find((g) => g.hostId === 'work-laptop');
      expect(remoteGroup).toBeTruthy();
      expect(
        remoteGroup!.subChats.find((s) => s.sessionId === 'sess-steps-only')?.unread,
      ).toBe(false);
      expect(
        remoteGroup!.subChats.find((s) => s.sessionId === 'sess-noreply')?.unread,
      ).toBe(false);
      expect(
        remoteGroup!.subChats.find((s) => s.sessionId === 'sess-turn2-noreply')?.unread,
      ).toBe(false);
      expect(
        remoteGroup!.subChats.find((s) => s.sessionId === 'sess-replied')?.unread,
      ).toBe(true);
      expect(remoteGroup!.unreadCount).toBe(1);

      const seenRes = await fetch(`${base}/api/chats/sess-replied/seen`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:9900',
        },
        body: JSON.stringify({hostId: 'work-laptop', orcaBotId: 'bot-juno'}),
      });
      expect(seenRes.status).toBe(200);
      expect(seenSessionBatches).toEqual([['sess-replied']]);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    }
  });
});

describe('Image attachments in Needs You replies', () => {
  const walkFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) out.push(...walkFiles(full));
      else out.push(full);
    }
    return out;
  };

  const makeFakeUploadRelay = () => {
    const uploads = new Map<
      string,
      {name: string; expected: number; chunks: Array<{offset: number; data: Buffer}>}
    >();
    let seq = 0;
    return {
      uploads,
      start: (name: string, byteLength: number) => {
        const id = `up-${++seq}`;
        uploads.set(id, {name, expected: byteLength, chunks: []});
        return id;
      },
      append: (params: Record<string, unknown>) => {
        const up = uploads.get(String(params.uploadId));
        if (!up) throw new Error('unknown uploadId');
        const offset = Number(params.offset);
        const received = up.chunks.reduce((total, chunk) => total + chunk.data.length, 0);
        expect(offset).toBe(received);
        up.chunks.push({
          offset,
          data: Buffer.from(String(params.contentBase64), 'base64'),
        });
      },
      commit: (params: Record<string, unknown>, pathFor: (id: string, name: string) => string) => {
        const id = String(params.uploadId);
        const up = uploads.get(id);
        if (!up) throw new Error('unknown uploadId');
        const joined = Buffer.concat(up.chunks.map((chunk) => chunk.data));
        expect(joined.byteLength).toBe(up.expected);
        return {
          path: pathFor(id, up.name),
          name: up.name,
          byteLength: joined.byteLength,
        };
      },
    };
  };

  it('checks host capabilities for image replies, stores attachments, and sends them as images including 1 MB images', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-answer-att-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-answer-att-dist-'));
    tempDirs.push(stateDir, distDir);
    const pairingPath = join(stateDir, 'pairing.json');
    writeFileSync(
      pairingPath,
      JSON.stringify({
        endpoint: 'ws://127.0.0.1:19996',
        publicKeyB64: 'AA==',
        deviceToken: 'tok-answer',
      }),
    );

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const marker = 'IMAGE-CONTENT-MARKER-7f3a91';
    const largeImage = Buffer.concat([pngHeader, Buffer.from(marker, 'ascii'), Buffer.alloc(300_000, 0xab)]);
    const largeImageB64 = largeImage.toString('base64');
    const smallImage = Buffer.concat([pngHeader, Buffer.from('small-image', 'ascii')]);

    const relay = makeFakeUploadRelay();
    const methods: string[] = [];
    const uploadStarts: Array<Record<string, unknown>> = [];
    const commentCalls: Array<Record<string, unknown>> = [];

    const multi = new OrcaMultiHostClient({
      pairingFilePath: pairingPath,
      createHostClient: (hostCfg: {hostId: string; hostName: string; isLocal: boolean}) => {
        const c = new OrcaPairedRpcClient('/unused', {...hostCfg, botsRootDir: join(stateDir, 'nobots')});
        (c as unknown as {
          withSession: (
            fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>,
          ) => Promise<unknown>;
        }).withSession = async (fn) =>
          fn(async (method, params) => {
            methods.push(method);
            if (method === 'status.get') {
              return {
                ok: true,
                result: {
                  capabilities: [
                    'bots.item-comment-attachments.v1',
                    'bots.item-attachment-staging.v1',
                  ],
                },
              };
            }
            if (method === 'agentSessionAttachment.uploadStart') {
              uploadStarts.push({...params});
              const uploadId = relay.start(String(params.name), Number(params.byteLength));
              return {ok: true, result: {uploadId}};
            }
            if (method === 'agentSessionAttachment.uploadAppend') {
              relay.append(params);
              return {ok: true, result: {}};
            }
            if (method === 'agentSessionAttachment.uploadCommit') {
              return {
                ok: true,
                result: relay.commit(params, (id, name) => `/orca-attach/${id}/${name}`),
              };
            }
            if (method === 'bots.items.owner.comment') {
              commentCalls.push({...params});
              return {ok: true, result: {eventId: `e90${commentCalls.length}`}};
            }
            throw new Error(`unexpected ${method}`);
          });
        return c;
      },
    });

    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:8990',
      checkAccess: async () => ({admitted: true, device: {name: 'test-device', os: 'android'}}),
      rpcClient: multi,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;
    const postAnswer = (body: Record<string, unknown>) =>
      fetch(`${base}/api/items/uid-atlas-23/answer`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:8990',
        },
        body: JSON.stringify({
          hostId: 'local',
          orcaBotId: 'bot-atlas',
          itemNumber: 23,
          questionId: 'e23',
          ...body,
        }),
      });

    try {
      const tooMany = await postAnswer({
        text: 'x',
        attachments: Array.from({length: 9}, (_, i) => ({
          name: `shot-${i}.png`,
          mimeType: 'image/png',
          contentBase64: smallImage.toString('base64'),
        })),
      });
      expect(tooMany.status).toBe(400);
      const empty = await postAnswer({text: ''});
      expect(empty.status).toBe(400);
      expect(methods).toEqual([]);

      const imageOnly = await postAnswer({
        text: '',
        requestId: 'req-att-1',
        attachments: [
          {
            name: 'screen shot.png',
            mimeType: 'image/png',
            contentBase64: largeImageB64,
          },
        ],
      });
      expect(imageOnly.status).toBe(200);
      expect(await imageOnly.json()).toEqual({ok: true, eventId: 'e901'});
      expect(methods.slice(0, 2)).toEqual(['status.get', 'agentSessionAttachment.uploadStart']);
      expect(uploadStarts[0]).toEqual({
        item: '23',
        name: 'screen shot.png',
        byteLength: largeImage.byteLength,
      });
      expect(relay.uploads.get('up-1')?.chunks.length).toBe(2);
      expect(commentCalls[0]).toEqual({
        botId: 'bot-atlas',
        item: '23',
        text: '',
        requestId: 'req-att-1',
        questionId: 'e23',
        images: ['/orca-attach/up-1/screen shot.png'],
      });

      const withText = await postAnswer({
        text: 'ここを直して',
        requestId: 'req-att-2',
        attachments: [
          {
            name: 'small.png',
            mimeType: 'image/png',
            contentBase64: smallImage.toString('base64'),
          },
        ],
      });
      expect(withText.status).toBe(200);
      expect(uploadStarts[1]).toMatchObject({item: '23', name: 'small.png'});
      expect(commentCalls[1]).toEqual({
        botId: 'bot-atlas',
        item: '23',
        text: 'ここを直して',
        requestId: 'req-att-2',
        questionId: 'e23',
        images: ['/orca-attach/up-2/small.png'],
      });

      for (const file of walkFiles(stateDir)) {
        const content = readFileSync(file).toString('utf8');
        expect(content).not.toContain(marker);
        expect(content).not.toContain(largeImageB64);
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('stores images as chat attachments and adds @path to the reply text when the host cannot take images', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-answer-legacy-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-answer-legacy-dist-'));
    tempDirs.push(stateDir, distDir);
    const pairingPath = join(stateDir, 'pairing.json');
    writeFileSync(
      pairingPath,
      JSON.stringify({
        endpoint: 'ws://127.0.0.1:19997',
        publicKeyB64: 'AA==',
        deviceToken: 'tok-legacy',
      }),
    );

    const image = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x7e, 0x11]);
    const relay = makeFakeUploadRelay();
    const uploadStarts: Array<Record<string, unknown>> = [];
    const commentCalls: Array<Record<string, unknown>> = [];
    let showCalls = 0;

    const multi = new OrcaMultiHostClient({
      pairingFilePath: pairingPath,
      createHostClient: (hostCfg: {hostId: string; hostName: string; isLocal: boolean}) => {
        const c = new OrcaPairedRpcClient('/unused', {...hostCfg, botsRootDir: join(stateDir, 'nobots')});
        (c as unknown as {
          withSession: (
            fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>,
          ) => Promise<unknown>;
        }).withSession = async (fn) =>
          fn(async (method, params) => {
            if (method === 'status.get') {
              return {ok: true, result: {capabilities: ['bots.items.v1']}};
            }
            if (method === 'bots.items.owner.show') {
              showCalls += 1;
              return {ok: true, result: {item: {uid: 'uid-atlas-23', chat: {id: 'sess-item-23'}}}};
            }
            if (method === 'agentSessionAttachment.uploadStart') {
              uploadStarts.push({...params});
              const uploadId = relay.start(String(params.name), Number(params.byteLength));
              return {ok: true, result: {uploadId}};
            }
            if (method === 'agentSessionAttachment.uploadAppend') {
              relay.append(params);
              return {ok: true, result: {}};
            }
            if (method === 'agentSessionAttachment.uploadCommit') {
              return {
                ok: true,
                result: relay.commit(params, (id, name) =>
                  id === 'up-1'
                    ? `/Users/example/Library/Application Support/orca/agent-session-attachments/${id}/${name}`
                    : `/orca-attach/${id}/${name}`,
                ),
              };
            }
            if (method === 'bots.items.owner.comment') {
              commentCalls.push({...params});
              return {ok: true, result: {eventId: `e91${commentCalls.length}`}};
            }
            throw new Error(`unexpected ${method}`);
          });
        return c;
      },
    });

    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:8990',
      checkAccess: async () => ({admitted: true, device: {name: 'test-device', os: 'android'}}),
      rpcClient: multi,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const res = await fetch(`${base}/api/items/uid-atlas-23/answer`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:8990',
        },
        body: JSON.stringify({
          hostId: 'local',
          orcaBotId: 'bot-atlas',
          itemNumber: 23,
          questionId: 'e23',
          text: 'ここを直して',
          requestId: 'req-legacy-1',
          attachments: [
            {name: 'shot 1.png', mimeType: 'image/png', contentBase64: image.toString('base64')},
          ],
        }),
      });
      expect(res.status).toBe(200);
      expect(uploadStarts[0]).toEqual({
        sessionId: 'sess-item-23',
        name: 'shot 1.png',
        byteLength: image.byteLength,
      });
      expect('item' in (uploadStarts[0] ?? {})).toBe(false);
      expect(commentCalls[0]).toMatchObject({
        botId: 'bot-atlas',
        item: '23',
        text: `ここを直して\n@"/Users/example/Library/Application Support/orca/agent-session-attachments/up-1/shot 1.png"`,
        requestId: 'req-legacy-1',
        questionId: 'e23',
      });
      expect('images' in (commentCalls[0] ?? {})).toBe(false);

      const imageOnly = await fetch(`${base}/api/items/uid-atlas-23/answer`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:8990',
        },
        body: JSON.stringify({
          hostId: 'local',
          orcaBotId: 'bot-atlas',
          itemNumber: 23,
          questionId: 'e23',
          text: '',
          requestId: 'req-legacy-2',
          attachments: [
            {name: 'only.png', mimeType: 'image/png', contentBase64: image.toString('base64')},
          ],
        }),
      });
      expect(imageOnly.status).toBe(200);
      expect(uploadStarts[1]).toMatchObject({sessionId: 'sess-item-23', name: 'only.png'});
      expect(commentCalls[1]).toMatchObject({
        text: '@/orca-attach/up-2/only.png',
        requestId: 'req-legacy-2',
      });
      expect('images' in (commentCalls[1] ?? {})).toBe(false);
      expect(showCalls).toBe(2);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('sends images attached to another machine item only to that machine and leaves no image or base64 on relay disk', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-answer-remote-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-answer-remote-dist-'));
    tempDirs.push(stateDir, distDir);
    const pairingPath = join(stateDir, 'pairing.json');
    const environmentsPath = join(stateDir, 'orca-environments.json');
    writeFileSync(
      pairingPath,
      JSON.stringify({
        endpoint: 'ws://127.0.0.1:19998',
        publicKeyB64: 'AA==',
        deviceToken: 'tok-local',
      }),
    );
    writeFileSync(
      environmentsPath,
      JSON.stringify({
        version: 1,
        environments: [
          {
            id: 'env-work',
            name: 'work-laptop',
            endpoints: [
              {
                id: 'ep-work',
                kind: 'websocket',
                endpoint: 'ws://127.0.0.1:19999',
                publicKeyB64: 'BB==',
                deviceToken: 'tok-work',
              },
            ],
          },
        ],
      }),
    );

    const marker = 'REMOTE-ONLY-IMAGE-MARKER-7f3a91';
    const image = Buffer.from(marker, 'ascii');
    const imageB64 = image.toString('base64');
    const relay = makeFakeUploadRelay();
    const localMethods: string[] = [];
    const remoteMethods: string[] = [];
    const remoteComments: Array<Record<string, unknown>> = [];

    const multi = new OrcaMultiHostClient({
      pairingFilePath: pairingPath,
      environmentsFilePath: environmentsPath,
      createHostClient: (hostCfg: {hostId: string; hostName: string; isLocal: boolean}) => {
        const c = new OrcaPairedRpcClient('/unused', {...hostCfg, botsRootDir: join(stateDir, 'nobots')});
        (c as unknown as {
          withSession: (
            fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>,
          ) => Promise<unknown>;
        }).withSession = async (fn) =>
          fn(async (method, params) => {
            if (hostCfg.isLocal) {
              localMethods.push(method);
              throw new Error(`local host must not be called: ${method}`);
            }
            remoteMethods.push(method);
            if (method === 'status.get') {
              return {
                ok: true,
                result: {
                  capabilities: [
                    'bots.item-comment-attachments.v1',
                    'bots.item-attachment-staging.v1',
                  ],
                },
              };
            }
            if (method === 'agentSessionAttachment.uploadStart') {
              const uploadId = relay.start(String(params.name), Number(params.byteLength));
              return {ok: true, result: {uploadId}};
            }
            if (method === 'agentSessionAttachment.uploadAppend') {
              relay.append(params);
              return {ok: true, result: {}};
            }
            if (method === 'agentSessionAttachment.uploadCommit') {
              return {
                ok: true,
                result: relay.commit(params, (id, name) => `/orca-attach/${id}/${name}`),
              };
            }
            if (method === 'bots.items.owner.comment') {
              remoteComments.push({...params});
              return {ok: true, result: {eventId: 'e92'}};
            }
            throw new Error(`unexpected remote ${method}`);
          });
        return c;
      },
    });

    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:8990',
      checkAccess: async () => ({admitted: true, device: {name: 'test-device', os: 'android'}}),
      rpcClient: multi,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const res = await fetch(`${base}/api/items/uid-scout-5/answer`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://inbox.example.ts.net:8990',
        },
        body: JSON.stringify({
          hostId: 'work-laptop',
          orcaBotId: 'bot-scout',
          itemNumber: 5,
          questionId: 'e5',
          text: '',
          requestId: 'req-remote-1',
          attachments: [{name: 'remote.png', mimeType: 'image/png', contentBase64: imageB64}],
        }),
      });
      expect(res.status).toBe(200);
      expect(localMethods).toEqual([]);
      expect(remoteMethods).toEqual([
        'status.get',
        'agentSessionAttachment.uploadStart',
        'agentSessionAttachment.uploadAppend',
        'agentSessionAttachment.uploadCommit',
        'bots.items.owner.comment',
      ]);
      expect(remoteComments[0]).toEqual({
        botId: 'bot-scout',
        item: '5',
        text: '',
        requestId: 'req-remote-1',
        questionId: 'e5',
        images: ['/orca-attach/up-1/remote.png'],
      });

      for (const file of walkFiles(stateDir)) {
        const content = readFileSync(file).toString('utf8');
        expect(content).not.toContain(marker);
        expect(content).not.toContain(imageB64);
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('File attachments in Needs You items', () => {
  const makeFakeInboxClient = ({
    hostId = 'local',
    isLocal = true,
    attachmentsRootDir,
    items,
    bots = [{id: 'bot-atlas', name: 'Atlas'}],
  }: {
    hostId?: string;
    isLocal?: boolean;
    attachmentsRootDir?: string;
    items: Array<Record<string, unknown>>;
    bots?: Array<Record<string, unknown>>;
  }) => {
    const client = new OrcaPairedRpcClient('/unused', {
      hostId,
      isLocal,
      ...(attachmentsRootDir ? {attachmentsRootDir} : {}),
    });
    (client as unknown as {
      withSession: (
        fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>,
      ) => Promise<unknown>;
    }).withSession = async (fn) =>
      fn(async (method) => {
        if (method === 'bots.list') return {ok: true, result: {bots}};
        if (method === 'bots.items.owner.list') return {ok: true, result: {items}};
        if (method === 'runtime.clientCapabilities.update') return {ok: true, result: {}};
        throw new Error(`unexpected ${method}`);
      });
    return client;
  };

  it('lists referenced files, strips raw attachment paths from the body, serves PDF inline and other files as attachments, and rejects unsafe or unreferenced files', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-item-files-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-item-files-dist-'));
    const homeDir = mkdtempSync(join(tmpdir(), 'orca-item-files-home-'));
    const outsideDir = mkdtempSync(join(tmpdir(), 'orca-item-files-outside-'));
    tempDirs.push(stateDir, distDir, homeDir, outsideDir);
    const root = join(homeDir, '.config', 'orca', 'agent-session-attachments');
    const uploadId = '11111111-1111-4111-8111-111111111111';
    const uploadDir = join(root, uploadId);
    mkdirSync(uploadDir, {recursive: true});

    const pdfBytes = Buffer.from('%PDF-1.4\nlocal-plan\n', 'utf8');
    const jpPdfBytes = Buffer.from('%PDF-1.4\nlocal-jp\n', 'utf8');
    const htmlBytes = Buffer.from('<!doctype html><script>alert(1)</script>', 'utf8');
    const planPath = join(uploadDir, 'plan.pdf');
    const jpPath = join(uploadDir, '計画.pdf');
    const htmlPath = join(uploadDir, 'page.html');
    const missingPath = join(uploadDir, 'gone.pdf');
    writeFileSync(planPath, pdfBytes);
    writeFileSync(jpPath, jpPdfBytes);
    writeFileSync(htmlPath, htmlBytes);

    const outsidePdf = join(outsideDir, 'secret.pdf');
    writeFileSync(outsidePdf, 'SECRET-OUTSIDE');
    const symlinkPath = join(uploadDir, 'leak.pdf');
    symlinkSync(outsidePdf, symlinkPath);
    const outsideStore = join(
      outsideDir,
      'agent-session-attachments',
      uploadId,
      'outside-store.pdf',
    );
    mkdirSync(join(outsideDir, 'agent-session-attachments', uploadId), {recursive: true});
    writeFileSync(outsideStore, 'OUTSIDE-STORE');
    const traversalPath = `${uploadDir}/../../../../etc/hosts`;
    const unreferencedPath = join(uploadDir, 'unreferenced.pdf');
    writeFileSync(unreferencedPath, 'UNREFERENCED');

    const imageBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x4f]);
    const imagePath = join(outsideDir, 'shot.png');
    writeFileSync(imagePath, imageBytes);

    const questionText = [
      '確認してください。',
      '',
      `@${planPath}`,
      `@${jpPath}`,
      `@"${htmlPath}"`,
      `@${missingPath}`,
      `@${symlinkPath}`,
      `@${traversalPath}`,
      `@${outsideStore}`,
      '',
      'どちらにしますか？',
    ].join('\n');

    const rawItem = {
      uid: 'uid-local-files',
      number: 51,
      title: '添付の確認',
      status: 'needs_you',
      question: {
        eventId: 'e51',
        text: questionText,
        gist: `確認してください。 @${planPath}`,
        images: [{path: imagePath, name: 'shot.png'}],
        decisions: [{question: 'どうしますか？', replies: [{label: '進める'}]}],
      },
    };

    const client = makeFakeInboxClient({
      attachmentsRootDir: root,
      items: [rawItem],
    });
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: client as never,
      attachmentsRootDir: root,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const inbox = await (await fetch(`${base}/api/inbox`)).json();
      const item = inbox.items.find((entry: {uid: string}) => entry.uid === 'uid-local-files');
      expect(item.fullContext).toContain('確認してください。');
      expect(item.fullContext).toContain('どちらにしますか？');
      expect(item.fullContext).not.toContain('agent-session-attachments');
      expect(item.summary).toBe('確認してください。');
      expect(item.summary).not.toContain('agent-session-attachments');
      expect(item.question).not.toContain('agent-session-attachments');
      expect(item.images).toEqual([
        {name: 'shot.png', url: './api/items/uid-local-files/images/0'},
      ]);
      expect(item.files).toEqual([
        {
          name: 'plan.pdf',
          size: pdfBytes.length,
          url: './api/items/uid-local-files/files/0',
        },
        {
          name: '計画.pdf',
          size: jpPdfBytes.length,
          url: './api/items/uid-local-files/files/1',
        },
        {
          name: 'page.html',
          size: htmlBytes.length,
          url: './api/items/uid-local-files/files/2',
        },
        {name: 'gone.pdf', missing: true},
      ]);

      const imgRes = await fetch(`${base}/api/items/uid-local-files/images/0`);
      expect(imgRes.status).toBe(200);
      expect(imgRes.headers.get('content-type')).toBe('image/png');
      expect(Buffer.from(await imgRes.arrayBuffer())).toEqual(imageBytes);

      const pdfRes = await fetch(`${base}/api/items/uid-local-files/files/0`);
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers.get('content-type')).toBe('application/pdf');
      expect(pdfRes.headers.get('content-disposition')).toMatch(/^inline;.*filename\*=UTF-8''plan\.pdf/);
      expect(pdfRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(Buffer.from(await pdfRes.arrayBuffer())).toEqual(pdfBytes);

      const jpRes = await fetch(`${base}/api/items/uid-local-files/files/1`);
      expect(jpRes.status).toBe(200);
      expect(jpRes.headers.get('content-type')).toBe('application/pdf');
      expect(jpRes.headers.get('content-disposition')).toContain(
        `filename*=UTF-8''%E8%A8%88%E7%94%BB.pdf`,
      );
      expect(jpRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(Buffer.from(await jpRes.arrayBuffer())).toEqual(jpPdfBytes);

      const htmlRes = await fetch(`${base}/api/items/uid-local-files/files/2`);
      expect(htmlRes.status).toBe(200);
      expect(htmlRes.headers.get('content-type')).not.toContain('html');
      expect(htmlRes.headers.get('content-disposition')).toMatch(/^attachment;/);
      expect(htmlRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(Buffer.from(await htmlRes.arrayBuffer())).toEqual(htmlBytes);

      expect((await fetch(`${base}/api/items/uid-local-files/files/3`)).status).toBe(404);
      expect((await fetch(`${base}/api/items/uid-local-files/files/4`)).status).toBe(404);
      expect((await fetch(`${base}/api/items/uid-other/files/0`)).status).toBe(404);
      const queryProbe = await fetch(
        `${base}/api/items/uid-local-files/files/0?path=${encodeURIComponent(outsidePdf)}`,
      );
      expect(Buffer.from(await queryProbe.arrayBuffer())).toEqual(pdfBytes);

      rmSync(planPath);
      const inboxAfter = await (await fetch(`${base}/api/inbox`)).json();
      const refreshed = inboxAfter.items.find(
        (entry: {uid: string}) => entry.uid === 'uid-local-files',
      );
      expect(refreshed.files).toEqual([
        {name: 'plan.pdf', missing: true},
        {
          name: '計画.pdf',
          size: jpPdfBytes.length,
          url: './api/items/uid-local-files/files/1',
        },
        {
          name: 'page.html',
          size: htmlBytes.length,
          url: './api/items/uid-local-files/files/2',
        },
        {name: 'gone.pdf', missing: true},
      ]);
      expect((await fetch(`${base}/api/items/uid-local-files/files/0`)).status).toBe(404);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('serves paired-host files through memory with no-store, marks unavailable or missing files, and keeps them out of disk and logs', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-item-files-remote-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-item-files-remote-dist-'));
    tempDirs.push(stateDir, distDir);
    const localPairPath = join(stateDir, 'pairing.json');
    const envsPath = join(stateDir, 'environments.json');
    writeFileSync(
      localPairPath,
      JSON.stringify({
        endpoint: 'ws://127.0.0.1:19981',
        publicKeyB64: 'AA==',
        deviceToken: 'tok-local-files',
      }),
    );
    writeFileSync(
      envsPath,
      JSON.stringify({
        version: 1,
        environments: [
          {
            id: 'env-work-files',
            name: 'work-laptop',
            endpoints: [
              {
                id: 'ep-work-files',
                kind: 'websocket',
                endpoint: 'ws://100.64.0.23:19982',
                publicKeyB64: 'BB==',
                deviceToken: 'tok-work-files',
              },
            ],
          },
        ],
      }),
    );

    const remoteRoot =
      '/Users/example/Library/Application Support/orca/agent-session-attachments/22222222-2222-4222-8222-222222222222';
    const planPath = `${remoteRoot}/remote-plan.pdf`;
    const htmlPath = `${remoteRoot}/remote-page.html`;
    const gonePath = `${remoteRoot}/gone.pdf`;
    const noRoutePath = `${remoteRoot}/no-route.pdf`;
    const unreferencedPath = `${remoteRoot}/unreferenced.pdf`;
    const marker = 'REMOTE-PDF-MARKER-95';
    const pdfBytes = Buffer.from(`%PDF-1.4\n${marker}\n`, 'utf8');
    const htmlBytes = Buffer.from('<!doctype html><script>alert(2)</script>', 'utf8');
    const remoteFiles: Record<string, Buffer> = {
      [planPath]: pdfBytes,
      [htmlPath]: htmlBytes,
    };
    const readCalls: Array<{path: string; offset: number; length: number}> = [];
    const remoteItems = [
      {
        uid: 'uid-remote-files',
        number: 88,
        title: '遠隔の添付',
        status: 'needs_you',
        question: {
          eventId: 'e88',
          text: [
            '遠隔の確認です。',
            '',
            `@${planPath}`,
            `@${htmlPath}`,
            `@${gonePath}`,
            `@${noRoutePath}`,
            '',
            'お願いします。',
          ].join('\n'),
          gist: `遠隔の確認です。 @${planPath}`,
          decisions: [{question: '進めますか？', replies: [{label: 'はい'}]}],
        },
      },
    ];

    const multi = new OrcaMultiHostClient({
      pairingFilePath: localPairPath,
      environmentsFilePath: envsPath,
      createHostClient: (hostCfg: {hostId: string; hostName: string; isLocal: boolean}) => {
        const client = new OrcaPairedRpcClient('/unused', {...hostCfg});
        (client as unknown as {
          withSession: (
            fn: (call: (m: string, p: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>,
          ) => Promise<unknown>;
        }).withSession = async (fn) =>
          fn(async (method, params) => {
            if (hostCfg.isLocal) throw new Error(`local host must not be called: ${method}`);
            if (method === 'bots.list') {
              return {ok: true, result: {bots: [{id: 'bot-atlas', name: 'Atlas'}]}};
            }
            if (method === 'bots.items.owner.list') {
              return {ok: true, result: {items: remoteItems}};
            }
            if (method === 'runtime.clientCapabilities.update') return {ok: true, result: {}};
            if (method === 'agentSessionAttachment.readTextChunk') {
              const path = String(params.path);
              const offset = Number(params.offset);
              const length = Number(params.length);
              readCalls.push({path, offset, length});
              if (path === gonePath) {
                return {ok: false, error: {message: 'ENOENT: no such file or directory'}};
              }
              if (path === noRoutePath) {
                return {ok: false, error: {message: 'unknown method'}};
              }
              const bytes = remoteFiles[path];
              if (!bytes) return {ok: false, error: {message: 'ENOENT: no such file or directory'}};
              const slice = bytes.subarray(offset, Math.min(bytes.length, offset + length));
              return {
                ok: true,
                result: {
                  size: bytes.length,
                  snapshot: 'a'.repeat(64),
                  contentBase64: slice.toString('base64'),
                  bytesRead: slice.length,
                  eof: offset + slice.length >= bytes.length,
                },
              };
            }
            throw new Error(`unexpected remote ${method}`);
          });
        return client;
      },
    });

    const logLines: string[] = [];
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: multi,
      log: (line: string) => logLines.push(line),
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const inbox = await (await fetch(`${base}/api/inbox`)).json();
      const item = inbox.items.find((entry: {uid: string}) => entry.uid === 'uid-remote-files');
      expect(item.hostId).toBe('work-laptop');
      expect(item.fullContext).not.toContain('agent-session-attachments');
      expect(item.fullContext).not.toContain(marker);
      expect(item.summary).not.toContain('agent-session-attachments');
      expect(item.files).toEqual([
        {
          name: 'remote-plan.pdf',
          size: pdfBytes.length,
          url: './api/items/uid-remote-files/files/0',
        },
        {
          name: 'remote-page.html',
          size: htmlBytes.length,
          url: './api/items/uid-remote-files/files/1',
        },
        {name: 'gone.pdf', missing: true},
        {name: 'no-route.pdf', unavailable: true},
      ]);
      expect(readCalls.some((call) => call.path === unreferencedPath)).toBe(false);

      const pdfRes = await fetch(`${base}/api/items/uid-remote-files/files/0`);
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers.get('content-type')).toBe('application/pdf');
      expect(pdfRes.headers.get('content-disposition')).toMatch(/^inline;.*filename\*=UTF-8''remote-plan\.pdf/);
      expect(pdfRes.headers.get('cache-control')).toBe('no-store');
      expect(pdfRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(Buffer.from(await pdfRes.arrayBuffer())).toEqual(pdfBytes);

      const htmlRes = await fetch(`${base}/api/items/uid-remote-files/files/1`);
      expect(htmlRes.status).toBe(200);
      expect(htmlRes.headers.get('content-type')).not.toContain('html');
      expect(htmlRes.headers.get('content-disposition')).toMatch(/^attachment;/);
      expect(htmlRes.headers.get('cache-control')).toBe('no-store');
      expect(htmlRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(Buffer.from(await htmlRes.arrayBuffer())).toEqual(htmlBytes);

      expect((await fetch(`${base}/api/items/uid-remote-files/files/2`)).status).toBe(404);
      expect((await fetch(`${base}/api/items/uid-remote-files/files/3`)).status).toBe(404);
      expect((await fetch(`${base}/api/items/uid-remote-files/files/4`)).status).toBe(404);

      for (const file of readdirSync(stateDir)) {
        const full = join(stateDir, file);
        if (statSync(full).isFile()) {
          const text = readFileSync(full).toString('utf8');
          expect(text).not.toContain(marker);
          expect(text).not.toContain(planPath);
        }
      }
      expect(logLines.join('\n')).not.toContain(marker);
      expect(logLines.join('\n')).not.toContain(planPath);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('Link extraction from Needs You items', () => {
  it('extracts URLs from body, waiting comments, comments, and questions without duplicates', () => {
    const links = extractItemLinks({
      uid: 'uid-desc-link',
      number: 7,
      title: '説明文のリンク',
      status: 'needs_you',
      description:
        '本文 https://example.com/body と [設計](https://linear.app/acme/issue/ABC-1)',
      waitingAsk: {text: '待ちコメント https://notion.so/page'},
      comments: [
        {text: '補足 https://example.com/body と https://github.com/acme/repo/pull/2'},
        '文字列コメント https://youtu.be/xyz',
      ],
      question: {
        eventId: 'e7',
        text: '',
        decisions: [
          {
            question: '質問 https://docs.google.com/document/d/1',
            replies: [{label: 'OK'}],
          },
        ],
      },
    });
    const urls = links.map((link) => link.url);
    expect(new Set(urls)).toEqual(
      new Set([
        'https://example.com/body',
        'https://linear.app/acme/issue/ABC-1',
        'https://notion.so/page',
        'https://github.com/acme/repo/pull/2',
        'https://youtu.be/xyz',
        'https://docs.google.com/document/d/1',
      ]),
    );
    expect(urls.filter((url) => url === 'https://example.com/body')).toHaveLength(1);
    expect(
      links.find((link) => link.url === 'https://linear.app/acme/issue/ABC-1')?.label,
    ).toBe('設計');
  });
});

describe('Web Push delay and retention safeguards', () => {
  const pushSubscription = (endpoint = 'https://fcm.googleapis.com/fcm/send/phone-a') => {
    const ecdh = createECDH('prime256v1');
    ecdh.generateKeys();
    return {
      endpoint,
      keys: {
        p256dh: ecdh.getPublicKey().toString('base64url'),
        auth: randomBytes(16).toString('base64url'),
      },
    };
  };

  const writePushSubscription = (stateDir: string) => {
    writeFileSync(
      join(stateDir, 'push-subscriptions.json'),
      JSON.stringify({subscriptions: [pushSubscription()]}),
    );
  };

  const startServer = async ({
    stateDir,
    distDir,
    fetchAllInbox,
    pushSender,
    submitAnswer,
    markItem,
  }: {
    stateDir: string;
    distDir: string;
    fetchAllInbox: () => Promise<unknown>;
    pushSender: (sub: unknown, payloadBytes: Buffer, options?: unknown) => Promise<string>;
    submitAnswer?: (args: Record<string, unknown>) => Promise<unknown>;
    markItem?: (args: Record<string, unknown>) => Promise<unknown>;
  }) => {
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:8990',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: {
        fetchAllInbox,
        submitAnswer: submitAnswer ?? (async () => ({eventId: 'e900'})),
        markItem: markItem ?? (async () => ({})),
      },
      pushSender,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    return {
      server,
      base: `http://127.0.0.1:${port}`,
      scan: () => (server as unknown as {scanPushOnce: () => Promise<void>}).scanPushOnce(),
      close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    };
  };

  const postJson = (base: string, path: string, body: unknown) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: {'content-type': 'application/json', origin: 'https://inbox.example.ts.net:8990'},
      body: JSON.stringify(body),
    });

  it('splits foreground and background pushes and sends a deterministic topic under 32 chars with TTL', async () => {
    const vapid = generateVapidKeyPair();
    const ecdh = createECDH('prime256v1');
    ecdh.generateKeys();
    const auth = randomBytes(16);
    const received: Record<string, unknown> = {};
    const pushEndpoint = createHttpServer((req, res) => {
      received.topic = req.headers.topic;
      received.ttl = req.headers.ttl;
      res.statusCode = 201;
      res.end();
    });
    await new Promise<void>((resolve) => pushEndpoint.listen(0, '127.0.0.1', () => resolve()));
    const addr = pushEndpoint.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    try {
      const topic = pushTopicForUid('uid-topic-1');
      expect(topic).toMatch(/^[A-Za-z0-9_-]{1,32}$/);
      expect(pushTopicForUid('uid-topic-1')).toBe(topic);
      expect(pushTopicForUid('uid-topic-2')).not.toBe(topic);

      const outcome = await sendWebPush(
        {
          endpoint: `http://127.0.0.1:${port}/push`,
          p256dh: ecdh.getPublicKey().toString('base64url'),
          auth: auth.toString('base64url'),
        },
        Buffer.from(JSON.stringify({tag: 'orca-bot-chat-uid-topic-1'}), 'utf8'),
        {
          privateKey: vapid.privateKey,
          publicKeyB64: vapid.publicKeyB64,
          allowHttp: true,
          topic,
          ttl: '300',
        },
      );
      expect(outcome).toBe('ok');
      expect(received.topic).toBe(topic);
      expect(received.ttl).toBe('300');
    } finally {
      await new Promise<void>((resolve) => pushEndpoint.close(() => resolve()));
    }
  });

  it('does not notify items answered or marked seen while scanOnce runs and records them as handled', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-push-race-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-dist-race-'));
    tempDirs.push(stateDir, distDir);
    writePushSubscription(stateDir);

    const existing = {
      uid: 'uid-existing',
      number: 1,
      botId: 'Atlas',
      orcaBotId: 'bot-atlas',
      hostId: 'local',
      questionId: 'e1',
      question: '既存の確認ですか？',
      status: 'needs_you',
    };
    const answered = {
      uid: 'uid-answer',
      number: 2,
      botId: 'Atlas',
      orcaBotId: 'bot-atlas',
      hostId: 'local',
      questionId: 'e2',
      question: '答えられる確認ですか？',
      status: 'needs_you',
    };
    const marked = {
      uid: 'uid-mark',
      number: 3,
      botId: 'Atlas',
      orcaBotId: 'bot-atlas',
      hostId: 'local',
      questionId: 'e3',
      question: '開いて見る確認ですか？',
      status: 'needs_you',
    };

    let items = [existing];
    let slowFetch = false;
    let releaseFetch: (() => void) | null = null;
    let notifySlowStarted: (() => void) | null = null;
    const slowStarted = new Promise<void>((resolve) => {
      notifySlowStarted = resolve;
    });
    const sent: Array<{payload: Record<string, unknown>; options?: unknown}> = [];

    const {base, scan, close} = await startServer({
      stateDir,
      distDir,
      fetchAllInbox: async () => {
        const snapshot = items;
        if (slowFetch) {
          notifySlowStarted?.();
          await new Promise<void>((resolve) => {
            releaseFetch = resolve;
          });
        }
        return {
          bots: {Atlas: {name: 'Atlas', hostId: 'local'}},
          items: snapshot,
          imagePathsByUid: new Map(),
        };
      },
      pushSender: async (_sub, payloadBytes, options) => {
        sent.push({payload: JSON.parse(payloadBytes.toString('utf8')), options});
        return 'ok';
      },
    });

    try {
      await scan();
      expect(sent).toHaveLength(0);

      items = [existing, answered, marked];
      slowFetch = true;
      const staleScan = scan();
      await slowStarted;

      const answerRes = await postJson(base, '/api/items/uid-answer/answer', {
        hostId: 'local',
        orcaBotId: 'bot-atlas',
        itemNumber: 2,
        questionId: 'e2',
        questionKey: 'local::uid-answer::e2',
        text: 'はい',
      });
      expect(answerRes.status).toBe(200);
      const markRes = await postJson(base, '/api/items/uid-mark/mark', {
        hostId: 'local',
        orcaBotId: 'bot-atlas',
        seen: 3,
        questionKey: 'local::uid-mark::e3',
      });
      expect(markRes.status).toBe(200);

      releaseFetch?.();
      slowFetch = false;
      await staleScan;
      expect(sent).toHaveLength(0);

      const notified = JSON.parse(
        readFileSync(join(stateDir, 'push-notified.json'), 'utf8'),
      ) as {keys: string[]};
      expect(notified.keys).toEqual(
        expect.arrayContaining(['local::uid-answer::e2', 'local::uid-mark::e3']),
      );

      await scan();
      expect(sent).toHaveLength(0);
    } finally {
      await close();
    }
  });

  it('does not re-notify items without questionId when othersEventNum changes and keeps old keys', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-push-key-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-dist-key-'));
    tempDirs.push(stateDir, distDir);
    writePushSubscription(stateDir);

    const question = '同じ質問のままです';
    const existing = {
      uid: 'uid-old',
      number: 10,
      botId: 'Atlas',
      orcaBotId: 'bot-atlas',
      hostId: 'local',
      questionId: '',
      othersEventNum: 123,
      question,
      status: 'needs_you',
    };
    const canonicalOldKey = `local::uid-old::${createHash('sha256')
      .update(question, 'utf8')
      .digest('hex')
      .slice(0, 16)}`;
    writeFileSync(
      join(stateDir, 'push-notified.json'),
      JSON.stringify({seeded: true, seededHosts: ['local'], keys: ['local::uid-old::123']}),
    );

    let items: Array<Record<string, unknown>> = [existing];
    const sent: Array<{payload: Record<string, unknown>; options?: {topic?: string}}> = [];

    const {scan, close} = await startServer({
      stateDir,
      distDir,
      fetchAllInbox: async () => ({
        bots: {Atlas: {name: 'Atlas', hostId: 'local'}},
        items,
        imagePathsByUid: new Map(),
      }),
      pushSender: async (_sub, payloadBytes, options) => {
        sent.push({
          payload: JSON.parse(payloadBytes.toString('utf8')),
          options: options as {topic?: string},
        });
        return 'ok';
      },
    });

    try {
      await scan();
      expect(sent).toHaveLength(0);
      let notified = JSON.parse(
        readFileSync(join(stateDir, 'push-notified.json'), 'utf8'),
      ) as {keys: string[]};
      expect(notified.keys).toContain(canonicalOldKey);

      items = [{...existing, othersEventNum: 456}];
      await scan();
      expect(sent).toHaveLength(0);

      const fresh = {
        uid: 'uid-new',
        number: 11,
        botId: 'Atlas',
        orcaBotId: 'bot-atlas',
        hostId: 'local',
        questionId: '',
        othersEventNum: 7,
        question: '新しい確認の本文です',
        status: 'needs_you',
      };
      items = [...items, fresh];
      await scan();
      expect(sent).toHaveLength(1);
      expect(sent[0].payload.tag).toBe('orca-bot-chat-uid-new');
      expect(sent[0].options?.topic).toBe(pushTopicForUid('uid-new'));

      items = [items[0]!, {...fresh, othersEventNum: 8}];
      await scan();
      expect(sent).toHaveLength(1);
      notified = JSON.parse(readFileSync(join(stateDir, 'push-notified.json'), 'utf8')) as {
        keys: string[];
      };
      expect(notified.keys).toContain(canonicalOldKey);
    } finally {
      await close();
    }
  });

  it('sends dismiss push for answered, deferred, or removed items and does not notify deferred or snoozed items', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-push-dismiss-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-dist-dismiss-'));
    tempDirs.push(stateDir, distDir);
    writePushSubscription(stateDir);
    writeFileSync(
      join(stateDir, 'push-notified.json'),
      JSON.stringify({seeded: true, seededHosts: ['local'], keys: []}),
    );

    const item = (uid: string, number: number, extra: Record<string, unknown> = {}) => ({
      uid,
      number,
      botId: 'Atlas',
      orcaBotId: 'bot-atlas',
      hostId: 'local',
      questionId: `e${number}`,
      question: `確認${number}の本文`,
      status: 'needs_you',
      ...extra,
    });

    let items: Array<Record<string, unknown>> = [];
    const sent: Array<{
      payload: Record<string, unknown>;
      options?: {topic?: string; ttl?: string};
    }> = [];

    const {base, scan, close} = await startServer({
      stateDir,
      distDir,
      fetchAllInbox: async () => ({
        bots: {Atlas: {name: 'Atlas', hostId: 'local'}},
        items,
        imagePathsByUid: new Map(),
      }),
      pushSender: async (_sub, payloadBytes, options) => {
        sent.push({
          payload: JSON.parse(payloadBytes.toString('utf8')),
          options: options as {topic?: string; ttl?: string},
        });
        return 'ok';
      },
    });

    const dismisses = () => sent.filter((entry) => entry.payload.type === 'dismiss');

    try {
      await scan();
      items = [item('uid-1', 1)];
      await scan();
      expect(sent).toHaveLength(1);
      expect(sent[0].payload).toMatchObject({
        tag: 'orca-bot-chat-uid-1',
        hostId: 'local',
        botId: 'Atlas',
      });
      expect(sent[0].options?.topic).toBe(pushTopicForUid('uid-1'));

      items = [...items, item('uid-2', 2), item('uid-4', 4)];
      await scan();
      expect(sent).toHaveLength(3);

      await postJson(base, '/api/items/uid-1/answer', {
        hostId: 'local',
        orcaBotId: 'bot-atlas',
        itemNumber: 1,
        questionId: 'e1',
        questionKey: 'local::uid-1::e1',
        text: 'はい',
      });
      expect(dismisses()).toHaveLength(1);
      expect(dismisses()[0]).toEqual({
        payload: {
          type: 'dismiss',
          tag: 'orca-bot-chat-uid-1',
          activeTags: ['orca-bot-chat-uid-2', 'orca-bot-chat-uid-4'],
        },
        options: {topic: pushTopicForUid('uid-1'), ttl: '300'},
      });

      await postJson(base, '/api/items/uid-2/later', {
        deferred: true,
        questionKey: 'local::uid-2::e2',
      });
      expect(dismisses()).toHaveLength(2);
      expect(dismisses()[1]).toMatchObject({
        payload: {
          type: 'dismiss',
          tag: 'orca-bot-chat-uid-2',
          activeTags: ['orca-bot-chat-uid-4'],
        },
        options: {topic: pushTopicForUid('uid-2'), ttl: '300'},
      });

      writeFileSync(
        join(stateDir, 'deferred.json'),
        JSON.stringify({items: {'uid-3': {questionKey: 'local::uid-3::e3'}}}),
      );
      items = [
        item('uid-3', 3),
        item('uid-4', 4),
        item('uid-5', 5, {snoozedUntil: Date.now() + 60_000}),
      ];
      await scan();
      expect(sent).toHaveLength(5);
      expect(dismisses()).toHaveLength(2);

      items = [item('uid-3', 3), item('uid-5', 5, {snoozedUntil: Date.now() + 60_000})];
      await scan();
      expect(dismisses()).toHaveLength(3);
      expect(dismisses()[2]).toMatchObject({
        payload: {type: 'dismiss', tag: 'orca-bot-chat-uid-4', activeTags: []},
        options: {topic: pushTopicForUid('uid-4'), ttl: '300'},
      });

      items = [
        ...items,
        item('uid-6', 6, {snoozedUntil: Date.now() - 60_000}),
      ];
      await scan();
      expect(sent).toHaveLength(7);
      expect(sent[6].payload.tag).toBe('orca-bot-chat-uid-6');
    } finally {
      await close();
    }
  });

  it('skips the initial seed for hosts with a failing bot and evicts active keys FIFO', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-push-seed-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-dist-seed-'));
    tempDirs.push(stateDir, distDir);
    writePushSubscription(stateDir);

    const first = {
      uid: 'uid-a',
      number: 1,
      botId: 'Atlas',
      orcaBotId: 'bot-atlas',
      hostId: 'local',
      questionId: 'e1',
      question: '最初の確認ですか？',
      status: 'needs_you',
    };
    let items: Array<Record<string, unknown>> = [first];
    let failedBots: string[] = ['Nova'];
    const sent: Array<{payload: Record<string, unknown>}> = [];

    const {scan, close} = await startServer({
      stateDir,
      distDir,
      fetchAllInbox: async () => ({
        bots: {
          Nova: {name: 'Nova', hostId: 'local'},
          Atlas: {name: 'Atlas', hostId: 'local'},
        },
        items,
        failedBots,
        offlineHosts: [],
        imagePathsByUid: new Map(),
      }),
      pushSender: async (_sub, payloadBytes) => {
        sent.push({payload: JSON.parse(payloadBytes.toString('utf8'))});
        return 'ok';
      },
    });

    try {
      await scan();
      expect(sent).toHaveLength(0);
      let notified = JSON.parse(
        readFileSync(join(stateDir, 'push-notified.json'), 'utf8'),
      ) as {seededHosts: string[]; keys: string[]};
      expect(notified.seededHosts).not.toContain('local');
      expect(notified.keys).toContain('local::uid-a::e1');

      failedBots = [];
      await scan();
      notified = JSON.parse(readFileSync(join(stateDir, 'push-notified.json'), 'utf8')) as {
        seededHosts: string[];
        keys: string[];
      };
      expect(notified.seededHosts).toContain('local');

      const activeKey = 'local::uid-a::e1';
      const fillers = Array.from({length: 499}, (_, index) => `local::filler-${index}::e0`);
      writeFileSync(
        join(stateDir, 'push-notified.json'),
        JSON.stringify({
          seeded: true,
          seededHosts: ['local'],
          keys: [activeKey, ...fillers],
          activeUids: [{uid: 'uid-a', hostId: 'local', botId: 'Atlas', key: activeKey}],
        }),
      );
      items = [
        first,
        {
          uid: 'uid-b',
          number: 2,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          hostId: 'local',
          questionId: 'e2',
          question: '次の確認ですか？',
          status: 'needs_you',
        },
      ];
      await scan();
      expect(sent).toHaveLength(1);
      notified = JSON.parse(readFileSync(join(stateDir, 'push-notified.json'), 'utf8')) as {
        keys: string[];
      };
      expect(notified.keys).toContain(activeKey);
      expect(notified.keys).toContain('local::uid-b::e2');
      expect(notified.keys.length).toBeLessThanOrEqual(500);
    } finally {
      await close();
    }
  });

  it('sends notification titles and test notifications per subscription language and switches after a language change', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-push-lang-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-dist-lang-'));
    tempDirs.push(stateDir, distDir);

    const ecdh = createECDH('prime256v1');
    ecdh.generateKeys();
    const keys = {
      p256dh: ecdh.getPublicKey().toString('base64url'),
      auth: randomBytes(16).toString('base64url'),
    };
    const jaEndpoint = 'https://fcm.googleapis.com/fcm/send/ja-phone';
    const enEndpoint = 'https://fcm.googleapis.com/fcm/send/en-phone';

    let items: Array<Record<string, unknown>> = [];
    const sent: Array<{endpoint: string; payload: Record<string, unknown>}> = [];
    const {base, scan, close} = await startServer({
      stateDir,
      distDir,
      fetchAllInbox: async () => ({
        bots: {Atlas: {name: 'Atlas', hostId: 'local'}},
        items,
        imagePathsByUid: new Map(),
      }),
      pushSender: async (sub, payloadBytes) => {
        sent.push({
          endpoint: (sub as {endpoint: string}).endpoint,
          payload: JSON.parse(payloadBytes.toString('utf8')) as Record<string, unknown>,
        });
        return 'ok';
      },
    });

    try {
      expect((await postJson(base, '/api/push/subscribe?lang=ja', {endpoint: jaEndpoint, keys})).status).toBe(
        200,
      );
      expect(
        (await postJson(base, '/api/push/subscribe?lang=en', {endpoint: enEndpoint, keys})).status,
      ).toBe(200);

      items = [
        {
          uid: 'uid-lang-1',
          number: 21,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          hostId: 'local',
          questionId: 'e21',
          question: 'Prepare the release?',
          status: 'needs_you',
        },
      ];
      await scan();
      const byEndpoint = new Map(sent.map((entry) => [entry.endpoint, entry.payload]));
      expect(byEndpoint.get(jaEndpoint)?.title).toBe('Atlas から返事待ち');
      expect(byEndpoint.get(enEndpoint)?.title).toBe('Atlas is waiting for your reply');
      expect(byEndpoint.get(enEndpoint)?.body).toBe('Prepare the release?');

      sent.length = 0;
      const testRes = await postJson(base, '/api/push/test?lang=en', {endpoint: enEndpoint});
      expect(testRes.status).toBe(200);
      expect(sent[0]?.payload).toMatchObject({
        title: 'Orca Bot Chat — Test notification',
        body: 'Notifications work. You will be notified here when a bot has a new question.',
      });
      sent.length = 0;
      await postJson(base, '/api/push/test?lang=ja', {endpoint: jaEndpoint});
      expect(sent[0]?.payload).toMatchObject({title: 'Orca Bot Chat — テスト通知'});

      const statusRes = await postJson(base, '/api/push/status?lang=en', {endpoint: jaEndpoint});
      expect(await statusRes.json()).toEqual({ok: true, subscribed: true});
      sent.length = 0;
      items = [
        ...items,
        {
          uid: 'uid-lang-2',
          number: 22,
          botId: 'Atlas',
          orcaBotId: 'bot-atlas',
          hostId: 'local',
          questionId: 'e22',
          question: 'Second check?',
          status: 'needs_you',
        },
      ];
      await scan();
      expect(sent.find((entry) => entry.endpoint === jaEndpoint)?.payload.title).toBe(
        'Atlas is waiting for your reply',
      );
    } finally {
      await close();
    }
  });
});

describe('Language of server error messages', () => {
  const startErrorServer = async (rpcClient: Record<string, unknown>) => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-errlang-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-errlang-dist-'));
    tempDirs.push(stateDir, distDir);
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: rpcClient as never,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    return {
      base: `http://127.0.0.1:${port}`,
      close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    };
  };

  it('localizes errors from Orca only when ?lang=ja is requested and ignores Accept-Language', async () => {
    const {base, close} = await startErrorServer({
      fetchAllInbox: async () => {
        throw new Error('Could not load the Needs You list from the bots');
      },
    });
    try {
      const viaQuery = (await (await fetch(`${base}/api/inbox?lang=en`)).json()) as {
        ok: boolean;
        error: string;
      };
      expect(viaQuery.ok).toBe(false);
      expect(viaQuery.error).toBe('Could not load the Needs You list from the bots');

      const viaHeader = (await (
        await fetch(`${base}/api/inbox`, {headers: {'accept-language': 'ja-JP,ja;q=0.9'}})
      ).json()) as {ok: boolean; error: string};
      expect(viaHeader.error).toBe('Could not load the Needs You list from the bots');

      const japanese = (await (await fetch(`${base}/api/inbox?lang=ja`)).json()) as {
        ok: boolean;
        error: string;
      };
      expect(japanese.error).toBe('全ボットの返事待ち一覧を取得できませんでした');
    } finally {
      await close();
    }
  });

  it('returns input and push errors in English and passes through messages from Orca', async () => {
    const {base, close} = await startErrorServer({
      fetchAllInbox: async () => ({bots: {}, items: []}),
      submitAnswer: async () => {
        throw new Error('Orca is offline');
      },
    });
    const post = (path: string, body: unknown) =>
      fetch(`${base}${path}`, {
        method: 'POST',
        headers: {'content-type': 'application/json', origin: 'https://inbox.example.ts.net:9900'},
        body: JSON.stringify(body),
      });
    try {
      const mark = (await (await post('/api/items/uid-1/mark?lang=en', {})).json()) as {
        error: string;
      };
      expect(mark.error).toBe('orcaBotId is missing');

      const subscribe = (await (
        await post('/api/push/subscribe?lang=en', {
          endpoint: 'https://evil.example/push',
          keys: {p256dh: 'x', auth: 'y'},
        })
      ).json()) as {error: string};
      expect(subscribe.error).toBe('Notification host is not allowed');

      const emptyAnswer = (await (
        await post('/api/items/uid-1/answer?lang=en', {
          orcaBotId: 'bot-atlas',
          itemNumber: 1,
          text: '',
        })
      ).json()) as {error: string};
      expect(emptyAnswer.error).toBe('The reply is empty');

      const remote = (await (
        await post('/api/items/uid-1/answer?lang=en', {
          orcaBotId: 'bot-atlas',
          itemNumber: 1,
          text: 'Yes',
        })
      ).json()) as {error: string};
      expect(remote.error).toBe('Orca is offline');

      const origin = await fetch(`${base}/api/push/status?lang=en`, {
        method: 'POST',
        headers: {'content-type': 'application/json', origin: 'https://evil.example'},
        body: '{}',
      });
      expect(((await origin.json()) as {error: string}).error).toBe('Invalid request origin');
    } finally {
      await close();
    }
  });

  it('defaults to English and localizes server errors only for ja', () => {
    expect(resolveLocale({})).toBe('en');
    expect(resolveLocale({lang: 'en'})).toBe('en');
    expect(resolveLocale({lang: 'ja'})).toBe('ja');
    expect(localizeServerError('en', 'The reply is empty')).toBe('The reply is empty');
    expect(localizeServerError('ja', 'The reply is empty')).toBe('送信内容が不足しています');
    expect(localizeServerError('ja', 'Orca is offline')).toBe('Orca is offline');
  });
});


describe('Failed write logging', () => {
  const startLogServer = async (
    rpcClient: Record<string, unknown>,
    log?: (line: string) => void,
  ) => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-writelog-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-writelog-dist-'));
    tempDirs.push(stateDir, distDir);
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: rpcClient as never,
      ...(log ? {log} : {}),
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    return {
      base: `http://127.0.0.1:${port}`,
      close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    };
  };

  const post = (base: string, path: string, body: unknown) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: {'content-type': 'application/json', origin: 'https://inbox.example.ts.net:9900'},
      body: JSON.stringify(body),
    });

  it('logs one line with only kind, host, and reason for failed mark and answer writes', async () => {
    const lines: string[] = [];
    const {base, close} = await startLogServer(
      {
        fetchAllInbox: async () => ({bots: {}, items: []}),
        hostKind: (_hostId: string, orcaBotId: string) =>
          orcaBotId === 'bot-remote' ? 'remote' : 'local',
        markItem: async ({uid}: {uid: string}) => {
          if (uid === 'uid-timeout') {
            const err = new Error('timed out marking private@example.com uid-timeout');
            err.code = 'ETIMEDOUT';
            throw err;
          }
          throw new Error('secret failure detail');
        },
        submitAnswer: async ({orcaBotId}: {orcaBotId: string}) => {
          if (orcaBotId === 'bot-remote') {
            const err = new Error('connect ECONNREFUSED 10.0.0.2:6791');
            err.code = 'ECONNREFUSED';
            throw err;
          }
          throw new Error('Orca rejected the write');
        },
      },
      (line) => lines.push(line),
    );
    try {
      const markRes = await post(base, '/api/items/uid-timeout/mark', {
        orcaBotId: 'bot-local',
        hostId: 'local',
        seen: 3,
      });
      expect(markRes.status).toBe(502);
      const answerRes = await post(base, '/api/items/uid-answer/answer', {
        orcaBotId: 'bot-remote',
        hostId: 'work-laptop',
        itemNumber: 7,
        text: 'secret reply body',
      });
      expect(answerRes.status).toBe(502);
      const rejectedRes = await post(base, '/api/items/uid-answer/answer', {
        orcaBotId: 'bot-local',
        hostId: 'local',
        itemNumber: 8,
        text: 'secret reply body',
      });
      expect(rejectedRes.status).toBe(502);
      const otherRes = await post(base, '/api/items/uid-other/mark', {
        orcaBotId: 'bot-local',
        hostId: 'local',
        seen: 4,
      });
      expect(otherRes.status).toBe(502);

      const parsed = lines.map((line) => {
        expect(line).toBe(line.trim());
        const value = JSON.parse(line) as Record<string, unknown>;
        expect(Object.keys(value).sort()).toEqual(['host', 'kind', 'reason']);
        return value;
      });
      expect(parsed).toEqual([
        {kind: 'mark', host: 'local', reason: 'timeout'},
        {kind: 'answer', host: 'remote', reason: 'unreachable'},
        {kind: 'answer', host: 'local', reason: 'rejected'},
        {kind: 'mark', host: 'local', reason: 'other'},
      ]);
      for (const line of lines) {
        for (const secret of [
          'uid-timeout',
          'uid-answer',
          'uid-other',
          'private@example.com',
          'secret reply body',
          'secret failure detail',
          'bot-local',
          'bot-remote',
          'work-laptop',
          'ECONNREFUSED',
          'Orca rejected',
          'timed out',
        ]) {
          expect(line).not.toContain(secret);
        }
      }
    } finally {
      await close();
    }
  });

  it('writes the failed write line to the server console log by default', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const {base, close} = await startLogServer({
      markItem: async () => {
        throw new Error('The Orca WebSocket connection timed out');
      },
    });
    try {
      const res = await post(base, '/api/items/uid-secret/mark', {
        orcaBotId: 'bot-secret',
        hostId: 'work-laptop',
        seen: 1,
      });
      expect(res.status).toBe(502);
      const logged = log.mock.calls.map((args) => String(args[0]));
      expect(logged).toContain('{"kind":"mark","host":"remote","reason":"timeout"}');
      expect(logged.join('\n')).not.toContain('uid-secret');
      expect(logged.join('\n')).not.toContain('bot-secret');
      expect(logged.join('\n')).not.toContain('work-laptop');
    } finally {
      await close();
      log.mockRestore();
    }
  });
});

describe('Chat thread operation submissions', () => {
  it('keeps clientMessageId and dispatch state from Orca history submissions', async () => {
    const client = new OrcaPairedRpcClient('/unused');
    const stub = client as unknown as {
      enableSessionCaps: () => Promise<void>;
      readActivityMarks: () => Promise<{acknowledgedAgentsByPaneKey: Record<string, number>}>;
      readHostCapabilities: () => Promise<string[]>;
      withSession: (
        fn: (
          call: (method: string, params: Record<string, unknown>) => Promise<unknown>,
        ) => Promise<unknown>,
      ) => Promise<unknown>;
    };
    stub.enableSessionCaps = async () => {};
    stub.readActivityMarks = async () => ({acknowledgedAgentsByPaneKey: {}});
    stub.readHostCapabilities = async () => [];
    stub.withSession = async (fn) =>
      fn(async (method, params) => {
        if (method !== 'agentSession.history') throw new Error(`unexpected ${method}`);
        if (params.direction === 'tail') {
          return {
            ok: true,
            result: {
              page: {
                sessionId: 'sess-sub',
                fence: 7,
                items: [],
                submissions: [
                  {
                    clientMessageId: '1720000000000-0123456789abcdef0123456789abcdef',
                    dispatchState: 'accepted',
                    providerItemId: 'p1',
                    payloadFingerprint: 'should-not-leak',
                  },
                ],
                hasOlder: false,
                window: {nextCursor: null},
                working: false,
              },
            },
          };
        }
        throw new Error('unexpected direction');
      });
    const thread = (await client.fetchChatThread({sessionId: 'sess-sub'})) as {
      submissions?: Array<Record<string, unknown>>;
    };
    expect(thread.submissions).toEqual([
      {
        clientMessageId: '1720000000000-0123456789abcdef0123456789abcdef',
        dispatchState: 'accepted',
        providerItemId: 'p1',
      },
    ]);
  });

  it('includes the thread submissions in the HTTP chat thread response', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-subs-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-subs-dist-'));
    tempDirs.push(stateDir, distDir);
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: {
        fetchChatThread: async () => ({
          sessionId: 'sess-sub',
          fence: 3,
          working: false,
          rawItems: [],
          queuedMessages: [],
          queuedMessageSendSupported: false,
          submissions: [
            {clientMessageId: 'id-authoritative', dispatchState: 'accepted', providerItemId: 'p-9'},
            {clientMessageId: 'id-pending', dispatchState: 'pending', providerItemId: null},
          ],
        }),
      } as never,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/chats/sess-sub`);
      const data = (await res.json()) as {ok: boolean; submissions?: unknown};
      expect(data.ok).toBe(true);
      expect(data.submissions).toEqual([
        {clientMessageId: 'id-authoritative', dispatchState: 'accepted', providerItemId: 'p-9'},
        {clientMessageId: 'id-pending', dispatchState: 'pending', providerItemId: null},
      ]);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('Visual frame height messages', () => {
  type FrameMessage = {__orcaVisualId?: string; height?: number};

  function runVisualFrameScript(
    rawHtml: string,
    options: {
      initialHeight: number;
      viewportHeight: number;
      bodyHeight: (iframeHeight: number) => number;
    },
  ) {
    const doc = buildSandboxedVisualDocument(rawHtml, {colorMode: 'light', frameId: 'frame-34'});
    const script = doc.match(/<script>([\s\S]*?)<\/script>/)?.[1];
    expect(script).toBeTruthy();
    const viewport = {height: options.initialHeight};
    const messages: FrameMessage[] = [];
    const listeners: Record<string, Array<() => void>> = {};
    const timeouts: Array<() => void> = [];
    let resizeCallback: (() => void) | null = null;
    let stopped = false;
    const parent = {
      postMessage(message: FrameMessage) {
        messages.push(message);
        if (stopped) return;
        if (messages.length >= 40) {
          stopped = true;
          return;
        }
        const next = Number(message.height);
        if (Number.isFinite(next) && next > 0) {
          viewport.height = next;
          resizeCallback?.();
        }
      },
    };
    const windowObj = {
      get innerHeight() {
        return viewport.height;
      },
      addEventListener(type: string, callback: () => void) {
        (listeners[type] ??= []).push(callback);
      },
    };
    const documentObj = {
      body: {
        getBoundingClientRect: () => ({height: options.bodyHeight(viewport.height)}),
      },
      addEventListener() {},
    };
    class FakeResizeObserver {
      constructor(callback: () => void) {
        resizeCallback = callback;
      }
      observe() {}
      disconnect() {}
    }
    const locationObj = {search: `?vp=${options.viewportHeight}`};
    const setTimeoutFake = (callback: () => void) => {
      timeouts.push(callback);
      return 0;
    };
    new Function(
      'window',
      'document',
      'parent',
      'location',
      'URLSearchParams',
      'ResizeObserver',
      'setTimeout',
      script!,
    )(
      windowObj,
      documentObj,
      parent,
      locationObj,
      URLSearchParams,
      FakeResizeObserver,
      setTimeoutFake,
    );
    for (const callback of listeners.load ?? []) callback();
    for (const callback of timeouts) callback();
    return {
      messages,
      viewport,
      triggerObserver: () => resizeCallback?.(),
    };
  }

  it('a frame with 100vh plus margins settles at the parent height and does not keep growing', () => {
    const result = runVisualFrameScript(
      '<style>body{padding:16px}</style><div style="min-height:100vh">見本</div>',
      {
        initialHeight: 156,
        viewportHeight: 780,
        bodyHeight: (iframeHeight) => iframeHeight + 32,
      },
    );
    expect(result.messages.every((message) => message.__orcaVisualId === 'frame-34')).toBe(true);
    expect(result.messages.length).toBeLessThan(4);
    expect(result.viewport.height).toBeLessThanOrEqual(780);
    const count = result.messages.length;
    result.triggerObserver();
    expect(result.messages.length).toBe(count);
  });

  it('a frame with several 100vh sections does not keep growing either', () => {
    const result = runVisualFrameScript(
      '<div style="min-height:100vh">上</div><div style="min-height:100vh">下</div>',
      {
        initialHeight: 156,
        viewportHeight: 780,
        bodyHeight: (iframeHeight) => iframeHeight * 2,
      },
    );
    expect(result.messages.every((message) => message.__orcaVisualId === 'frame-34')).toBe(true);
    expect(result.messages.length).toBeLessThan(4);
    expect(result.viewport.height).toBeLessThanOrEqual(780);
    const count = result.messages.length;
    result.triggerObserver();
    expect(result.messages.length).toBe(count);
  });

  it('a normal 2000px frame reports 2000px as height', () => {
    const result = runVisualFrameScript('<div style="height:2000px">見本</div>', {
      initialHeight: 156,
      viewportHeight: 780,
      bodyHeight: () => 2000,
    });
    expect(result.messages.map((message) => message.height)).toEqual([2000]);
    expect(result.viewport.height).toBe(2000);
  });
});

describe('Before connecting to Orca', () => {
  it('returns needsPairing for inbox, chats, and usage without pairing or environments and leaks no ENOENT or file paths', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-unpaired-state-'));
    const distDir = mkdtempSync(join(tmpdir(), 'orca-unpaired-dist-'));
    tempDirs.push(stateDir, distDir);
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>unpaired</title>');
    const pairingFile = join(stateDir, 'pairing.json');
    const environmentsFile = join(stateDir, 'orca-environments.json');
    const rpcClient = new OrcaMultiHostClient({
      pairingFilePath: pairingFile,
      environmentsFilePath: environmentsFile,
    });
    const server = createInboxHttpServer({
      distDir,
      stateDir,
      publicOrigin: 'http://127.0.0.1:9',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient,
    });
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const base = `http://127.0.0.1:${port}`;
    try {
      for (const [path, keys] of [
        ['/api/inbox?lang=en', ['bots', 'items']],
        ['/api/chats?lang=en', ['groups']],
        ['/api/usage?lang=en', ['providers']],
      ] as const) {
        const res = await fetch(`${base}${path}`);
        expect(res.status).toBe(200);
        const body = (await res.json()) as Record<string, unknown>;
        expect(body.ok).toBe(true);
        expect(body.needsPairing).toBe(true);
        const text = JSON.stringify(body);
        expect(text).not.toContain('ENOENT');
        expect(text).not.toContain('pairing.json');
        for (const key of keys) expect(body).toHaveProperty(key);
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('treats the server as connected when a pairing file appears later without a restart', () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'orca-pair-late-state-'));
    tempDirs.push(stateDir);
    const pairingFile = join(stateDir, 'pairing.json');
    const multi = new OrcaMultiHostClient({
      pairingFilePath: pairingFile,
      environmentsFilePath: join(stateDir, 'orca-environments.json'),
    });
    expect(multi.needsPairing()).toBe(true);
    writeFileSync(
      pairingFile,
      JSON.stringify({endpoint: 'ws://127.0.0.1:6791', publicKeyB64: 'AA==', deviceToken: 'tok'}),
    );
    expect(multi.needsPairing()).toBe(false);
  });
});

describe('#112 split thread reads', () => {
  it('returns the tail with an older cursor, serves older entries on the second call, and prefetch does not advance the seen tail', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orca-split-thread-'));
    tempDirs.push(dir);
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>ok</title>');
    const calls: Array<{sessionId: string; before?: string; limit?: number}> = [];
    const rawTail = [
      {
        itemId: 'u1',
        body: {kind: 'message', role: 'user', blocks: [{type: 'text', text: 'あとで確認'}]},
      },
      {
        itemId: 'a1',
        body: {kind: 'message', role: 'assistant', blocks: [{type: 'text', text: '確認しました'}]},
      },
    ];
    const rawOlder = [
      {
        itemId: 'u0',
        body: {kind: 'message', role: 'user', blocks: [{type: 'text', text: '最初の質問'}]},
      },
      {
        itemId: 'a0',
        body: {kind: 'message', role: 'assistant', blocks: [{type: 'text', text: '最初の返事'}]},
      },
    ];
    const rpcClient = {
      fetchAllInbox: async () => ({bots: {}, items: [], failedBots: [], offlineHosts: []}),
      fetchAllChats: async () => ({groups: [], offlineHosts: []}),
      fetchChatThread: async ({
        sessionId,
        before,
        limit,
      }: {
        sessionId: string;
        before?: string;
        limit?: number;
      }) => {
        calls.push({sessionId, before, limit});
        if (before === 'cursor-older') {
          return {
            sessionId,
            fence: 1,
            working: false,
            rawItems: rawOlder,
            submissions: [],
            queuedMessages: [],
            hasOlder: false,
            olderCursor: null,
          };
        }
        return {
          sessionId,
          fence: 1,
          working: false,
          rawItems: rawTail,
          submissions: [],
          queuedMessages: [],
          hasOlder: true,
          olderCursor: 'cursor-older',
        };
      },
    };
    const server = createInboxHttpServer({
      distDir: dir,
      stateDir: dir,
      publicOrigin: 'https://inbox.example.ts.net:9900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: rpcClient as never,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as {port: number}).port;
    const base = `http://127.0.0.1:${port}`;
    try {
      const prefetch = (await (
        await fetch(`${base}/api/chats/sess-split?host=local&prefetch=1&unread=1`)
      ).json()) as {
        entries: Array<{id: string}>;
        hasOlder?: boolean;
        olderCursor?: string | null;
        firstUnreadEntryId?: string | null;
      };
      expect(prefetch.entries.map((entry) => entry.id)).toEqual(['u1', 'a1']);
      expect(prefetch.hasOlder).toBe(true);
      expect(prefetch.olderCursor).toBe('cursor-older');
      expect(prefetch.firstUnreadEntryId).toBe('a1');

      const opened = (await (
        await fetch(`${base}/api/chats/sess-split?host=local&unread=1`)
      ).json()) as {firstUnreadEntryId?: string | null};
      expect(opened.firstUnreadEntryId).toBe('a1');

      const older = (await (
        await fetch(`${base}/api/chats/sess-split?host=local&older=cursor-older`)
      ).json()) as {
        entries: Array<{id: string}>;
        hasOlder?: boolean;
      };
      expect(older.entries.map((entry) => entry.id)).toEqual(['u0', 'a0']);
      expect(older.hasOlder).toBe(false);
      expect(calls.some((call) => call.before === 'cursor-older')).toBe(true);

      const settled = (await (await fetch(`${base}/api/chats/sess-split?host=local`)).json()) as {
        firstUnreadEntryId?: string | null;
      };
      expect(settled.firstUnreadEntryId).toBeNull();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('keeps the tail and older Orca history pages separate in fetchChatThread', async () => {
    const calls: Array<{method: string; params: Record<string, unknown>}> = [];
    const client = new OrcaPairedRpcClient('/unused', {hostId: 'local', hostName: 'local'});
    (client as unknown as {
      withSession: (
        fn: (
          call: (method: string, params?: Record<string, unknown>) => Promise<unknown>,
        ) => Promise<unknown>,
      ) => Promise<unknown>;
    }).withSession = (fn) =>
      fn(async (method, params = {}) => {
        calls.push({method, params});
        if (method === 'runtime.clientCapabilities.update') return {ok: true};
        if (method === 'ui.get') return {ok: true, result: {ui: {}}};
        if (method === 'status.get') return {ok: true, result: {capabilities: []}};
        if (method === 'agentSession.history') {
          if (params.direction === 'before') {
            expect(params.cursor).toBe('c-older');
            return {
              ok: true,
              result: {
                page: {
                  sessionId: 'sess-split',
                  fence: 2,
                  working: false,
                  hasOlder: false,
                  window: {nextCursor: null},
                  items: [
                    {
                      itemId: 'older-1',
                      body: {
                        kind: 'message',
                        role: 'user',
                        blocks: [{type: 'text', text: '古い文'}],
                      },
                    },
                  ],
                  submissions: [],
                },
              },
            };
          }
          return {
            ok: true,
            result: {
              page: {
                sessionId: 'sess-split',
                fence: 2,
                working: false,
                hasOlder: true,
                window: {nextCursor: 'c-older'},
                items: [
                  {
                    itemId: 'tail-1',
                    body: {
                      kind: 'message',
                      role: 'assistant',
                      blocks: [{type: 'text', text: '新しい文'}],
                    },
                  },
                ],
                submissions: [],
              },
            },
          };
        }
        throw new Error(`unexpected ${method}`);
      });
    const tail = (await client.fetchChatThread({sessionId: 'sess-split'})) as {
      rawItems: Array<{itemId: string}>;
      hasOlder?: boolean;
      olderCursor?: string | null;
    };
    expect(tail.rawItems.map((item) => item.itemId)).toEqual(['tail-1']);
    expect(tail.hasOlder).toBe(true);
    expect(tail.olderCursor).toBe('c-older');
    expect(
      calls.filter((call) => call.method === 'agentSession.history').map((call) => call.params.direction),
    ).toEqual(['tail']);

    calls.length = 0;
    const older = (await client.fetchChatThread({
      sessionId: 'sess-split',
      before: 'c-older',
    })) as {rawItems: Array<{itemId: string}>; hasOlder?: boolean};
    expect(older.rawItems.map((item) => item.itemId)).toEqual(['older-1']);
    expect(older.hasOlder).toBe(false);
    expect(
      calls.filter((call) => call.method === 'agentSession.history').map((call) => call.params.direction),
    ).toEqual(['before']);
  });

  it('fails the older history call when Orca rejects the before page', async () => {
    const client = new OrcaPairedRpcClient('/unused', {hostId: 'local', hostName: 'local'});
    (client as unknown as {
      withSession: (
        fn: (
          call: (method: string, params?: Record<string, unknown>) => Promise<unknown>,
        ) => Promise<unknown>,
      ) => Promise<unknown>;
    }).withSession = (fn) =>
      fn(async (method) => {
        if (method === 'runtime.clientCapabilities.update') return {ok: true};
        if (method === 'agentSession.history') {
          return {ok: false, error: {message: 'history unavailable'}};
        }
        throw new Error(`unexpected ${method}`);
      });
    await expect(
      client.fetchChatThread({sessionId: 'sess-split', before: 'c-older'}),
    ).rejects.toThrow(/history unavailable|Could not load/);
  });
});
