import { openExplainer } from './driver.ts';
import { expect, test } from './fixtures.ts';
import { gaugeProblems } from './probes.ts';
import { discoverExplainers } from './site.ts';

const NARROW_STAGE_VIEWPORT = { width: 1000, height: 800 };

test.skip(({ isMobile }) => isMobile, 'a phone hides the gauge');
test.use({ viewport: NARROW_STAGE_VIEWPORT });

for (const { slug } of discoverExplainers()) {
  test(`${slug} gauge on a narrow stage`, async ({ page }) => {
    await openExplainer(page, slug);
    expect(await gaugeProblems(page)).toEqual([]);
  });
}
