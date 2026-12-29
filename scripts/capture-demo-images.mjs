#!/usr/bin/env node
// Capture the static --demo screens in real Chrome and write the split, banner and listing images to docs/images/.
// Usage: node scripts/capture-demo-images.mjs
import {mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {startCli} from '../server/cli.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const OUT_DIR = join(ROOT, 'docs', 'images');
const MOBILE = {width: 390, height: 844};
const BACKGROUND = '#edf1f5';

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => resolve(address.port));
    });
  });
}

function quietStream() {
  return {write() {}};
}

async function settle(page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
}

async function openPage(browser, viewport, deviceScaleFactor, base) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
    colorScheme: 'light',
    locale: 'en-US',
  });
  const page = await context.newPage();
  await page.goto(`${base}?lang=en`, {waitUntil: 'networkidle'});
  await settle(page);
  return {context, page};
}

async function captureInboxList(browser, base, outputPath) {
  const {context, page} = await openPage(browser, MOBILE, 2, base);
  await page.waitForSelector('.talk-list-entry');
  await settle(page);
  await page.screenshot({path: outputPath});
  await context.close();
}

async function captureChats(browser, base, outputPath) {
  const {context, page} = await openPage(browser, MOBILE, 2, base);
  await page.locator('.footer-nav-btn', {hasText: 'Chats'}).click();
  await page.waitForSelector('.bot-home-row');
  await page.locator('.bot-home-row', {hasText: 'Scout'}).click();
  await page.waitForSelector('.chat-unread-divider');
  await settle(page);
  await page.screenshot({path: outputPath});
  await context.close();
}

async function captureSplit(browser, base, outputPath, viewport, deviceScaleFactor) {
  const {context, page} = await openPage(browser, viewport, deviceScaleFactor, base);
  await page.waitForSelector('.reply-dock');
  await page.waitForSelector('.talk-row.talk-row-unread');
  await settle(page);
  await page.screenshot({path: outputPath});
  await context.close();
}

async function captureCover(browser, base, outputPath) {
  const height = 535;
  const gapTop = 96;
  const context = await browser.newContext({
    viewport: {width: 390, height},
    deviceScaleFactor: 4,
    colorScheme: 'light',
    locale: 'en-US',
  });
  const page = await context.newPage();
  await page.goto(`${base}?lang=en`, {waitUntil: 'networkidle'});
  await page.locator('.talk-list-entry').first().click();
  await page.waitForSelector('.reply-dock');
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const geometry = await page.evaluate(() => {
    const card = document.querySelector('.bubble-question')?.getBoundingClientRect();
    let previous = 0;
    for (const bubble of document.querySelectorAll('.bubble')) {
      const rect = bubble.getBoundingClientRect();
      if (
        !bubble.classList.contains('bubble-question') &&
        card &&
        rect.bottom <= card.top &&
        rect.bottom > previous
      ) {
        previous = rect.bottom;
      }
    }
    return {previous, cardTop: card?.top ?? 0};
  });
  const screenshot = await page.screenshot();
  await context.close();
  const top = (geometry.previous + geometry.cardTop) / 2;
  const scale = (1000 - gapTop) / (height - top);
  const phoneWidth = Math.round(390 * scale);
  const askSrc = `data:image/png;base64,${screenshot.toString('base64')}`;
  const coverHtml = `<!doctype html>
<html><head><meta charset="utf-8"><style>
  html, body { margin: 0; width: 1600px; height: 1000px; overflow: hidden; background: ${BACKGROUND}; }
  .phone { position: absolute; top: ${gapTop}px; bottom: 0; left: ${Math.round((1600 - phoneWidth) / 2)}px; width: ${phoneWidth}px; overflow: hidden; border-radius: 40px 40px 0 0; background: #fff; box-shadow: 0 14px 36px rgba(15, 23, 42, .18), 0 0 0 1px rgba(15, 23, 42, .08); }
  .phone img { position: absolute; display: block; width: 100%; top: ${-top * scale}px; }
</style></head>
<body><div class="phone"><img src="${askSrc}" alt=""></div></body></html>`;
  await renderHtml(browser, coverHtml, 1600, 1000, outputPath);
}

function dataUrl(file) {
  return `data:image/png;base64,${readFileSync(file).toString('base64')}`;
}

function phoneStageHtml({width, height, phoneWidth, leftX, rightX, top, leftSrc, rightSrc}) {
  const phoneHeight = Math.round((phoneWidth / MOBILE.width) * MOBILE.height);
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
  html, body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; background: ${BACKGROUND}; }
  .phone { position: absolute; top: ${top}px; width: ${phoneWidth}px; height: ${phoneHeight}px; overflow: hidden; border-radius: 22px; background: #fff; box-shadow: 0 14px 36px rgba(15, 23, 42, .18), 0 0 0 1px rgba(15, 23, 42, .08); }
  .phone.left { left: ${leftX}px; }
  .phone.right { left: ${rightX}px; }
  img { display: block; width: ${phoneWidth}px; height: ${phoneHeight}px; }
</style></head>
<body>
  <div class="phone left"><img src="${leftSrc}" alt=""></div>
  <div class="phone right"><img src="${rightSrc}" alt=""></div>
</body></html>`;
}

function bannerHtml({iconSrc, chatSrc}) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
  html, body { margin: 0; width: 1280px; height: 640px; overflow: hidden; background: ${BACKGROUND}; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif; color: #101828; }
  .left { position: absolute; left: 88px; top: 0; height: 640px; display: flex; flex-direction: column; justify-content: center; gap: 20px; }
  .brand { display: flex; align-items: center; gap: 22px; }
  .brand img { width: 96px; height: 96px; border-radius: 22px; box-shadow: 0 8px 22px rgba(15, 23, 42, .22); }
  .title { font-size: 64px; font-weight: 750; letter-spacing: -1.5px; line-height: 1.05; }
  .badge { align-self: flex-start; margin-left: 118px; font-size: 24px; font-weight: 600; letter-spacing: .2px; color: #475467; border: 1.5px solid #cbd5e1; border-radius: 999px; padding: 7px 18px; background: rgba(255,255,255,.6); }
  .phone { position: absolute; right: 104px; top: 42px; width: 330px; height: 715px; overflow: hidden; border-radius: 20px; background: #fff; box-shadow: 0 16px 40px rgba(15, 23, 42, .2), 0 0 0 1px rgba(15, 23, 42, .08); }
  .phone img { display: block; width: 330px; height: 715px; }
</style></head>
<body>
  <div class="left">
    <div class="brand"><img src="${iconSrc}" alt=""><div class="title">Orca Bot Chat</div></div>
    <div class="badge">unofficial</div>
  </div>
  <div class="phone"><img src="${chatSrc}" alt=""></div>
</body></html>`;
}

async function renderHtml(browser, html, width, height, outputPath) {
  const context = await browser.newContext({
    viewport: {width, height},
    deviceScaleFactor: 1,
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.setContent(html, {waitUntil: 'load'});
  await page.evaluate(() =>
    Promise.all(Array.from(document.images, (img) => img.decode().catch(() => {}))),
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({path: outputPath});
  await context.close();
}

const OUTPUTS = [
  'hero-1270x760.png',
  'needs-you-split-1270x760.png',
  'banner-1280x640.png',
  'listing-cover.png',
  'listing-split.png',
];

async function main() {
  mkdirSync(OUT_DIR, {recursive: true});
  const tmpDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-images-'));
  const homeDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-capture-home-'));
  const port = await freePort();
  const started = await startCli(['--demo', '--port', String(port)], {
    home: homeDir,
    stdout: quietStream(),
    stderr: quietStream(),
  });
  if (!started.server) {
    throw new Error(`Could not start the demo server (code=${started.code})`);
  }
  const base = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    const inboxPath = join(tmpDir, 'inbox.png');
    const chatsPath = join(tmpDir, 'chats.png');
    await captureInboxList(browser, base, inboxPath);
    await captureSplit(
      browser,
      base,
      join(OUT_DIR, 'needs-you-split-1270x760.png'),
      {width: 1270, height: 760},
      1,
    );
    await captureSplit(browser, base, join(OUT_DIR, 'listing-split.png'), {width: 1280, height: 800}, 2);
    await captureChats(browser, base, chatsPath);

    const chatSrc = dataUrl(chatsPath);
    const inboxSrc = dataUrl(inboxPath);

    const heroHtml = phoneStageHtml({
      width: 1270,
      height: 760,
      phoneWidth: 390,
      leftX: 180,
      rightX: 700,
      top: 40,
      leftSrc: chatSrc,
      rightSrc: inboxSrc,
    });
    await renderHtml(browser, heroHtml, 1270, 760, join(OUT_DIR, 'hero-1270x760.png'));

    await captureCover(browser, base, join(OUT_DIR, 'listing-cover.png'));

    const iconSrc = dataUrl(join(ROOT, 'plugin', 'web', 'icon-512.png'));
    await renderHtml(
      browser,
      bannerHtml({iconSrc, chatSrc}),
      1280,
      640,
      join(OUT_DIR, 'banner-1280x640.png'),
    );

    for (const file of OUTPUTS) {
      const size = Math.round(statSync(join(OUT_DIR, file)).size / 1024);
      console.log(`docs/images/${file} (${size} KiB)`);
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => started.server.close(resolve));
    rmSync(tmpDir, {recursive: true, force: true});
    rmSync(homeDir, {recursive: true, force: true});
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
