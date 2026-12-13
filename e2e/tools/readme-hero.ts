import { chromium } from '@playwright/test';

const [, , slug, phaseArg, outFile] = process.argv;
const DEV_PORT = process.env.QA_PORT ?? '5180';
const COLOR_SCHEME = process.env.QA_SCHEME === 'dark' ? 'dark' : 'light';
const VIEWPORT = { width: 1440, height: 900 };
const DEVICE_SCALE = 2;
const SETTLE_MS = 4000;
const FRAME_RADIUS = '14px';
const ROUNDED_FRAME = `
  html { clip-path: inset(0 round ${FRAME_RADIUS}); }
  html::after {
    content: '';
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    border: 2px solid var(--line-strong);
    border-radius: ${FRAME_RADIUS};
    pointer-events: none;
  }
`;
const SOFTWARE_WEBGL_FLAGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

if (!slug || !phaseArg || !outFile) {
  throw new Error('usage: node e2e/tools/readme-hero.ts <slug> <phase> <out.png>');
}

const browser = await chromium.launch({ args: SOFTWARE_WEBGL_FLAGS });
const page = await browser.newPage({
  viewport: VIEWPORT,
  deviceScaleFactor: DEVICE_SCALE,
  colorScheme: COLOR_SCHEME,
});
page.on('pageerror', (error) => console.error('pageerror', error.message));
await page.goto(`http://localhost:${DEV_PORT}/${slug}/`, { waitUntil: 'networkidle' });
await page.waitForSelector('#scene canvas');
const play = page.locator('[data-control="play"]');
if ((await play.getAttribute('data-playing')) === 'true') await play.click();
await page.locator('[data-control="scrubber"]').fill(phaseArg);
await page.addStyleTag({ content: ROUNDED_FRAME });
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: outFile, omitBackground: true });
console.log(`saved ${outFile} ${VIEWPORT.width}x${VIEWPORT.height} @${DEVICE_SCALE}x`);
await browser.close();
