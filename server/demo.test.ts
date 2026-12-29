import {mkdtempSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {createServer as createNetServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {startCli} from './cli.mjs';
import {createInboxHttpServer} from './index.mjs';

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

const DEMO_BOT_NAMES = /Atlas|Nova|Scout/;

describe('Demo mode', () => {
  it('serves all screens for 3 bots without Orca, keeps answering/later/send/new thread in memory, and writes nothing to disk', async () => {
    const homeDir = makeTempDir('orca-cli-demo-home-');
    const distDir = makeTempDir('orca-cli-demo-dist-');
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>demo</title>');
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const out = capture();
    const err = capture();

    const started = await startCli(['--demo', '--port', String(port)], {
      home: homeDir,
      distDir,
      env: {ORCA_BOT_CHAT_OWNER: 'owner@example.com'},
      stdout: out.stream,
      stderr: err.stream,
    });
    const server = started.server;
    try {
      expect(started.code).toBe(0);
      expect(started.url).toBe(`${base}/`);
      expect(err.read()).toBe('');
      expect(out.read()).toContain('Orca Bot Chat demo');
      expect(out.read()).toContain(`${base}/`);

      const inboxRes = await fetch(`${base}/api/inbox`);
      expect(inboxRes.status).toBe(200);
      const inboxText = await inboxRes.text();
      const inbox = JSON.parse(inboxText);
      expect(inbox.ok).toBe(true);
      expect(inbox.mode).toBe('demo');
      expect(Object.keys(inbox.bots).sort()).toEqual(['Atlas', 'Nova', 'Scout']);
      expect(inbox.items).toHaveLength(3);
      for (const item of inbox.items) {
        expect(inbox.bots[item.botId]).toBeTruthy();
        expect(item.status).toBe('needs_you');
        expect(item.decisions.length).toBeGreaterThan(0);
        expect(item.decisions[0].options.length).toBeGreaterThanOrEqual(2);
        expect(item.options.length).toBeGreaterThanOrEqual(2);
        expect(item.title.length).toBeGreaterThan(0);
        expect(item.question.length).toBeGreaterThan(0);
      }
      expect(new Set(inbox.items.map((item: {botId: string}) => item.botId))).toEqual(
        new Set(['Atlas', 'Nova', 'Scout']),
      );
      expect(inbox.items.some((item: {unread: boolean}) => item.unread)).toBe(true);

      const demoPdfItem = inbox.items.find(
        (item: {files?: Array<{name: string; url?: string}>}) =>
          item.files?.some((file) => file.url && /\.pdf$/i.test(file.name)),
      );
      expect(demoPdfItem).toBeTruthy();
      const demoPdfFile = demoPdfItem.files.find(
        (file: {name: string; url?: string}) => file.url && /\.pdf$/i.test(file.name),
      );
      const demoPdfRes = await fetch(new URL(demoPdfFile.url, `${base}/`).toString());
      expect(demoPdfRes.status).toBe(200);
      expect(demoPdfRes.headers.get('content-type')).toBe('application/pdf');
      expect(demoPdfRes.headers.get('content-disposition')).toMatch(/^inline;/);
      expect(demoPdfRes.headers.get('x-content-type-options')).toBe('nosniff');
      const demoPdfBytes = Buffer.from(await demoPdfRes.arrayBuffer());
      expect(demoPdfBytes.subarray(0, 5).toString('utf8')).toBe('%PDF-');
      expect(demoPdfBytes.length).toBe(demoPdfFile.size);

      const post = (path: string, body: unknown) =>
        fetch(`${base}${path}`, {
          method: 'POST',
          headers: {'content-type': 'application/json', origin: base},
          body: JSON.stringify(body),
        });

      const atlasItem = inbox.items.find((item: {botId: string}) => item.botId === 'Atlas');
      const answerRes = await post(
        `/api/items/${encodeURIComponent(atlasItem.uid)}/answer`,
        {
          hostId: 'local',
          orcaBotId: atlasItem.orcaBotId,
          itemNumber: atlasItem.number,
          text: atlasItem.options[0].rawLabel ?? atlasItem.options[0].label,
          questionId: atlasItem.questionId,
          questionKey: atlasItem.questionKey,
          requestId: 'demo-answer-1',
        },
      );
      expect(answerRes.status).toBe(200);
      expect((await answerRes.json()).ok).toBe(true);
      const afterAnswer = await (await fetch(`${base}/api/inbox`)).json();
      expect(afterAnswer.items.map((item: {uid: string}) => item.uid)).not.toContain(atlasItem.uid);
      expect(afterAnswer.items).toHaveLength(2);

      const novaItem = afterAnswer.items.find((item: {botId: string}) => item.botId === 'Nova');
      const laterRes = await post(`/api/items/${encodeURIComponent(novaItem.uid)}/later`, {
        deferred: true,
        questionKey: novaItem.questionKey,
      });
      expect(laterRes.status).toBe(200);
      const afterLater = await (await fetch(`${base}/api/inbox`)).json();
      expect(afterLater.items.find((item: {uid: string}) => item.uid === novaItem.uid)?.deferred).toBe(
        true,
      );
      const restoreRes = await post(`/api/items/${encodeURIComponent(novaItem.uid)}/later`, {
        deferred: false,
        questionKey: novaItem.questionKey,
      });
      expect(restoreRes.status).toBe(200);
      const afterRestore = await (await fetch(`${base}/api/inbox`)).json();
      expect(
        afterRestore.items.find((item: {uid: string}) => item.uid === novaItem.uid)?.deferred,
      ).toBe(false);

      const chatsRes = await fetch(`${base}/api/chats`);
      expect(chatsRes.status).toBe(200);
      const chats = await chatsRes.json();
      expect(chats.ok).toBe(true);
      expect(chats.groups).toHaveLength(3);
      for (const group of chats.groups) {
        expect(group.homeChat).toBeTruthy();
        expect(Array.isArray(group.subChats)).toBe(true);
      }
      const atlasGroup = chats.groups.find((group: {botId: string}) => group.botId === 'Atlas');
      const scoutGroup = chats.groups.find((group: {botId: string}) => group.botId === 'Scout');
      expect(scoutGroup.homeChat.unread).toBe(true);
      expect(scoutGroup.unreadCount).toBeGreaterThan(0);

      const scoutThread = await (
        await fetch(
          `${base}/api/chats/${encodeURIComponent(scoutGroup.homeChat.sessionId)}?host=local&unread=1`,
        )
      ).json();
      expect(scoutThread.ok).toBe(true);
      const assistantIds = scoutThread.entries
        .filter((entry: {kind: string; role?: string}) => entry.kind === 'message' && entry.role === 'assistant')
        .map((entry: {id: string}) => entry.id);
      expect(scoutThread.firstUnreadEntryId).toBeTruthy();
      expect(assistantIds).toContain(scoutThread.firstUnreadEntryId);

      const atlasThread = await (
        await fetch(
          `${base}/api/chats/${encodeURIComponent(atlasGroup.homeChat.sessionId)}?host=local`,
        )
      ).json();
      const activity = atlasThread.entries.find((entry: {kind: string}) => entry.kind === 'activity');
      expect(activity?.steps?.length).toBeGreaterThan(0);
      expect(activity.steps.some((step: {kind: string}) => step.kind === 'tool')).toBe(true);
      expect(activity.steps.some((step: {kind: string}) => step.kind === 'thought')).toBe(true);
      const tableMessage = atlasThread.entries.find(
        (entry: {kind: string; role?: string; text?: string}) =>
          entry.kind === 'message' &&
          entry.role === 'assistant' &&
          /\|[^\n]*\|\n\|\s*---/.test(entry.text ?? ''),
      );
      expect(tableMessage).toBeTruthy();

      const sentText = 'I want to see the morning lighthouse photos too';
      const sendRes = await post(
        `/api/chats/${encodeURIComponent(atlasGroup.homeChat.sessionId)}/send`,
        {hostId: 'local', orcaBotId: 'bot-atlas', text: sentText},
      );
      expect(sendRes.status).toBe(200);
      expect((await sendRes.json()).ok).toBe(true);
      const afterSend = await (
        await fetch(
          `${base}/api/chats/${encodeURIComponent(atlasGroup.homeChat.sessionId)}?host=local`,
        )
      ).json();
      expect(
        afterSend.entries.some(
          (entry: {kind: string; role?: string; text?: string}) =>
            entry.kind === 'message' && entry.role === 'user' && entry.text === sentText,
        ),
      ).toBe(true);
      const lastEntry = afterSend.entries[afterSend.entries.length - 1];
      expect(lastEntry.kind).toBe('message');
      expect(lastEntry.role).toBe('assistant');

      const newChatRes = await post('/api/chats/new', {
        hostId: 'local',
        orcaBotId: 'bot-nova',
        isHome: false,
      });
      expect(newChatRes.status).toBe(200);
      const newChat = await newChatRes.json();
      expect(newChat.ok).toBe(true);
      expect(typeof newChat.sessionId).toBe('string');
      const chatsAfterNew = await (await fetch(`${base}/api/chats`)).json();
      const novaGroup = chatsAfterNew.groups.find((group: {botId: string}) => group.botId === 'Nova');
      expect(
        novaGroup.subChats.some(
          (sub: {sessionId: string}) => sub.sessionId === newChat.sessionId,
        ),
      ).toBe(true);

      const usageRes = await fetch(`${base}/api/usage`);
      expect(usageRes.status).toBe(200);
      const usage = await usageRes.json();
      expect(usage.ok).toBe(true);
      expect(usage.dailyUsage.days).toHaveLength(28);
      expect(usage.providers.length).toBeGreaterThanOrEqual(3);

      const scheduleRes = await fetch(`${base}/api/schedule`);
      expect(scheduleRes.status).toBe(200);
      expect(scheduleRes.headers.get('cache-control')).toContain('no-store');
      const schedule = await scheduleRes.json();
      expect(schedule.ok).toBe(true);
      expect(schedule.mode).toBe('demo');
      expect(schedule.running.length).toBeGreaterThan(0);
      expect(schedule.once.length).toBeGreaterThan(0);
      expect(schedule.recurring.length).toBeGreaterThan(0);
      expect(Object.keys(schedule.bots).sort()).toEqual(['Atlas', 'Nova', 'Scout']);
      expect(schedule.bots.Atlas.avatarUrl).toBe('./api/bots/Atlas/avatar?rev=1');
      expect(schedule.bots.Scout.avatarUrl).toBeUndefined();
      const demoAvatarRes = await fetch(
        new URL(schedule.bots.Atlas.avatarUrl, `${base}/`).toString(),
      );
      expect(demoAvatarRes.status).toBe(200);
      expect(demoAvatarRes.headers.get('content-type')).toBe('image/png');
      const scheduleTarget = schedule.once[1];
      const scheduleEdit = await post('/api/schedule/update', {
        hostId: scheduleTarget.hostId,
        id: scheduleTarget.id,
        enabled: false,
      });
      expect(scheduleEdit.status).toBe(200);
      const scheduleAfterEdit = await (await fetch(`${base}/api/schedule`)).json();
      expect(
        scheduleAfterEdit.once.find((row: {id: string}) => row.id === scheduleTarget.id)?.enabled,
      ).toBe(false);
      const providerNames = new Set(usage.providers.map((provider: {name: string}) => provider.name));
      for (const day of usage.dailyUsage.days) {
        for (const name of Object.keys(day.byProvider)) {
          expect(providerNames.has(name)).toBe(true);
        }
      }
      for (const provider of usage.providers) {
        expect(Array.isArray(provider.windows)).toBe(true);
        expect(provider.windows.length).toBeGreaterThan(0);
      }

      const noOriginRes = await fetch(`${base}/api/items/${encodeURIComponent(novaItem.uid)}/later`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({deferred: true}),
      });
      expect(noOriginRes.status).toBe(403);

      expect(readdirSync(homeDir)).toEqual([]);
      expect(DEMO_BOT_NAMES.test(JSON.stringify(inbox))).toBe(true);
    } finally {
      await closeServer(server);
    }
  });

  it('does not mix demo bots or data into the live server even when ORCA_BOT_CHAT_DEMO=1', async () => {
    const dir = makeTempDir('orca-live-no-demo-');
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>live</title>');
    const previousDemoEnv = process.env.ORCA_BOT_CHAT_DEMO;
    process.env.ORCA_BOT_CHAT_DEMO = '1';
    const liveBot = {
      id: 'LiveBot',
      orcaBotId: 'bot-live',
      hostId: 'local',
      hostName: 'local',
      name: 'LiveBot',
      role: 'Operations',
      monogram: 'Li',
      toneClass: 'bot-tone-ink',
    };
    const liveItem = {
      uid: 'live-1',
      number: 1,
      botId: 'LiveBot',
      orcaBotId: 'bot-live',
      hostId: 'local',
      hostName: 'local',
      project: 'Operations',
      title: 'Live confirmation',
      questionId: 'e-live-1',
      othersEventNum: 1,
      snoozedUntil: 0,
      question: 'Proceed with the live item?',
      decisions: [{question: 'Proceed with the live item?', options: [{label: 'Proceed'}]}],
      summary: 'Live summary',
      fullContext: 'Live context',
      options: [{label: 'Proceed'}],
      links: [],
      updatedAtMinutesAgo: 1,
      updatedLabel: '1m ago',
      unread: false,
      status: 'needs_you',
    };
    const liveGroup = {
      groupKey: 'local::bot-live',
      botId: 'LiveBot',
      orcaBotId: 'bot-live',
      hostId: 'local',
      hostName: 'local',
      bot: liveBot,
      homeChat: {
        sessionId: 'sess-live-home',
        title: 'Home',
        isHome: true,
        live: 'idle',
        unread: false,
        preview: 'Live conversation',
        updatedAtMs: 1000,
        updatedLabel: '1m ago',
      },
      subChats: [],
      unreadCount: 0,
      latestAtMs: 1000,
    };
    const fakeRpc = {
      fetchAllInbox: async () => ({bots: {LiveBot: liveBot}, items: [liveItem]}),
      fetchAllChats: async () => ({groups: [liveGroup], offlineHosts: []}),
    };
    const server = createInboxHttpServer({
      distDir: dir,
      stateDir: dir,
      publicOrigin: 'http://127.0.0.1:19900',
      checkAccess: async () => ({admitted: true, device: {name: 'owner-phone', os: 'android'}}),
      rpcClient: fakeRpc,
      usageCollector: async () => ({
        updatedAt: 1,
        providers: [
          {
            id: 'live',
            name: 'LiveOnly',
            source: 'orca',
            configured: true,
            error: null,
            plan: null,
            windows: [{id: '5h', label: '5h window', usedPercent: 10, resetsAt: null}],
            creditsRemainingUsd: null,
            creditsLimitUsd: null,
          },
        ],
        dailyUsage: null,
      }),
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const base = `http://127.0.0.1:${port}`;
    try {
      const inboxText = await (await fetch(`${base}/api/inbox`)).text();
      const inbox = JSON.parse(inboxText);
      expect(inbox.mode).toBe('live');
      expect(inbox.demo).toBeUndefined();
      expect(Object.keys(inbox.bots)).toEqual(['LiveBot']);
      expect(inbox.items.map((item: {uid: string}) => item.uid)).toEqual(['live-1']);
      expect(inboxText).not.toMatch(DEMO_BOT_NAMES);

      const chatsText = await (await fetch(`${base}/api/chats`)).text();
      const chats = JSON.parse(chatsText);
      expect(chats.groups.map((group: {botId: string}) => group.botId)).toEqual(['LiveBot']);
      expect(chatsText).not.toMatch(DEMO_BOT_NAMES);

      const usageText = await (await fetch(`${base}/api/usage`)).text();
      const usage = JSON.parse(usageText);
      expect(usage.providers.map((provider: {name: string}) => provider.name)).toEqual(['LiveOnly']);
      expect(usage.dailyUsage).toBeNull();
      expect(usageText).not.toMatch(DEMO_BOT_NAMES);
    } finally {
      await closeServer(server);
      if (previousDemoEnv === undefined) delete process.env.ORCA_BOT_CHAT_DEMO;
      else process.env.ORCA_BOT_CHAT_DEMO = previousDemoEnv;
    }
  });

  it('returns demo copy in English by default and in Japanese with ?lang=ja', async () => {
    const homeDir = makeTempDir('orca-cli-demo-lang-');
    const distDir = makeTempDir('orca-cli-demo-lang-dist-');
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>demo</title>');
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const started = await startCli(['--demo', '--port', String(port)], {
      home: homeDir,
      distDir,
      env: {ORCA_BOT_CHAT_OWNER: 'owner@example.com'},
      stdout: capture().stream,
      stderr: capture().stream,
    });
    const server = started.server;
    const japanese = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;
    try {
      const defaultInbox = await (await fetch(`${base}/api/inbox`)).json();
      expect(JSON.stringify(defaultInbox.items)).not.toMatch(japanese);
      const jaInbox = await (await fetch(`${base}/api/inbox?lang=ja`)).json();
      expect(JSON.stringify(jaInbox.items)).toMatch(japanese);

      const enInbox = await (await fetch(`${base}/api/inbox?lang=en`)).json();
      expect(enInbox.items).toHaveLength(3);
      for (const item of enInbox.items) {
        expect(item.project).not.toMatch(japanese);
        expect(item.title).not.toMatch(japanese);
        expect(item.question).not.toMatch(japanese);
        expect(item.summary).not.toMatch(japanese);
        expect(item.fullContext).not.toMatch(japanese);
        for (const option of item.options) {
          expect(option.label).not.toMatch(japanese);
          expect(option.detail).not.toMatch(japanese);
          expect(option.rawLabel).not.toMatch(japanese);
        }
      }
      expect(enInbox.bots.Atlas.role).not.toMatch(japanese);
      expect(enInbox.bots.Nova.role).not.toMatch(japanese);
      expect(enInbox.bots.Scout.role).not.toMatch(japanese);

      const enChats = await (await fetch(`${base}/api/chats?lang=en`)).json();
      expect(enChats.groups).toHaveLength(3);
      for (const group of enChats.groups) {
        expect(group.bot.role).not.toMatch(japanese);
        expect(group.homeChat.preview).not.toMatch(japanese);
        for (const sub of group.subChats) {
          expect(sub.title).not.toMatch(japanese);
          expect(sub.preview).not.toMatch(japanese);
        }
      }
      const atlas = enChats.groups.find((group: {botId: string}) => group.botId === 'Atlas');
      const threadUrl = `${base}/api/chats/${encodeURIComponent(atlas.homeChat.sessionId)}?host=local`;
      const enThread = await (await fetch(`${threadUrl}&lang=en`)).json();
      expect(JSON.stringify(enThread.entries)).not.toMatch(japanese);
      const jaThread = await (await fetch(`${threadUrl}&lang=ja`)).json();
      expect(JSON.stringify(jaThread.entries)).toMatch(japanese);

      const enUsage = await (await fetch(`${base}/api/usage?lang=en`)).json();
      expect(enUsage.providers.map((provider: {plan: string | null}) => provider.plan ?? '').join(' ')).not.toMatch(
        japanese,
      );
      const jaUsage = await (await fetch(`${base}/api/usage?lang=ja`)).json();
      expect(jaUsage.providers.map((provider: {plan: string | null}) => provider.plan ?? '').join(' ')).toMatch(
        japanese,
      );

      const enSchedule = await (await fetch(`${base}/api/schedule?lang=en`)).json();
      expect(JSON.stringify(enSchedule)).not.toMatch(japanese);
      const jaSchedule = await (await fetch(`${base}/api/schedule?lang=ja`)).json();
      expect(JSON.stringify(jaSchedule)).toMatch(japanese);

      const sentRes = await fetch(
        `${base}/api/chats/${encodeURIComponent(atlas.homeChat.sessionId)}/send`,
        {
          method: 'POST',
          headers: {'content-type': 'application/json', origin: base},
          body: JSON.stringify({hostId: 'local', orcaBotId: 'bot-atlas', text: 'Sounds good'}),
        },
      );
      expect(sentRes.status).toBe(200);
      const afterSend = await (await fetch(`${threadUrl}&lang=en`)).json();
      const lastEntry = afterSend.entries[afterSend.entries.length - 1];
      expect(lastEntry.role).toBe('assistant');
      expect(lastEntry.text).not.toMatch(japanese);

      const newRes = await fetch(`${base}/api/chats/new`, {
        method: 'POST',
        headers: {'content-type': 'application/json', origin: base},
        body: JSON.stringify({hostId: 'local', orcaBotId: 'bot-nova', isHome: false}),
      });
      const created = await newRes.json();
      const chatsAfterNew = await (await fetch(`${base}/api/chats?lang=en`)).json();
      const nova = chatsAfterNew.groups.find((group: {botId: string}) => group.botId === 'Nova');
      const createdChat = nova.subChats.find(
        (sub: {sessionId: string}) => sub.sessionId === created.sessionId,
      );
      expect(createdChat).toBeTruthy();
      expect(createdChat.title).not.toMatch(japanese);

      expect(readdirSync(homeDir)).toEqual([]);
    } finally {
      await closeServer(server);
    }
  });

  it('returns 2 queued messages for a busy demo chat, queues a new message, and sends only one with Send now', async () => {
    const homeDir = makeTempDir('orca-cli-demo-queue-home-');
    const distDir = makeTempDir('orca-cli-demo-queue-dist-');
    writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>demo</title>');
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const out = capture();
    const err = capture();
    const started = await startCli(['--demo', '--port', String(port)], {
      home: homeDir,
      distDir,
      env: {ORCA_BOT_CHAT_OWNER: 'owner@example.com'},
      stdout: out.stream,
      stderr: err.stream,
    });
    const server = started.server;
    try {
      const post = (path: string, body: unknown) =>
        fetch(`${base}${path}`, {
          method: 'POST',
          headers: {'content-type': 'application/json', origin: base},
          body: JSON.stringify(body),
        });
      const chats = await (await fetch(`${base}/api/chats`)).json();
      const atlasGroup = chats.groups.find((group: {botId: string}) => group.botId === 'Atlas');
      const gear = atlasGroup.subChats.find(
        (sub: {sessionId: string; title: string}) => sub.title === 'Packing list',
      );
      expect(gear?.live).toBe('replying');
      const threadUrl = `${base}/api/chats/${encodeURIComponent(gear.sessionId)}?host=local`;
      const before = await (await fetch(threadUrl)).json();
      expect(before.working).toBe(true);
      expect(before.queuedMessageSendSupported).toBe(true);
      const queuedBefore = before.entries.filter((entry: {queued?: boolean}) => entry.queued);
      expect(queuedBefore).toHaveLength(2);
      expect(queuedBefore.map((entry: {queuedMessageId?: string}) => entry.queuedMessageId)).toEqual([
        'demo-queued-1',
        'demo-queued-2',
      ]);

      const sentRes = await post(`/api/chats/${encodeURIComponent(gear.sessionId)}/send`, {
        hostId: 'local',
        orcaBotId: 'bot-atlas',
        text: 'Bring a power bank too',
        clientOperationId: 'op-demo-queued',
      });
      expect(sentRes.status).toBe(200);
      const afterSend = await (await fetch(threadUrl)).json();
      const queuedAfterSend = afterSend.entries.filter(
        (entry: {queued?: boolean}) => entry.queued,
      );
      expect(queuedAfterSend).toHaveLength(3);
      expect(queuedAfterSend[2]?.text).toBe('Bring a power bank too');
      expect(afterSend.submissions).toContainEqual({
        clientMessageId: 'op-demo-queued',
        dispatchState: 'pending',
        providerItemId: null,
        queuedMessageId: queuedAfterSend[2]?.queuedMessageId,
      });

      const secondId = queuedAfterSend[1].queuedMessageId;
      const sendQueuedRes = await post(
        `/api/chats/${encodeURIComponent(gear.sessionId)}/queued-message-send`,
        {hostId: 'local', orcaBotId: 'bot-atlas', messageId: secondId},
      );
      expect(sendQueuedRes.status).toBe(200);
      expect((await sendQueuedRes.json()).ok).toBe(true);

      const afterQueuedSend = await (await fetch(threadUrl)).json();
      const stillQueued = afterQueuedSend.entries.filter(
        (entry: {queued?: boolean}) => entry.queued,
      );
      expect(stillQueued.map((entry: {queuedMessageId?: string}) => entry.queuedMessageId)).toEqual([
        'demo-queued-1',
        'demo-queued-101',
      ]);
      expect(
        afterQueuedSend.entries.some(
          (entry: {queued?: boolean; role?: string; text?: string}) =>
            !entry.queued && entry.role === 'user' && entry.text === 'Note the return bus times',
        ),
      ).toBe(true);

      const newQueuedId = queuedAfterSend[2].queuedMessageId;
      const sendNewRes = await post(
        `/api/chats/${encodeURIComponent(gear.sessionId)}/queued-message-send`,
        {hostId: 'local', orcaBotId: 'bot-atlas', messageId: newQueuedId},
      );
      expect(sendNewRes.status).toBe(200);
      const afterNewSend = await (await fetch(threadUrl)).json();
      const accepted = afterNewSend.submissions.find(
        (sub: {clientMessageId?: string}) => sub.clientMessageId === 'op-demo-queued',
      );
      expect(accepted?.dispatchState).toBe('accepted');
      expect(accepted?.queuedMessageId).toBe(newQueuedId);
      expect(accepted?.providerItemId).toMatch(/^claude:demo-atlas-gear:/);
      expect(accepted?.providerItemId).not.toBe('orca:op-demo-queued');
      expect(
        afterNewSend.entries.some(
          (entry: {id?: string; queued?: boolean; text?: string}) =>
            entry.id === 'orca:op-demo-queued' &&
            !entry.queued &&
            entry.text === 'Bring a power bank too',
        ),
      ).toBe(true);
    } finally {
      await closeServer(server);
    }
  });
});
