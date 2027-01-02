import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import type { CDPSession, Page } from '@playwright/test';
import { CARD_CLIP_FILE } from '../../src/core/manifest.ts';
import { COVER_SIZE } from '../../src/site/catalogueMarkup.ts';
import { CLIP, cardFrame, dissolveFrames, parseCard, shotSetup } from './video/cardClip.ts';
import type { CardScript } from './video/cardClip.ts';
import { BROWSER_FLAGS, holdClock, openDirectedPage, showFrame } from './video/directedPage.ts';
import { ffmpeg } from './video/ffmpeg.ts';
import { installStage } from './video/stage.ts';
import { MILLISECONDS_PER_SECOND } from './video/storyboard.ts';

const EXPLAINERS = 'explainers';
const CARD_FILE = 'card.json';
const COVER_FILE = 'cover.webp';
const VIEWPORT = { width: 1600, height: 900 };
const CLIP_SIZE = '640:480';
const CLIP_QUALITY = 27;
const PEAK_RATE = '640k';
const COVER_QUALITY = 85;
const PATIENCE_MS = 600_000;
const FRAME_MS = MILLISECONDS_PER_SECOND / CLIP.fps;
const BARE_SCENE =
  '[data-gauge], [data-dock], .scene-label, .stage-expand { display: none !important }';
const BT709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];

const slugs = process.argv.slice(2);
if (slugs.length === 0) throw new Error('usage: node e2e/tools/card.ts <slug>...');

type Clip = { x: number; y: number; width: number; height: number; scale: number };

async function sceneClip(page: Page): Promise<Clip> {
  const box = await page.locator('#scene').boundingBox();
  if (!box) throw new Error('the stage has no box');
  const height = (box.width * COVER_SIZE.height) / COVER_SIZE.width;
  return {
    x: box.x,
    y: box.y + (box.height - height) / 2,
    width: box.width,
    height,
    scale: COVER_SIZE.width / box.width,
  };
}

async function capture(cdp: CDPSession, clip: Clip, format: 'png' | 'webp'): Promise<Buffer> {
  const { data } = await cdp.send('Page.captureScreenshot', {
    format,
    clip,
    ...(format === 'webp' ? { quality: COVER_QUALITY } : { optimizeForSpeed: true }),
  });
  return Buffer.from(data, 'base64');
}

async function encode(frames: string, dissolve: number, outFile: string): Promise<void> {
  const source = `[0]scale=${CLIP_SIZE}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p`;
  const seconds = dissolve / CLIP.fps;
  const loop = dissolve
    ? `${source},split[a][b];[a]trim=end_frame=${CLIP.frames}[main];` +
      `[b]trim=start_frame=${CLIP.frames},setpts=PTS-STARTPTS[tail];` +
      `[tail][main]xfade=duration=${seconds}:offset=0`
    : source;
  await ffmpeg([
    ...['-framerate', String(CLIP.fps), '-i', join(frames, '%03d.png')],
    ...['-filter_complex', loop, '-frames:v', String(CLIP.frames)],
    ...['-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(CLIP_QUALITY)],
    ...['-maxrate', PEAK_RATE, '-bufsize', PEAK_RATE],
    ...[...BT709, '-movflags', '+faststart', outFile],
  ]);
}

async function render(page: Page, slug: string, card: CardScript, frames: string): Promise<void> {
  const publicFolder = join(EXPLAINERS, slug, 'public');
  const dissolve = dissolveFrames(card);
  const coverFrame = dissolve ? CLIP.frames : 0;
  await openDirectedPage(page, `${slug}/`);
  await page.addStyleTag({ content: BARE_SCENE });
  await holdClock(page);
  await page.evaluate(installStage, { captions: null });
  const clip = await sceneClip(page);
  const cdp = await page.context().newCDPSession(page);
  const show = (index: number) =>
    showFrame(page, { ...cardFrame(card, index), caption: null }, FRAME_MS);

  const { phase } = cardFrame(card, -CLIP.warmUpFrames);
  await page.evaluate((setup) => window.wmitVideo.beginShot(setup), {
    ...shotSetup(card),
    phase: phase === null ? undefined : ([phase, phase] as [number, number]),
  });
  for (let index = -CLIP.warmUpFrames; index < 0; index += 1) await show(index);
  for (let index = 0; index < CLIP.frames + dissolve; index += 1) {
    await show(index);
    const name = `${String(index).padStart(3, '0')}.png`;
    writeFileSync(join(frames, name), await capture(cdp, clip, 'png'));
    if (index === coverFrame)
      writeFileSync(join(publicFolder, COVER_FILE), await capture(cdp, clip, 'webp'));
  }
  await encode(frames, dissolve, join(publicFolder, CARD_CLIP_FILE));
}

const browser = await chromium.launch({
  args: BROWSER_FLAGS,
  executablePath: process.env.QA_BROWSER,
});
try {
  for (const slug of slugs) {
    const card = parseCard(JSON.parse(readFileSync(join(EXPLAINERS, slug, CARD_FILE), 'utf8')));
    const frames = mkdtempSync(join(tmpdir(), `card-${slug}-`));
    const page = await browser.newPage({ viewport: VIEWPORT, colorScheme: 'dark' });
    page.setDefaultTimeout(PATIENCE_MS);
    page.on('pageerror', (error) => console.error(slug, error.message));
    await render(page, slug, card, frames);
    await page.close();
    rmSync(frames, { recursive: true });
    console.log(`saved the cover and the clip of ${slug}`);
  }
} finally {
  await browser.close();
}
