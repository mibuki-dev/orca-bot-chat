import {DEMO_BOT_AVATARS} from './demoAvatars.mjs';
import {localizeDemoText} from './messages.mjs';
import {appendOwnerMemo} from './schedule.mjs';
import {generateVapidKeyPair} from './webpush.mjs';

const DEMO_PDF_NAME = 'morning-letter-notes.pdf';
const DEMO_PDF_BYTES = Buffer.from(
  [
    'JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBv',
    'YmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwg',
    'L1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA1OTUgODQyXSAvUmVzb3VyY2VzIDw8',
    'IC9Gb250IDw8IC9GMSA0IDAgUiA+PiA+PiAvQ29udGVudHMgNSAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwg',
    'L1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iago1IDAg',
    'b2JqCjw8IC9MZW5ndGggMzIwID4+CnN0cmVhbQpCVAovRjEgMjAgVGYKNzIgNzYwIFRkCihNb3JuaW5nIExl',
    'dHRlciBOb3RlcykgVGoKMCAtMzIgVGQKL0YxIDEyIFRmCihUaHJlZSB1bnNpZ25lZCBsZXR0ZXJzIGFycml2',
    'ZWQgTW9uZGF5IHRvIFdlZG5lc2RheS4pIFRqCjAgLTIwIFRkCihBbGwgdGhyZWUgcG9zdG1hcmtzIGFyZSBm',
    'cm9tIHRoZSBoYXJib3Igb2ZmaWNlLikgVGoKMCAtMjAgVGQKKFRoZSBwYXBlciBzaG93cyBhIGZhaW50IGxl',
    'bW9uIHdhdGVybWFyayBpbiB0aGUgbGlnaHQuKSBUagowIC0yMCBUZAooVGhpcyBzYW1wbGUgbm90ZSBpcyBm',
    'b3IgdGhlIE9yY2EgQm90IENoYXQgZGVtby4pIFRqCkVUCmVuZHN0cmVhbQplbmRvYmoKeHJlZgowIDYKMDAw',
    'MDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDA5IDAwMDAwIG4gCjAwMDAwMDAwNTggMDAwMDAgbiAKMDAwMDAw',
    'MDExNSAwMDAwMCBuIAowMDAwMDAwMjQxIDAwMDAwIG4gCjAwMDAwMDAzMTEgMDAwMDAgbiAKdHJhaWxlcgo8',
    'PCAvU2l6ZSA2IC9Sb290IDEgMCBSID4+CnN0YXJ0eHJlZgo2ODEKJSVFT0YK',
  ].join(''),
  'base64',
);

const BOT_TONE_CLASSES = [
  'bot-tone-slate',
  'bot-tone-amber',
  'bot-tone-stone',
  'bot-tone-teal',
  'bot-tone-ink',
  'bot-tone-olive',
];

function botMonogram(name) {
  return Array.from(String(name ?? '').trim()).slice(0, 2).join('') || '?';
}

function botToneClass(name) {
  let hash = 0;
  for (const ch of String(name ?? '')) {
    hash = (Math.imul(hash, 31) + (ch.codePointAt(0) ?? 0)) >>> 0;
  }
  return BOT_TONE_CLASSES[hash % BOT_TONE_CLASSES.length];
}

// Demo copy is authored in English; Japanese translations live in messages.mjs.
function demoText(en) {
  return en;
}

function localizeDemoValue(value, locale) {
  if (Array.isArray(value)) return value.map((item) => localizeDemoValue(item, locale));
  if (typeof value === 'string') return localizeDemoText(value, locale);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = localizeDemoValue(item, locale);
    return out;
  }
  return value;
}

const DEMO_BOTS = [
  {
    id: 'Atlas',
    orcaBotId: 'bot-atlas',
    hostId: 'local',
    hostName: 'local',
    name: 'Atlas',
    role: demoText('Trip planner'),
    monogram: botMonogram('Atlas'),
    toneClass: botToneClass('Atlas'),
    avatarUrl: './api/bots/Atlas/avatar?rev=1',
  },
  {
    id: 'Nova',
    orcaBotId: 'bot-nova',
    hostId: 'local',
    hostName: 'local',
    name: 'Nova',
    role: demoText('Sky snack planner'),
    monogram: botMonogram('Nova'),
    toneClass: botToneClass('Nova'),
    avatarUrl: './api/bots/Nova/avatar?rev=1',
  },
  {
    id: 'Scout',
    orcaBotId: 'bot-scout',
    hostId: 'local',
    hostName: 'local',
    name: 'Scout',
    role: demoText('Mystery researcher'),
    monogram: botMonogram('Scout'),
    toneClass: botToneClass('Scout'),
  },
];

function demoRemoteAvatarBots() {
  const map = new Map();
  for (const bot of DEMO_BOTS) {
    if (!bot.avatarUrl) continue;
    map.set(bot.name, {hostId: 'local', orcaBotId: bot.orcaBotId, rev: '1'});
  }
  return map;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

function ageLabel(updatedAtMs, nowMs) {
  const diffMin = Math.max(0, Math.round((nowMs - updatedAtMs) / MINUTE));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hours = Math.round(diffMin / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'Yesterday' : `${days}d ago`;
}

function minutesAgo(updatedAtMs, nowMs) {
  return Math.max(0, Math.round((nowMs - updatedAtMs) / MINUTE));
}

function createInitialItems(nowMs) {
  return [
    {
      uid: 'demo-scout-letter',
      number: 27,
      botId: 'Scout',
      orcaBotId: 'bot-scout',
      hostId: 'local',
      hostName: 'local',
      othersEventNum: 27,
      snoozedUntil: 0,
      project: demoText('The morning letter mystery'),
      title: demoText('A letter with no sender: where do you look first?'),
      questionId: 'q-demo-scout-letter',
      question: demoText('An unsigned letter arrives every morning. Where do you look first?'),
      decisions: [
        {
          question: demoText('An unsigned letter arrives every morning. Where do you look first?'),
          options: [
            {
              label: demoText('Letter paper watermark'),
              detail: demoText('A lemon shape shows in the light'),
              rawLabel: demoText('Letter paper watermark\uFF5CA lemon shape shows in the light'),
              recommended: true,
            },
            {
              label: demoText('Postmark town name'),
              detail: demoText('A tiny boat mark on the harbor postmark'),
              rawLabel: demoText('Postmark town name\uFF5CA tiny boat mark on the harbor postmark'),
            },
            {
              label: demoText('Delivery time record'),
              detail: demoText('Compare with the building notes'),
              rawLabel: demoText('Delivery time record\uFF5CCompare with the building notes'),
            },
          ],
        },
      ],
      summary: demoText('All three postmarks are from the harbor office. The paper has the same lemon watermark.'),
      fullContext: demoText('Every morning around 7, an unsigned letter arrives in the mailbox. No sender name, just a short line and a small drawing inside.\n\nWith the three letters from Monday to Wednesday side by side, all arrived during the 7:00 hour and all carry the harbor postmark. Held to the light, the paper shows a faint lemon watermark.\n\nWhere do you want to look first?'),
      links: [],
      images: [],
      files: [
        {
          name: DEMO_PDF_NAME,
          size: DEMO_PDF_BYTES.length,
          url: './api/items/demo-scout-letter/files/0',
        },
      ],
      updatedAtMs: nowMs - 3 * MINUTE,
      unread: true,
      status: 'needs_you',
    },
    {
      uid: 'demo-atlas-lighthouse',
      number: 12,
      botId: 'Atlas',
      orcaBotId: 'bot-atlas',
      hostId: 'local',
      hostName: 'local',
      othersEventNum: 12,
      snoozedUntil: 0,
      project: demoText('Lighthouse trip plan'),
      title: demoText('Weekend lighthouse tour: pick a route'),
      questionId: 'q-demo-atlas-lighthouse',
      question: demoText('Which route should we take for the weekend lighthouse tour?'),
      decisions: [
        {
          question: demoText('Which route should we take for the weekend lighthouse tour?'),
          options: [
            {
              label: demoText('North cliff route'),
              detail: demoText('3 lighthouses on foot, about 9 km'),
              rawLabel: demoText('North cliff route\uFF5C3 lighthouses on foot, about 9 km'),
              recommended: true,
            },
            {
              label: demoText('Harbor town route'),
              detail: demoText('Ferry and morning market, about 5 km'),
              rawLabel: demoText('Harbor town route\uFF5CFerry and morning market, about 5 km'),
            },
            {
              label: demoText('Relaxed half-day route'),
              detail: demoText('1 lighthouse and a cafe, about 3 km'),
              rawLabel: demoText('Relaxed half-day route\uFF5C1 lighthouse and a cafe, about 3 km'),
            },
          ],
        },
      ],
      summary: demoText('I checked the tides and the return buses, and narrowed it to three walkable routes.'),
      fullContext: demoText('Saturday looks sunny from the morning. All three lighthouses are open, and only the north cliff lighthouse needs a climb of 184 steps.\n\nComparing the tide table with the return buses, visiting the north cliff in the morning should make the way back easier. The harbor town route lets you buy lunch at the morning market.\n\nWhich route should we plan around?'),
      links: [],
      images: [],
      updatedAtMs: nowMs - 14 * MINUTE,
      unread: false,
      status: 'needs_you',
    },
    {
      uid: 'demo-nova-stargazing',
      number: 9,
      botId: 'Nova',
      orcaBotId: 'bot-nova',
      hostId: 'local',
      hostName: 'local',
      othersEventNum: 9,
      snoozedUntil: 0,
      project: demoText('Rooftop snack night'),
      title: demoText('Pick a theme for the viewing night'),
      questionId: 'q-demo-nova-stargazing',
      question: demoText('Which snack should we make for the rooftop viewing?'),
      decisions: [
        {
          question: demoText('Which snack should we make for the rooftop viewing?'),
          options: [
            {
              label: demoText('Shooting star soda'),
              detail: demoText('With popping candy, night only'),
              rawLabel: demoText('Shooting star soda\uFF5CWith popping candy, night only'),
              recommended: true,
            },
            {
              label: demoText('Orion pie'),
              detail: demoText('Three stars joined with sweet bean paste'),
              rawLabel: demoText('Orion pie\uFF5CThree stars joined with sweet bean paste'),
            },
            {
              label: demoText('Moon phase cookies'),
              detail: demoText('Seven shapes, waning to dark'),
              rawLabel: demoText('Moon phase cookies\uFF5CSeven shapes, waning to dark'),
            },
          ],
        },
      ],
      summary: demoText('For the new moon, I came up with three star-themed snacks.'),
      fullContext: demoText('Friday night is close to the new moon, and from the roof we can look for the Summer Triangle and preview Orion. Moonrise is at 19:42, so the sky is dark for a while before that.\n\nI want snacks that go with talking about the stars. The soda matches the night sky, and the cookies make a moon-phase ordering quiz.\n\nWhich theme should we go with?'),
      links: [],
      images: [],
      updatedAtMs: nowMs - 26 * MINUTE,
      unread: false,
      status: 'needs_you',
    },
  ];
}

function createInitialSessions(nowMs) {
  const sessions = new Map();
  const add = (session) => {
    const entry = {...session, submissions: []};
    sessions.set(entry.sessionId, entry);
    return entry;
  };

  add({
    sessionId: 'demo-atlas-home',
    botId: 'Atlas',
    orcaBotId: 'bot-atlas',
    title: 'Home',
    isHome: true,
    live: 'idle',
    unread: false,
    updatedAtMs: nowMs - 4 * MINUTE,
    entries: [
      {
        id: 'a-h-1',
        kind: 'message',
        role: 'user',
        text: demoText('Can you narrow the weekend lighthouse tour to three walkable routes?'),
        visuals: [],
      },
      {
        id: 'a-h-2',
        kind: 'activity',
        count: 4,
        tools: ['tide-table', 'map-note', 'bus-timetable', 'route-diff'],
        steps: [
          {
            kind: 'thought',
            label: demoText('Thinking'),
            detail: demoText('Compare the tide table with the bus schedule'),
          },
          {
            kind: 'tool',
            label: 'tide-table',
            detail: demoText('Saturday high tide 10:40 / low tide 16:55'),
          },
          {
            kind: 'tool',
            label: 'map-note',
            detail: demoText('North cliff has 184 steps'),
          },
          {kind: 'diff', label: 'diff', detail: 'route-notes.md'},
        ],
      },
      {
        id: 'a-h-3',
        kind: 'message',
        role: 'assistant',
        text: demoText('Here are three routes compared. The cliff route has the best views, but the most stairs.\n\n| Route | Distance | Lighthouses | Return bus |\n| --- | --- | --- | --- |\n| North cliff | 9 km | 3 | 16:20 / 17:05 |\n| Harbor town | 5 km | 1 | 15:40 / 16:10 / 17:00 |\n| Relaxed half-day | 3 km | 1 | 14:30 / 16:00 |\n\n**The north cliff route is my pick.** If you reach the lighthouse in the morning, you have plenty of time for the return bus. Let me know which one you choose.'),
        visuals: [],
      },
    ],
  });

  add({
    sessionId: 'demo-atlas-gear',
    botId: 'Atlas',
    orcaBotId: 'bot-atlas',
    title: demoText('Packing list'),
    isHome: false,
    live: 'replying',
    unread: false,
    updatedAtMs: nowMs - 2 * MINUTE,
    queuedMessages: [
      {
        messageId: 'demo-queued-1',
        state: 'waiting',
        text: demoText('Add sunscreen too'),
      },
      {
        messageId: 'demo-queued-2',
        state: 'waiting',
        text: demoText('Note the return bus times'),
      },
    ],
    entries: [
      {
        id: 'a-g-1',
        kind: 'message',
        role: 'user',
        text: demoText('Make a packing list for the lighthouse tour'),
        visuals: [],
      },
      {
        id: 'a-g-2',
        kind: 'message',
        role: 'assistant',
        text: demoText('It is windy along the coast, so bring a light jacket.\n\n- Comfortable shoes with cushioned soles for the stairs\n- Two 500 ml bottles of water\n- Sun hat and a towel\n- A small flashlight\n- **Cash** (lighthouse tickets take coins only)\n\nIf you plan to take photos, bring a lens cloth too.'),
        visuals: [],
      },
      {
        id: 'a-g-3',
        kind: 'message',
        role: 'user',
        text: demoText('Add what I need in case it rains'),
        visuals: [],
      },
    ],
  });

  add({
    sessionId: 'demo-atlas-inn',
    botId: 'Atlas',
    orcaBotId: 'bot-atlas',
    title: demoText('Harbor inn notes'),
    isHome: false,
    live: 'idle',
    unread: false,
    updatedAtMs: nowMs - 2 * HOUR,
    entries: [
      {
        id: 'a-i-1',
        kind: 'message',
        role: 'user',
        text: demoText('Any inns near the harbor that include breakfast?'),
        visuals: [],
      },
      {
        id: 'a-i-2',
        kind: 'message',
        role: 'assistant',
        text: demoText('I found two candidates.\n\n| Inn | To harbor | Breakfast | Notes |\n| --- | --- | --- | --- |\n| Shiokaze Inn | 5 min walk | Grilled fish set | Lighthouse view from the roof |\n| Lighthouse Road Hotel | 8 min walk | Bread and soup | Bicycles to rent |\n\nBoth serve breakfast from 7:00. Shiokaze Inn is handy on ferry days.'),
        visuals: [],
      },
    ],
  });

  add({
    sessionId: 'demo-nova-home',
    botId: 'Nova',
    orcaBotId: 'bot-nova',
    title: 'Home',
    isHome: true,
    live: 'idle',
    unread: false,
    updatedAtMs: nowMs - 9 * MINUTE,
    entries: [
      {
        id: 'n-h-1',
        kind: 'message',
        role: 'user',
        text: demoText('Make a schedule for Friday night on the roof. With snacks!'),
        visuals: [],
      },
      {
        id: 'n-h-2',
        kind: 'activity',
        count: 3,
        tools: ['moonrise-calc', 'recipe-timer', 'sky-map'],
        steps: [
          {
            kind: 'thought',
            label: demoText('Thinking'),
            detail: demoText('Pick constellations visible between sunset and moonrise'),
          },
          {
            kind: 'tool',
            label: 'moonrise-calc',
            detail: demoText('Friday moonrise 19:42'),
          },
          {
            kind: 'tool',
            label: 'recipe-timer',
            detail: demoText('Pie 22 min / cookies 12 min'),
          },
        ],
      },
      {
        id: 'n-h-3',
        kind: 'message',
        role: 'assistant',
        text: demoText('Let us meet on the roof at 18:50 on Friday. Moonrise is at 19:42, so I will tour the Summer Triangle before that.\n\n| Time | What to see | Direction | Snack |\n| --- | --- | --- | --- |\n| 19:00 | Summer Triangle | Southeast | Shooting star soda |\n| 19:40 | Moonrise | East | Moon phase cookies |\n| 20:15 | Orion preview | South | Orion pie |\n\nIf it clouds over, a star chart and cookies indoors will still be a hit.'),
        visuals: [],
      },
    ],
  });

  add({
    sessionId: 'demo-nova-recipe',
    botId: 'Nova',
    orcaBotId: 'bot-nova',
    title: demoText('Recipe test notes'),
    isHome: false,
    live: 'idle',
    unread: false,
    updatedAtMs: nowMs - 52 * MINUTE,
    entries: [
      {
        id: 'n-r-1',
        kind: 'message',
        role: 'user',
        text: demoText('How do I make the moon phase cookie shapes?'),
        visuals: [],
      },
      {
        id: 'n-r-2',
        kind: 'message',
        role: 'assistant',
        text: demoText('Bake seven round cookies, then trim the edge into phases while they are still warm.\n\n1. Roll the cookie dough to 5 mm thick\n2. Cut seven rounds, 6 cm across\n3. 30 seconds after baking, use a round cutter to shape crescent through full moon\n4. Arrange them on a plate in waxing order\n\nTake the thinner edges out of the oven early to keep the color even.'),
        visuals: [],
      },
    ],
  });

  add({
    sessionId: 'demo-nova-rooftop',
    botId: 'Nova',
    orcaBotId: 'bot-nova',
    title: demoText('Rooftop visit notes'),
    isHome: false,
    live: 'idle',
    unread: false,
    updatedAtMs: nowMs - 3 * HOUR,
    entries: [
      {
        id: 'n-o-1',
        kind: 'message',
        role: 'user',
        text: demoText('What should I check on a rooftop visit?'),
        visuals: [],
      },
      {
        id: 'n-o-2',
        kind: 'message',
        role: 'assistant',
        text: demoText('A water tower on the east side blocks the view briefly at moonrise. Laying the mat **along the southeast railing** looks best.\n\n- Use only red lights\n- It gets windy, so weigh down the paper cups\n- Bring one extension cord for power'),
        visuals: [],
      },
    ],
  });

  add({
    sessionId: 'demo-scout-home',
    botId: 'Scout',
    orcaBotId: 'bot-scout',
    title: 'Home',
    isHome: true,
    live: 'idle',
    unread: true,
    updatedAtMs: nowMs - 1 * MINUTE,
    entries: [
      {
        id: 's-h-1',
        kind: 'message',
        role: 'assistant',
        text: demoText('Good. Let us line up the three letters you have and look for what they share. I would record the postmark, the paper, and the delivery time in that order.'),
        visuals: [],
      },
      {
        id: 's-h-2',
        kind: 'message',
        role: 'user',
        text: demoText('Done. Monday 7:12, Tuesday 7:09, Wednesday 7:11. All postmarked at the harbor office.'),
        visuals: [],
      },
      {
        id: 's-h-3',
        kind: 'activity',
        count: 3,
        tools: ['stamp-lens', 'paper-light', 'timeline-note'],
        steps: [
          {
            kind: 'thought',
            label: demoText('Thinking'),
            detail: demoText('Compare arrival times with postmark positions'),
          },
          {
            kind: 'tool',
            label: 'stamp-lens',
            detail: demoText('Found a tiny boat mark on the postmark'),
          },
          {
            kind: 'tool',
            label: 'paper-light',
            detail: demoText('The paper watermark is a lemon'),
          },
        ],
      },
      {
        id: 's-h-4',
        kind: 'message',
        role: 'assistant',
        text: demoText('All three arriving at almost the same time is interesting. Someone may walk near the harbor around 7:00.\n\n| Day | Arrived | Postmark | Watermark |\n| --- | --- | --- | --- |\n| Monday | 7:12 | Harbor | Lemon |\n| Tuesday | 7:09 | Harbor | Lemon |\n| Wednesday | 7:11 | Harbor | Lemon |\n\n**Next, let us zoom in on the boat mark on the postmark.** I remember seeing the same paper at the old harbor shop.'),
        visuals: [],
      },
    ],
  });

  add({
    sessionId: 'demo-scout-notes',
    botId: 'Scout',
    orcaBotId: 'bot-scout',
    title: demoText('Interview notes'),
    isHome: false,
    live: 'idle',
    unread: false,
    updatedAtMs: nowMs - 32 * MINUTE,
    entries: [
      {
        id: 's-n-1',
        kind: 'message',
        role: 'user',
        text: demoText('The building manager says someone walks past the post office around 7:00 every morning.'),
        visuals: [],
      },
      {
        id: 's-n-2',
        kind: 'message',
        role: 'assistant',
        text: demoText('A good lead. The harbor office opens at 7:00 sharp, so the letter may have been mailed just before.\n\n- Someone on a morning walk\n- A delivery driver for the nearby bakery\n- The pier cleaning crew\n\nTomorrow morning, let us watch the front of the harbor office for ten minutes from 7:00.'),
        visuals: [],
      },
    ],
  });

  add({
    sessionId: 'demo-scout-stamps',
    botId: 'Scout',
    orcaBotId: 'bot-scout',
    title: demoText('Postmark close-up notes'),
    isHome: false,
    live: 'idle',
    unread: false,
    updatedAtMs: nowMs - 4 * HOUR,
    entries: [
      {
        id: 's-s-1',
        kind: 'message',
        role: 'user',
        text: demoText('Do you know what the boat mark on the postmark means?'),
        visuals: [],
      },
      {
        id: 's-s-2',
        kind: 'message',
        role: 'assistant',
        text: demoText('Zoomed in, the sail has tiny letters reading "LEMON". The harbor office has three commemorative postmarks, and the lemon one is summer only.\n\nOnly the letter paper sold at the harbor shop may get the summer postmark.'),
        visuals: [],
      },
    ],
  });

  return sessions;
}

function replyForBot(botId) {
  if (botId === 'Atlas') {
    return demoText('Got it. I will add it to the route notes and check the tide times and bus frequency again. Once we have the next candidates, let us compare distance and step count side by side.');
  }
  if (botId === 'Nova') {
    return demoText('Nice, added to the viewing night notes. I will think of what to talk about until moonrise to match the snack. Once it is ready, I will put it in the schedule.');
  }
  return demoText('Understood, added to the case notes. Next, let us put the postmark and paper clues on a timeline and compare them with the harbor in the morning.');
}

function demoQueuedEntries(session) {
  return (Array.isArray(session.queuedMessages) ? session.queuedMessages : [])
    .filter((qm) => qm && qm.state !== 'withdrawn' && qm.state !== 'dispatched')
    .map((qm, idx) => ({
      id: `queued-${String(qm.messageId || idx)}`,
      ...(typeof qm.messageId === 'string' && qm.messageId
        ? {queuedMessageId: qm.messageId}
        : {}),
      kind: 'message',
      role: 'user',
      queued: true,
      text: qm.text,
      visuals: [],
    }))
    .filter((entry) => entry.text && (typeof entry.text !== 'string' || entry.text.trim()));
}

function previewOf(session, locale = 'en') {
  for (let i = session.entries.length - 1; i >= 0; i -= 1) {
    const entry = session.entries[i];
    const text = localizeDemoValue(entry?.text, locale);
    if (entry?.kind === 'message' && typeof text === 'string' && text.trim()) {
      const flat = text.replace(/\s+/g, ' ').trim();
      return flat.length > 72 ? `${flat.slice(0, 72)}…` : flat;
    }
  }
  return '';
}

function createDemoSchedule(baseMs) {
  return {
    running: [
      {
        id: 'demo-running-2',
        title: 'Survey harbor postmarks',
        repo: 'harbor-notes',
        bot: 'Scout',
        hostId: 'work-laptop',
        hostName: 'work-laptop',
        startedAt: baseMs - 25 * MINUTE,
      },
      {
        id: 'demo-running-1',
        title: 'Plan the weekend lighthouse route',
        repo: 'coast-guide',
        bot: 'Atlas',
        hostId: 'local',
        hostName: 'local',
        startedAt: baseMs - 12 * MINUTE,
      },
      {
        id: 'demo-running-3',
        title: 'Refresh demo workspace',
        repo: 'demo-ops',
        bot: null,
        hostId: 'local',
        hostName: 'local',
        startedAt: baseMs - 4 * MINUTE,
      },
    ],
    once: [
      {
        id: 'demo-once-1',
        title: 'Send lighthouse packing list',
        prompt: 'Draft the weekend packing list for the lighthouse tour and post it to the chat.',
        repo: 'coast-guide',
        bot: 'Atlas',
        hostId: 'local',
        hostName: 'local',
        dueAt: baseMs + 45 * MINUTE,
        nextRunAt: null,
        enabled: true,
        timezone: null,
      },
      {
        id: 'demo-once-2',
        title: 'Buy rooftop snacks',
        prompt: 'Pick up soda, cookies, and moon-phase snacks for Friday night.',
        repo: 'sky-snacks',
        bot: 'Nova',
        hostId: 'local',
        hostName: 'local',
        dueAt: baseMs + 3 * HOUR,
        nextRunAt: null,
        enabled: false,
        timezone: null,
      },
      {
        id: 'demo-once-3',
        title: 'Archive November notes',
        prompt: "Move last month's harbor notes into the archive folder.",
        repo: 'harbor-notes',
        bot: null,
        hostId: 'work-laptop',
        hostName: 'work-laptop',
        dueAt: baseMs + 26 * HOUR,
        nextRunAt: null,
        enabled: true,
        timezone: null,
      },
    ],
    recurring: [
      {
        id: 'demo-recurring-1',
        title: 'Hourly inbox check',
        prompt: 'Check the inbox and report anything that needs a decision.',
        repo: 'assistant-ops',
        bot: 'Atlas',
        hostId: 'local',
        hostName: 'local',
        dueAt: null,
        nextRunAt: baseMs + 20 * MINUTE,
        enabled: true,
        timezone: null,
      },
      {
        id: 'demo-recurring-2',
        title: 'Nightly cache cleanup',
        prompt: 'Clear old cache entries and report the space freed.',
        repo: 'assistant-ops',
        bot: 'Scout',
        hostId: 'local',
        hostName: 'local',
        dueAt: null,
        nextRunAt: baseMs + 8 * HOUR,
        enabled: false,
        timezone: null,
      },
    ],
  };
}

function findDemoScheduleTarget(schedule, id) {
  return (
    schedule.once.find((row) => row.id === id) ??
    schedule.recurring.find((row) => row.id === id) ??
    null
  );
}

export function createDemoRpcClient({now = Date.now} = {}) {
  const createdAt = now();
  const bots = Object.fromEntries(DEMO_BOTS.map((bot) => [bot.name, {...bot}]));
  const demoItems = createInitialItems(createdAt);
  const sessions = createInitialSessions(createdAt);
  const demoSchedule = createDemoSchedule(createdAt);
  const runningDetails = {
    'demo-running-1': {
      lastReport: demoText('Drafting the lighthouse route with ferry times and a backup plan.'),
      prompt: demoText(
        'Plan a relaxed weekend route to the old lighthouse, including ferry times, food stops, and a rainy-day backup.',
      ),
      pr: {number: 12, url: 'https://github.com/example/coast-guide/pull/12'},
      conversation: {
        hostId: 'local',
        hostName: 'local',
        sessionId: 'demo-atlas-gear',
        bot: 'Atlas',
        orcaBotId: 'bot-atlas',
      },
    },
    'demo-running-2': {
      lastReport: demoText('Comparing the morning and evening postmarks from the harbor letters.'),
      prompt: demoText('Survey the harbor postmarks and summarize any repeating marks.'),
      pr: null,
      conversation: {
        hostId: 'work-laptop',
        hostName: 'work-laptop',
        sessionId: 'demo-scout-stamps',
        bot: 'Scout',
        orcaBotId: 'bot-scout',
      },
    },
    'demo-running-3': {
      lastReport: demoText('Rebuilding the sample workspace files.'),
      prompt: demoText('Refresh the demo workspace so all sample screens stay consistent.'),
      pr: null,
      conversation: null,
    },
  };
  const finishedDetails = [
    {
      id: 'worktree:demo-harbor::pane-1',
      kind: 'worktree',
      title: 'Review harbor postmark notes',
      repo: 'harbor-notes',
      bot: 'Scout',
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      outcome: 'success',
      endedAt: createdAt - 20 * MINUTE,
      state: 'finished',
      startedAt: createdAt - 90 * MINUTE,
      lastReport: demoText('Postmark survey notes are ready with three new leads.'),
      prompt: demoText('Survey the harbor postmarks and summarize any repeating marks.'),
      pr: {number: 5, url: 'https://github.com/example/harbor-notes/pull/5'},
      conversation: {
        hostId: 'work-laptop',
        hostName: 'work-laptop',
        sessionId: 'demo-scout-stamps',
        bot: 'Scout',
        orcaBotId: 'bot-scout',
      },
    },
    {
      id: 'run:demo-auto-1:demo-run-1',
      kind: 'run',
      title: 'Send lighthouse packing list',
      repo: 'coast-guide',
      bot: 'Atlas',
      hostId: 'local',
      hostName: 'local',
      outcome: 'success',
      endedAt: createdAt - 35 * MINUTE,
      state: 'finished',
      startedAt: createdAt - 40 * MINUTE,
      lastReport: demoText('Packing list sent to chat with ferry times and rain gear.'),
      prompt: demoText(
        'Draft the weekend packing list for the lighthouse tour and post it to the chat.',
      ),
      pr: {number: 12, url: 'https://github.com/example/coast-guide/pull/12'},
      conversation: {
        hostId: 'local',
        hostName: 'local',
        sessionId: 'demo-atlas-gear',
        bot: 'Atlas',
        orcaBotId: 'bot-atlas',
      },
    },
    {
      id: 'run:demo-auto-2:demo-run-2',
      kind: 'run',
      title: 'Nightly cache cleanup',
      repo: 'assistant-ops',
      bot: 'Nova',
      hostId: 'local',
      hostName: 'local',
      outcome: 'failure',
      endedAt: createdAt - 2 * HOUR,
      state: 'finished',
      startedAt: createdAt - 2 * HOUR,
      lastReport: demoText('Could not start the bot because the workspace was locked.'),
      prompt: demoText('Clear old cache entries and report the space freed.'),
      pr: null,
      conversation: null,
    },
  ];
  const finishedRows = finishedDetails.map(
    ({state: _state, startedAt: _startedAt, lastReport: _lastReport, prompt: _prompt, pr: _pr, conversation: _conversation, ...row}) =>
      row,
  );
  const finishedPreview = finishedRows.filter((row) => row.kind === 'worktree');
  const demoTaskDetails = new Map();
  for (const row of demoSchedule.running) {
    const extra = runningDetails[row.id] ?? {
      lastReport: '',
      prompt: '',
      pr: null,
      conversation: null,
    };
    const detail = {
      ...row,
      kind: 'worktree',
      state: 'running',
      outcome: null,
      endedAt: null,
      ...extra,
    };
    demoTaskDetails.set(`${row.hostId}\n${row.id}`, detail);
  }
  for (const detail of finishedDetails) {
    demoTaskDetails.set(`${detail.hostId}\n${detail.id}`, detail);
  }
  let sequence = 100;

  function findSession(sessionId) {
    return sessions.get(sessionId) ?? null;
  }

  function findBotByOrcaId(orcaBotId) {
    return DEMO_BOTS.find((bot) => bot.orcaBotId === orcaBotId || bot.id === orcaBotId) ?? null;
  }

  function createSession(bot, isHome) {
    sequence += 1;
    const session = {
      sessionId: `demo-${bot.name.toLowerCase()}-${sequence}`,
      botId: bot.name,
      orcaBotId: bot.orcaBotId,
      title: isHome ? 'Home' : demoText('New thread'),
      isHome,
      live: 'idle',
      unread: false,
      updatedAtMs: now(),
      queuedMessages: [],
      submissions: [],
      entries: [],
    };
    sessions.set(session.sessionId, session);
    return session;
  }

  return {
    async fetchAllInbox(nowMs = now(), {locale = 'en'} = {}) {
      const items = demoItems.map(({updatedAtMs, ...item}) => {
        const decisions = item.decisions.map((decision) => ({
          ...decision,
          options: decision.options.map((option) => ({...option})),
        }));
        return {
          ...item,
          decisions,
          options: decisions[0]?.options ?? [],
          updatedAtMinutesAgo: minutesAgo(updatedAtMs, nowMs),
          updatedLabel: ageLabel(updatedAtMs, nowMs),
        };
      });
      items.sort(
        (a, b) => Number(b.unread) - Number(a.unread) || a.updatedAtMinutesAgo - b.updatedAtMinutesAgo,
      );
      const localized = localizeDemoValue(
        {
          bots: Object.fromEntries(Object.entries(bots).map(([key, bot]) => [key, {...bot}])),
          items,
          failedBots: [],
          offlineHosts: [],
        },
        locale,
      );
      const filePathsByUid = new Map();
      if (demoItems.some((item) => item.uid === 'demo-scout-letter')) {
        filePathsByUid.set('demo-scout-letter', [
          {name: DEMO_PDF_NAME, bytes: DEMO_PDF_BYTES},
        ]);
      }
      return {...localized, filePathsByUid, remoteAvatarBots: demoRemoteAvatarBots()};
    },

    async markItem({uid, seen, unread}) {
      const item = demoItems.find((entry) => entry.uid === uid);
      if (!item) return {};
      if (typeof unread === 'number') item.unread = true;
      else if (typeof seen === 'number') item.unread = false;
      return {};
    },

    async submitAnswer({orcaBotId, itemNumber, text}) {
      const index = demoItems.findIndex(
        (item) =>
          item.orcaBotId === orcaBotId &&
          (item.number === Number(itemNumber) || item.uid === String(itemNumber)),
      );
      if (index === -1) throw new Error('This item has already been answered');
      demoItems.splice(index, 1);
      void text;
      sequence += 1;
      return {eventId: `e-demo-${sequence}`};
    },

    async fetchAllChats(nowMs = now(), {locale = 'en'} = {}) {
      const groups = DEMO_BOTS.map((bot) => {
        const botSessions = Array.from(sessions.values())
          .filter((session) => session.botId === bot.name && !session.closed);
        const home = botSessions.find((session) => session.isHome) ?? null;
        const subSessions = botSessions
          .filter((session) => !session.isHome)
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        const summarize = (session) => ({
          sessionId: session.sessionId,
          title: session.isHome ? 'Home' : session.title,
          isHome: session.isHome,
          live: session.live === 'replying' || session.live === 'running' ? 'replying' : 'idle',
          unread: Boolean(session.unread),
          preview: previewOf(session, locale),
          updatedAtMs: session.updatedAtMs,
          updatedLabel: ageLabel(session.updatedAtMs, nowMs),
        });
        const homeChat = home ? summarize(home) : null;
        const subChats = subSessions.map(summarize);
        const unreadCount = (homeChat?.unread ? 1 : 0) + subChats.filter((chat) => chat.unread).length;
        const latestAtMs = Math.max(homeChat?.updatedAtMs ?? 0, subChats[0]?.updatedAtMs ?? 0);
        return {
          groupKey: `local::${bot.orcaBotId}`,
          botId: bot.name,
          orcaBotId: bot.orcaBotId,
          hostId: 'local',
          hostName: 'local',
          bot: {...bot},
          homeChat,
          subChats,
          unreadCount,
          latestAtMs,
        };
      });
      groups.sort(
        (a, b) => Number(b.unreadCount > 0) - Number(a.unreadCount > 0) || b.latestAtMs - a.latestAtMs,
      );
      return localizeDemoValue({groups, offlineHosts: []}, locale);
    },

    async fetchChatThread({sessionId, locale = 'en'}) {
      const session = findSession(sessionId);
      if (!session) throw new Error('Thread not found');
      return localizeDemoValue(
        {
          sessionId: session.sessionId,
          fence: 1,
          working: session.live === 'replying' || session.live === 'running',
          queuedMessageSendSupported: true,
          entries: [
            ...JSON.parse(JSON.stringify(session.entries)),
            ...demoQueuedEntries(session),
          ],
          submissions: Array.isArray(session.submissions)
            ? JSON.parse(JSON.stringify(session.submissions))
            : [],
          acknowledgedAt: 0,
        },
        locale,
      );
    },

    async sendChatMessage({sessionId, text, clientOperationId}) {
      const session = findSession(sessionId);
      if (!session) throw new Error('Thread not found');
      const sentText = String(text ?? '').trim();
      const clientMessageId =
        typeof clientOperationId === 'string' && clientOperationId.trim()
          ? clientOperationId.trim()
          : null;
      const timestamp = now();
      if (session.live === 'replying' || session.live === 'running') {
        sequence += 1;
        if (sentText) {
          if (!Array.isArray(session.queuedMessages)) session.queuedMessages = [];
          const queuedMessageId = `demo-queued-${sequence}`;
          session.queuedMessages.push({
            messageId: queuedMessageId,
            state: 'waiting',
            text: sentText,
          });
          if (clientMessageId) {
            if (!Array.isArray(session.submissions)) session.submissions = [];
            session.submissions.push({
              clientMessageId,
              dispatchState: 'pending',
              providerItemId: null,
              queuedMessageId,
            });
          }
        }
        session.updatedAtMs = timestamp;
        session.unread = false;
        return {operationId: `demo-op-${sequence}`};
      }
      sequence += 1;
      const sentNumber = clientMessageId ?? `demo-${sequence}`;
      const userId = `orca:${sentNumber}`;
      const assistantId = `demo-a-${sequence + 1}`;
      if (sentText) {
        session.entries.push({
          id: userId,
          kind: 'message',
          role: 'user',
          text: sentText,
          visuals: [],
        });
        if (clientMessageId) {
          if (!Array.isArray(session.submissions)) session.submissions = [];
          session.submissions.push({
            clientMessageId,
            dispatchState: 'accepted',
            providerItemId: `claude:${session.sessionId}:${sequence}`,
          });
        }
      }
      session.entries.push({
        id: assistantId,
        kind: 'message',
        role: 'assistant',
        text: replyForBot(session.botId),
        visuals: [],
      });
      session.updatedAtMs = timestamp;
      session.unread = false;
      return {operationId: `demo-op-${sequence}`};
    },

    async sendQueuedMessage({sessionId, messageId}) {
      const session = findSession(sessionId);
      if (!session) throw new Error('Thread not found');
      const queued = Array.isArray(session.queuedMessages) ? session.queuedMessages : [];
      const index = queued.findIndex(
        (qm) =>
          qm &&
          qm.messageId === messageId &&
          qm.state !== 'withdrawn' &&
          qm.state !== 'dispatched',
      );
      if (index === -1) throw new Error('Queued message not found');
      const [moved] = queued.splice(index, 1);
      sequence += 1;
      const submission = Array.isArray(session.submissions)
        ? session.submissions.find(
            (entry) =>
              entry &&
              entry.queuedMessageId === messageId &&
              entry.dispatchState === 'pending',
          )
        : null;
      const sentNumber = submission?.clientMessageId ?? `demo-${sequence}`;
      const userId = `orca:${sentNumber}`;
      session.entries.push({
        id: userId,
        kind: 'message',
        role: 'user',
        text: moved.text,
        visuals: [],
      });
      if (submission) {
        submission.dispatchState = 'accepted';
        submission.providerItemId = `claude:${session.sessionId}:${sequence}`;
      }
      session.updatedAtMs = now();
      session.unread = false;
      return {operationId: `demo-op-${sequence}`};
    },

    async openHomeChat({orcaBotId}) {
      const bot = findBotByOrcaId(orcaBotId);
      if (!bot) throw new Error('Bot not found');
      const existing = Array.from(sessions.values()).find(
        (session) => session.botId === bot.name && session.isHome,
      );
      if (existing) {
        existing.closed = false;
        return {sessionId: existing.sessionId};
      }
      return {sessionId: createSession(bot, true).sessionId};
    },

    async startBotSubChat({orcaBotId}) {
      const bot = findBotByOrcaId(orcaBotId);
      if (!bot) throw new Error('Bot not found');
      return {sessionId: createSession(bot, false).sessionId};
    },

    async closeBotSubChat({sessionId}) {
      const session = findSession(sessionId);
      if (session) session.closed = true;
      return {};
    },

    async markChatSeen({sessionId}) {
      const session = findSession(sessionId);
      if (session) session.unread = false;
      return {};
    },

    async transcribeVoice() {
      return {text: ''};
    },

    async readChatVisual() {
      throw new Error('Visuals are not loaded in demo mode');
    },

    async readChatAttachment() {
      throw new Error('Attachments are not loaded in demo mode');
    },

    async readRemoteBotAvatar({orcaBotId}) {
      return DEMO_BOT_AVATARS[orcaBotId] ?? null;
    },

    async fetchSchedule({locale = 'en'} = {}) {
      const once = [...demoSchedule.once].sort((a, b) => a.dueAt - b.dueAt);
      const recurring = [...demoSchedule.recurring].sort((a, b) => a.nextRunAt - b.nextRunAt);
      const localized = localizeDemoValue(
        {
          running: demoSchedule.running,
          once,
          recurring,
          finished: finishedPreview,
          offlineHosts: [],
          bots: Object.fromEntries(Object.entries(bots).map(([key, bot]) => [key, {...bot}])),
        },
        locale,
      );
      return {...localized, remoteAvatarBots: demoRemoteAvatarBots()};
    },

    async fetchScheduleFinished({locale = 'en'} = {}) {
      return localizeDemoValue(
        {finished: [...finishedRows], offlineHosts: []},
        locale,
      );
    },

    async fetchScheduleItemDetail({hostId = 'local', id, locale = 'en'} = {}) {
      const detail = demoTaskDetails.get(`${hostId}\n${id}`) ?? null;
      return detail ? localizeDemoValue({...detail}, locale) : null;
    },

    async updateScheduleAutomation({id, dueAt, enabled, memo}) {
      const target = findDemoScheduleTarget(demoSchedule, id);
      if (!target) throw new Error('Automation not found');
      if (dueAt !== undefined) target.dueAt = dueAt;
      if (enabled !== undefined) target.enabled = enabled;
      if (memo !== undefined) target.prompt = appendOwnerMemo(target.prompt, memo);
      return {automation: {...target}};
    },

    async runScheduleAutomation({id}) {
      const target = findDemoScheduleTarget(demoSchedule, id);
      if (!target) throw new Error('Automation not found');
      sequence += 1;
      return {runId: `demo-run-${sequence}`};
    },

    async removeScheduleAutomation({id}) {
      for (const list of [demoSchedule.once, demoSchedule.recurring]) {
        const index = list.findIndex((row) => row.id === id);
        if (index !== -1) {
          list.splice(index, 1);
          return {removed: true, id};
        }
      }
      return {removed: false, id};
    },
  };
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function roundUsd(value) {
  return Math.round(value * 100) / 100;
}

export function buildDemoUsage(nowMs = Date.now(), locale = 'en') {
  const pattern = [0, 1.4, 3.2, 0.8, 5.1, 2.2, 0.4, 6.3, 1.1, 0, 2.7];
  const days = [];
  const end = new Date(nowMs);
  end.setHours(12, 0, 0, 0);
  for (let offset = 27; offset >= 0; offset -= 1) {
    const date = new Date(end);
    date.setDate(end.getDate() - offset);
    const base = pattern[(offset * 3 + date.getDate()) % pattern.length];
    const claude = roundUsd(base * 0.55);
    const codex = roundUsd(base * 0.3 * (offset % 3 === 0 ? 0.4 : 1));
    const openCode = roundUsd(base * 0.15 * (offset % 4 === 1 ? 1.6 : 1));
    const byProvider = {};
    if (claude > 0) byProvider.Claude = claude;
    if (codex > 0) byProvider.Codex = codex;
    if (openCode > 0) byProvider['OpenCode Go'] = openCode;
    days.push({
      date: dateKey(date),
      totalUsd: roundUsd(claude + codex + openCode),
      byProvider,
    });
  }
  const total28dUsd = roundUsd(days.reduce((sum, day) => sum + day.totalUsd, 0));
  const dailyUsage = {
    todayUsd: days[days.length - 1]?.totalUsd ?? 0,
    yesterdayUsd: days[days.length - 2]?.totalUsd ?? 0,
    total28dUsd,
    days,
  };
  const recent = (name) =>
    days.slice(-7).map((day) => ({date: day.date, usd: day.byProvider[name] ?? 0}));
  const today = (name) => days[days.length - 1]?.byProvider[name] ?? 0;
  const yesterday = (name) => days[days.length - 2]?.byProvider[name] ?? 0;
  const providers = [
    {
      id: 'demo-claude',
      name: 'Claude',
      source: 'orca',
      configured: true,
      error: null,
      plan: 'Pro',
      hostName: 'demo',
      windows: [
        {
          id: '5h',
          label: '5h window',
          usedPercent: 34,
          resetsAt: nowMs + 2.5 * HOUR,
          windowMinutes: 300,
        },
        {
          id: 'weekly',
          label: 'Weekly',
          usedPercent: 58,
          resetsAt: nowMs + 3 * 24 * HOUR,
          windowMinutes: 7 * 24 * 60,
        },
      ],
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
      todayUsd: today('Claude'),
      yesterdayUsd: yesterday('Claude'),
      recentDaily: recent('Claude'),
      updatedAt: nowMs,
    },
    {
      id: 'demo-codex',
      name: 'Codex',
      source: 'orca',
      configured: true,
      error: null,
      plan: 'Plus',
      hostName: 'demo',
      windows: [
        {
          id: 'weekly',
          label: 'Weekly',
          usedPercent: 41,
          resetsAt: nowMs + 2 * 24 * HOUR,
          windowMinutes: 7 * 24 * 60,
        },
      ],
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
      todayUsd: today('Codex'),
      yesterdayUsd: yesterday('Codex'),
      recentDaily: recent('Codex'),
      updatedAt: nowMs,
    },
    {
      id: 'demo-opencode-go',
      name: 'OpenCode Go',
      source: 'orca',
      configured: true,
      error: null,
      plan: demoText('Monthly plan'),
      hostName: 'demo',
      windows: [
        {
          id: '5h',
          label: '5h window',
          usedPercent: 22,
          resetsAt: nowMs + 4 * HOUR,
          windowMinutes: 300,
        },
      ],
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
      todayUsd: today('OpenCode Go'),
      yesterdayUsd: yesterday('OpenCode Go'),
      recentDaily: recent('OpenCode Go'),
      updatedAt: nowMs,
    },
  ];
  return localizeDemoValue(
    {updatedAt: nowMs, indexing: false, pending: false, dailyUsage, providers},
    locale,
  );
}

export function createDemoUsageCollector({now = Date.now} = {}) {
  return async function collectDemoUsage({locale = 'en'} = {}) {
    return buildDemoUsage(now(), locale);
  };
}

export function createDemoDeferredStore() {
  let items = {};
  return {
    load() {
      return {...items};
    },
    save(next) {
      items = next && typeof next === 'object' ? {...next} : {};
    },
  };
}

export function createDemoPushCoordinator() {
  const pair = generateVapidKeyPair();
  const endpoints = new Set();
  return {
    publicKey: () => pair.publicKeyB64,
    async subscribe(rawData) {
      const endpoint = typeof rawData?.endpoint === 'string' ? rawData.endpoint.trim() : '';
      if (!endpoint) throw new Error('Invalid subscription data');
      endpoints.add(endpoint);
    },
    unsubscribe(rawData) {
      if (typeof rawData?.endpoint === 'string') endpoints.delete(rawData.endpoint);
    },
    isSubscribed(rawData) {
      return typeof rawData?.endpoint === 'string' && endpoints.has(rawData.endpoint);
    },
    async sendTest() {
      return {status: 400, ok: false, error: 'Test notifications are not sent in demo mode'};
    },
    async scanOnce() {},
    async markHandled() {},
  };
}
