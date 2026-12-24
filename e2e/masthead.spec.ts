import type { Page } from '@playwright/test';
import { YOUTUBE_URL } from '../vite/site.ts';
import { openAbout, openCatalogue, openExplainer } from './driver.ts';
import { expect, test } from './fixtures.ts';
import { hasHorizontalOverflow, isEyebrowBesideControls, mastheadProblems } from './probes.ts';
import { discoverExplainers } from './site.ts';

const VIEWPORT_HEIGHT = 900;
const PHONE_WIDTHS = [320, 360, 390];
const WIDE_WIDTHS = [820, 1440];
const CHANNEL_LABEL = 'YouTube channel';

const [{ slug: EXPLAINER_SLUG }] = discoverExplainers();
const PAGES: Record<string, (page: Page) => Promise<unknown>> = {
  catalogue: openCatalogue,
  about: openAbout,
  [EXPLAINER_SLUG]: (page) => openExplainer(page, EXPLAINER_SLUG),
};

test.skip(({ isMobile }) => isMobile, 'the test sets its own widths');

for (const [name, open] of Object.entries(PAGES)) {
  for (const width of [...PHONE_WIDTHS, ...WIDE_WIDTHS]) {
    test(`${name} header at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
      await open(page);
      const channel = page.getByRole('banner').getByRole('link', { name: CHANNEL_LABEL });
      await expect(channel).toHaveAttribute('href', YOUTUBE_URL);
      expect.soft(await mastheadProblems(page)).toEqual([]);
      expect.soft(await hasHorizontalOverflow(page), 'horizontal overflow').toBe(false);
      if (WIDE_WIDTHS.includes(width)) expect(await isEyebrowBesideControls(page)).toBe(true);
    });
  }
}
