import type { Page } from '@playwright/test';

const DEV_PORT = process.env.QA_PORT ?? '5180';
const GRAPHICS_FLAGS =
  process.platform === 'darwin'
    ? ['--use-angle=metal', '--enable-gpu']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const WARM_UP_MS = 3000;
const DRAIN_MS = 5000;
const RELOAD_SOCKET = /^ws/;

type FrameState = Parameters<Window['wmitVideo']['apply']>[0];

export const BROWSER_FLAGS = [
  ...GRAPHICS_FLAGS,
  '--ignore-gpu-blocklist',
  '--disable-frame-rate-limit',
];

export async function openDirectedPage(page: Page, path: string): Promise<void> {
  await page.routeWebSocket(RELOAD_SOCKET, () => undefined);
  await page.clock.install();
  await page.goto(`http://localhost:${DEV_PORT}/${path}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.wmitDirector !== undefined);
  await page.evaluate(() => document.fonts.ready);
}

export async function holdClock(page: Page): Promise<void> {
  await page.waitForTimeout(WARM_UP_MS);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + DRAIN_MS);
}

export async function showFrame(
  page: Page,
  frame: FrameState,
  frameMilliseconds: number,
): Promise<void> {
  await page.evaluate((state) => window.wmitVideo.apply(state), frame);
  await page.clock.runFor(frameMilliseconds);
  await page.evaluate((step) => window.wmitVideo.flush(step), frameMilliseconds);
}
