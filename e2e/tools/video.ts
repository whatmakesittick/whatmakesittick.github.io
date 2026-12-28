import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { languagePath } from '../../src/core/i18n/paths.ts';
import type { CDPSession, Page } from '@playwright/test';
import { captionAt, chapterList, phrasesOf, subtitles } from './video/captions.ts';
import { contactSheet } from './video/contactSheet.ts';
import { startEncoder } from './video/encoder.ts';
import { narrate } from './video/narration.ts';
import { addSoundtrack } from './video/soundtrack.ts';
import { installStage } from './video/stage.ts';
import {
  cameraState,
  cuesOf,
  MILLISECONDS_PER_SECOND,
  parseScript,
  timeShots,
  totalFrames,
} from './video/storyboard.ts';
import type { Layout, Storyboard } from './video/storyboard.ts';

const DEV_PORT = process.env.QA_PORT ?? '5180';
const GRAPHICS_FLAGS =
  process.platform === 'darwin'
    ? ['--use-angle=metal', '--enable-gpu']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const BROWSER_FLAGS = [...GRAPHICS_FLAGS, '--ignore-gpu-blocklist', '--disable-frame-rate-limit'];
const WARM_UP_MS = 3000;
const DRAIN_MS = 1000;
const FINAL = { fps: 60, shrink: 1, quality: 16, preset: 'slow', image: 'png' } as const;
const DRAFT = { fps: 30, shrink: 0.5, quality: 24, preset: 'veryfast', image: 'jpeg' } as const;
const SCHEME = 'dark';
const PROGRESS_EVERY = 120;
const VOICE_FOLDER = 'voice';
const VIDEO_SUFFIX = '.mp4';
const SCENE_SELECTOR = '#scene';
const EXPAND_SELECTOR = '[data-control="expand"]';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { draft: { type: 'boolean', default: false } },
});
const [storyboardFile, outFile] = positionals;
if (!storyboardFile || !outFile?.endsWith(VIDEO_SUFFIX)) {
  throw new Error('usage: node e2e/tools/video.ts <storyboard.json> <out.mp4> [--draft]');
}
const { fps, shrink, quality, preset, image } = values.draft ? DRAFT : FINAL;

function stageCss({ hidden, safe, labelSize }: Layout): string {
  const insets = Object.entries(safe)
    .filter(([, inset]) => inset > 0)
    .map(([side, inset]) => `--scene-safe-${side}: ${inset}px !important;`);
  return `
    ${hidden.join(', ')} { display: none !important }
    ${SCENE_SELECTOR} { ${insets.join(' ')} }
    .scene-label { font-size: ${labelSize}px }
    .scene-label__text { padding: 0.23em 0.62em; border-radius: 0.23em; font-size: inherit }
    .scene-label__dot { left: -0.31em; top: -0.31em; width: 0.62em; height: 0.62em }
    .scene-label__leader { height: 0.08em }
  `;
}

async function requireOnPage(page: Page, selectors: readonly string[]): Promise<void> {
  const missing = await page.evaluate(
    (wanted) => wanted.filter((selector) => !document.querySelector(selector)),
    selectors,
  );
  if (missing.length > 0) throw new Error(`the page has no ${missing.join(', ')}`);
}

async function openStage(page: Page, storyboard: Storyboard): Promise<void> {
  const { slug, language, layout } = storyboard;
  await page.addInitScript(() => {
    Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false });
  });
  await page.clock.install();
  await page.goto(`http://localhost:${DEV_PORT}/${languagePath(language, slug)}`, {
    waitUntil: 'networkidle',
  });
  await page.waitForFunction(() => window.wmitDirector !== undefined);
  await page.evaluate(() => document.fonts.ready);
  await requireOnPage(page, [...layout.hidden, SCENE_SELECTOR, EXPAND_SELECTOR]);
  await page.locator(EXPAND_SELECTOR).click();
  await page.addStyleTag({ content: stageCss(layout) });
  await page.waitForTimeout(WARM_UP_MS);
  await page.clock.pauseAt(Date.now() + DRAIN_MS);
  await page.evaluate(installStage, { captions: layout.captions, readout: storyboard.readout });
}

async function capture(cdp: CDPSession, { width, height, scale }: Layout): Promise<Buffer> {
  const { data } = await cdp.send('Page.captureScreenshot', {
    format: image,
    optimizeForSpeed: true,
    clip: { x: 0, y: 0, width, height, scale: scale * shrink },
  });
  return Buffer.from(data, 'base64');
}

const script = parseScript(JSON.parse(readFileSync(storyboardFile, 'utf8')));
const speech = await narrate(script, `${dirname(outFile)}/${VOICE_FOLDER}`);
const storyboard = timeShots(script, speech, fps);
const cues = cuesOf(storyboard);
const silentFile = outFile.replace(VIDEO_SUFFIX, `.silent${VIDEO_SUFFIX}`);
const frameMilliseconds = MILLISECONDS_PER_SECOND / fps;

const phrases = phrasesOf(cues);
const total = totalFrames(storyboard);

async function record(page: Page, pageErrors: readonly Error[]): Promise<void> {
  const { width, height, scale } = storyboard.layout;
  const cdp = await page.context().newCDPSession(page);
  const encoder = startEncoder({
    outFile: silentFile,
    fps,
    width: Math.round(width * scale * shrink),
    height: Math.round(height * scale * shrink),
    quality,
    preset,
  });
  const started = Date.now();
  let done = 0;
  try {
    for (const shot of storyboard.shots) {
      await page.evaluate((setup) => window.wmitVideo.beginShot(setup), shot);
      for (let index = 0; index < shot.frames; index += 1) {
        const frame = {
          ...cameraState(shot, index, fps),
          caption: captionAt(phrases, shot.start + index / fps),
        };
        await page.evaluate((state) => window.wmitVideo.apply(state), frame);
        await page.clock.runFor(frameMilliseconds);
        await page.evaluate((step) => window.wmitVideo.flush(step), frameMilliseconds);
        const [failure] = pageErrors;
        if (failure) throw new Error(`the page failed in shot ${shot.id}: ${failure.message}`);
        await encoder.write(await capture(cdp, storyboard.layout));
        done += 1;
        if (done % PROGRESS_EVERY === 0) {
          const rate = (Date.now() - started) / done;
          console.log(`${done}/${total} frames, ${Math.round(rate)} ms each, shot ${shot.id}`);
        }
      }
    }
    await encoder.finish();
  } catch (error) {
    await encoder.abort();
    rmSync(silentFile, { force: true });
    throw error;
  }
}

const browser = await chromium.launch({
  args: BROWSER_FLAGS,
  executablePath: process.env.QA_BROWSER,
});
try {
  const { width, height, scale } = storyboard.layout;
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
    colorScheme: SCHEME,
  });
  const pageErrors: Error[] = [];
  page.on('pageerror', (error) => pageErrors.push(error));
  await openStage(page, storyboard);
  await record(page, pageErrors);
} finally {
  await browser.close();
}
if (cues.length > 0) {
  await addSoundtrack(silentFile, cues, outFile);
  rmSync(silentFile);
  writeFileSync(outFile.replace(VIDEO_SUFFIX, '.srt'), subtitles(cues));
} else {
  renameSync(silentFile, outFile);
}
await contactSheet(outFile, outFile.replace(VIDEO_SUFFIX, '.sheet.png'), total / fps);
const chapters = chapterList(storyboard);
if (chapters) writeFileSync(outFile.replace(VIDEO_SUFFIX, '.chapters.txt'), `${chapters}\n`);
console.log(`saved ${outFile}: ${total} frames at ${fps} fps, ${(total / fps).toFixed(1)} s`);
