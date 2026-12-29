#!/usr/bin/env node
// Capture the README demo GIFs from the --demo app in real Chrome, then encode them with ffmpeg.
// Usage: node scripts/capture-demo-gifs.mjs
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {startCli} from '../server/cli.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const OUT_DIR = join(ROOT, 'docs', 'images');
const VIEWPORT = {width: 390, height: 720};
const OUTPUT_WIDTH = 640;
const FPS = 12.5;
const FRAME_MS = 1000 / FPS;
const START_HOLD_MS = 1000;
const END_HOLD_MS = 2000;
const BACKGROUND = '#edf1f5';

const GIF_LIMITS = {
  'answer.gif': {maxBytes: 2.5 * 1024 * 1024, minMs: 10000, maxMs: 14000},
  'chats.gif': {maxBytes: 2.5 * 1024 * 1024, minMs: 8000, maxMs: 10000},
  'usage.gif': {maxBytes: 2.5 * 1024 * 1024, minMs: 6000, maxMs: 8000},
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function roundedPageCss() {
  return `
    html, body, #root { background: ${BACKGROUND} !important; }
    .theme-root.app-viewport { border-radius: 22px; overflow: hidden; }
    #demo-tap-circle {
      position: fixed;
      z-index: 99999;
      pointer-events: none;
      width: 42px;
      height: 42px;
      margin: -21px 0 0 -21px;
      border-radius: 50%;
      background: rgba(15, 23, 42, 0.3);
      opacity: 0;
      transition: opacity 80ms ease;
    }
  `;
}

async function installTapCircle(page) {
  await page.evaluate(() => {
    const el = document.createElement('div');
    el.id = 'demo-tap-circle';
    document.body.appendChild(el);
    window.__showDemoTap = (x, y) => {
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.opacity = '1';
    };
    window.__hideDemoTap = () => {
      el.style.opacity = '0';
    };
  });
}

async function tap(page, locator, {pre = 360, post = 140} = {}) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error('Tap target is not visible');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.evaluate(([px, py]) => window.__showDemoTap(px, py), [x, y]);
  await sleep(pre);
  await page.mouse.click(x, y);
  await sleep(post);
  await page.evaluate(() => window.__hideDemoTap());
}

async function smoothScroll(
  page,
  selector,
  {toBottom = false, toTop = false, durationMs = 700, steps = 8} = {},
) {
  const geometry = await page.evaluate(
    ({selector, toBottom, toTop}) => {
      const el = document.querySelector(selector);
      if (!el) throw new Error(`Scroll target not found: ${selector}`);
      const start = el.scrollTop;
      const target = toBottom ? el.scrollHeight - el.clientHeight : toTop ? 0 : start;
      return {start, target};
    },
    {selector, toBottom, toTop},
  );
  const stepMs = durationMs / steps;
  for (let step = 1; step <= steps; step += 1) {
    const progress = step / steps;
    const eased = progress * (2 - progress);
    const top = geometry.start + (geometry.target - geometry.start) * eased;
    await page.evaluate(
      ({selector, top}) => {
        const el = document.querySelector(selector);
        if (el) el.scrollTop = top;
      },
      {selector, top},
    );
    await sleep(stepMs);
  }
}

async function capturePng(cdp) {
  const {data} = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    clip: {x: 0, y: 0, width: VIEWPORT.width, height: VIEWPORT.height, scale: 2},
  });
  return Buffer.from(data, 'base64');
}

class FrameRecorder {
  constructor(cdp) {
    this.cdp = cdp;
    this.frames = [];
    this.running = false;
    this.startedAt = 0;
    this.nextAt = 0;
    this.loopPromise = null;
    this.durationMs = 0;
  }

  async capture() {
    return capturePng(this.cdp);
  }

  async start() {
    this.running = true;
    this.frames = [];
    this.startedAt = performance.now();
    const first = await this.capture();
    this.frames.push({ts: 0, buffer: first});
    this.nextAt = FRAME_MS;
    this.loopPromise = this.captureLoop();
  }

  async captureLoop() {
    while (this.running) {
      const wait = this.startedAt + this.nextAt - performance.now();
      if (wait > 0) await sleep(wait);
      if (!this.running) break;
      const ts = performance.now() - this.startedAt;
      const buffer = await this.capture();
      this.frames.push({ts, buffer});
      this.nextAt += FRAME_MS;
      if (this.nextAt < ts) this.nextAt = ts + FRAME_MS;
    }
  }

  async stop() {
    this.running = false;
    if (this.loopPromise) await this.loopPromise;
    this.durationMs = performance.now() - this.startedAt;
    return this.durationMs;
  }

  writeFrames(dir, initialFrame, finalFrame) {
    const initialCount = Math.round(START_HOLD_MS / FRAME_MS);
    const finalCount = Math.round(END_HOLD_MS / FRAME_MS);
    const motionCount = Math.max(1, Math.round(this.durationMs / FRAME_MS));
    let index = 0;
    const writeFrame = (buffer) => {
      index += 1;
      writeFileSync(join(dir, `frame-${String(index).padStart(4, '0')}.png`), buffer);
    };
    for (let i = 0; i < initialCount; i += 1) writeFrame(initialFrame);
    for (let i = 0; i < motionCount; i += 1) {
      const target = i * FRAME_MS;
      let bestIndex = 0;
      let bestDelta = Infinity;
      for (let frameIndex = 0; frameIndex < this.frames.length; frameIndex += 1) {
        const delta = Math.abs(this.frames[frameIndex].ts - target);
        if (delta < bestDelta) {
          bestDelta = delta;
          bestIndex = frameIndex;
        }
      }
      writeFrame(this.frames[bestIndex].buffer);
    }
    for (let i = 0; i < finalCount; i += 1) writeFrame(finalFrame);
    const frameCount = index;
    return {frameCount, durationMs: frameCount * FRAME_MS};
  }
}

function encodeGif(framesDir, outputPath) {
  const normalizedDir = join(framesDir, 'normalized');
  mkdirSync(normalizedDir, {recursive: true});
  const normalizeResult = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-framerate',
      String(FPS),
      '-start_number',
      '1',
      '-i',
      join(framesDir, 'frame-%04d.png'),
      '-pix_fmt',
      'rgb24',
      join(normalizedDir, 'frame-%04d.png'),
    ],
    {encoding: 'utf8'},
  );
  if (normalizeResult.status !== 0) {
    throw new Error(`ffmpeg frame normalization failed: ${normalizeResult.stderr}`);
  }
  const palettePath = join(framesDir, 'palette.png');
  const paletteResult = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-filter_threads',
      '1',
      '-threads',
      '1',
      '-framerate',
      String(FPS),
      '-start_number',
      '1',
      '-i',
      join(normalizedDir, 'frame-%04d.png'),
      '-vf',
      `scale=${OUTPUT_WIDTH}:-2:flags=lanczos,palettegen=max_colors=256:stats_mode=diff`,
      palettePath,
    ],
    {encoding: 'utf8'},
  );
  if (paletteResult.status !== 0) {
    throw new Error(`ffmpeg palettegen failed: ${paletteResult.stderr}`);
  }
  const gifResult = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-filter_threads',
      '1',
      '-filter_complex_threads',
      '1',
      '-threads',
      '1',
      '-framerate',
      String(FPS),
      '-start_number',
      '1',
      '-i',
      join(normalizedDir, 'frame-%04d.png'),
      '-i',
      palettePath,
      '-filter_complex',
      `[0:v]scale=${OUTPUT_WIDTH}:-2:flags=lanczos[scaled];[scaled][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
      '-loop',
      '0',
      outputPath,
    ],
    {encoding: 'utf8'},
  );
  if (gifResult.status !== 0) {
    throw new Error(`ffmpeg paletteuse failed: ${gifResult.stderr}`);
  }
  return {palettePath};
}

async function createGifPage(browser, base, prepare) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    colorScheme: 'light',
    locale: 'en-US',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${base}?lang=en`, {waitUntil: 'networkidle'});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector('.talk-list-entry');
  if (prepare) await prepare(page);
  await page.addStyleTag({content: roundedPageCss()});
  await installTapCircle(page);
  const cdp = await context.newCDPSession(page);
  return {context, page, cdp};
}

async function saveGif(recorder, workDir, fileName, initialFrame, finalFrame) {
  const framesDir = join(workDir, fileName.replace(/\.gif$/, ''));
  mkdirSync(framesDir, {recursive: true});
  const {frameCount, durationMs} = recorder.writeFrames(framesDir, initialFrame, finalFrame);
  const outputPath = join(OUT_DIR, fileName);
  encodeGif(framesDir, outputPath);
  const bytes = statSync(outputPath).size;
  const limits = GIF_LIMITS[fileName];
  if (bytes > limits.maxBytes) {
    throw new Error(`${fileName} is ${bytes} bytes, above ${limits.maxBytes}`);
  }
  if (durationMs < limits.minMs || durationMs > limits.maxMs) {
    throw new Error(
      `${fileName} is ${(durationMs / 1000).toFixed(2)}s, outside ${limits.minMs / 1000}-${limits.maxMs / 1000}s`,
    );
  }
  return {fileName, bytes, durationMs, frameCount};
}

async function captureAnswer(browser, base, workDir) {
  const {context, page, cdp} = await createGifPage(browser, base);
  try {
    await page.waitForSelector('.talk-list-entry');
    const initialFrame = await capturePng(cdp);
    const recorder = new FrameRecorder(cdp);
    await recorder.start();

    await tap(page, page.locator('.talk-list-entry').first(), {pre: 380, post: 140});
    await page.waitForSelector('.reply-choice-btn');
    await sleep(1900);
    await tap(page, page.locator('.reply-choice-btn').first(), {pre: 440, post: 140});
    await page.waitForSelector('.talk-list-entry');
    await sleep(650);

    await tap(page, page.locator('.talk-list-entry').first(), {pre: 360, post: 140});
    await page.waitForSelector('.reply-choice-btn');
    await sleep(1800);
    await tap(page, page.locator('.reply-choice-btn').first(), {pre: 440, post: 140});
    await page.waitForSelector('.talk-list-entry');
    await sleep(360);

    await recorder.stop();
    const finalFrame = await capturePng(cdp);
    return await saveGif(recorder, workDir, 'answer.gif', initialFrame, finalFrame);
  } finally {
    await context.close();
  }
}

async function captureChats(browser, base, workDir) {
  const {context, page, cdp} = await createGifPage(browser, base, async (page) => {
    await page.locator('.footer-nav-btn', {hasText: 'Chats'}).click();
    await page.waitForSelector('.bot-home-row');
    await sleep(450);
  });
  try {
    const initialFrame = await capturePng(cdp);
    const recorder = new FrameRecorder(cdp);
    await recorder.start();

    await tap(page, page.locator('.bot-home-row', {hasText: 'Scout'}), {
      pre: 360,
      post: 140,
    });
    await page.waitForSelector('.chat-composer-input');
    await sleep(2000);

    await tap(page, page.locator('.chat-composer-input'), {pre: 320, post: 140});
    await page.keyboard.type('Sounds good!', {delay: 45});
    await sleep(150);
    await tap(page, page.locator('button[aria-label="Send message"]'), {pre: 380, post: 140});
    await sleep(350);
    await page.waitForFunction(
      () => document.body.innerText.includes('Understood, added to the case notes.'),
      null,
      {timeout: 6000},
    );
    await sleep(360);

    await recorder.stop();
    const finalFrame = await capturePng(cdp);
    return await saveGif(recorder, workDir, 'chats.gif', initialFrame, finalFrame);
  } finally {
    await context.close();
  }
}

async function captureUsage(browser, base, workDir) {
  const {context, page, cdp} = await createGifPage(browser, base, async (page) => {
    await page.locator('.footer-nav-btn', {hasText: 'Usage'}).click();
    await page.waitForSelector('.usage-scroller');
    await page.waitForFunction(() => /Last 28d/.test(document.body.innerText));
    await sleep(600);
  });
  try {
    const initialFrame = await capturePng(cdp);
    const recorder = new FrameRecorder(cdp);
    await recorder.start();

    await smoothScroll(page, '.usage-scroller', {
      toBottom: true,
      durationMs: 650,
      steps: 9,
    });
    await sleep(1400);
    await tap(
      page,
      page.locator('.usage-card').nth(1).locator('[role="switch"]'),
      {pre: 440, post: 140},
    );
    await page.waitForSelector('.usage-card-excluded');
    await smoothScroll(page, '.usage-scroller', {toTop: true, durationMs: 600, steps: 8});
    await sleep(360);

    await recorder.stop();
    const finalFrame = await capturePng(cdp);
    return await saveGif(recorder, workDir, 'usage.gif', initialFrame, finalFrame);
  } finally {
    await context.close();
  }
}

async function main() {
  mkdirSync(OUT_DIR, {recursive: true});
  const workDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-gifs-'));
  const homeDir = mkdtempSync(join(tmpdir(), 'orca-bot-chat-gifs-home-'));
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
    const outputs = [];
    outputs.push(await captureAnswer(browser, base, workDir));
    outputs.push(await captureChats(browser, base, workDir));
    outputs.push(await captureUsage(browser, base, workDir));
    let totalBytes = 0;
    for (const output of outputs) {
      totalBytes += output.bytes;
      console.log(
        `docs/images/${output.fileName} (${Math.round(output.bytes / 1024)} KiB, ${(output.durationMs / 1000).toFixed(2)}s, ${output.frameCount} frames)`,
      );
    }
    if (totalBytes > 6 * 1024 * 1024) {
      throw new Error(`The three GIFs total ${totalBytes} bytes, above 6 MB`);
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => started.server.close(resolve));
    rmSync(workDir, {recursive: true, force: true});
    rmSync(homeDir, {recursive: true, force: true});
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
