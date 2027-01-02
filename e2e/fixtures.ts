import { expect, test as base } from '@playwright/test';
import type { Page } from '@playwright/test';
import { ANALYTICS } from '../vite/site.ts';

const GRAPHICS_FAULT = /^WebGL: INVALID_/;
const EMPTY_SCRIPT = { status: 200, contentType: 'application/javascript', body: '' };

function collectErrors(page: Page): Set<string> {
  const errors = new Set<string>();
  page.on('pageerror', (error) => errors.add(`page error: ${error.message}`));
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error') errors.add(`console error: ${text}`);
    else if (GRAPHICS_FAULT.test(text)) errors.add(`graphics error: ${text}`);
  });
  return errors;
}

async function stubVisitCounter(page: Page): Promise<void> {
  await page.route(ANALYTICS.script, (route) => route.fulfill(EMPTY_SCRIPT));
}

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = collectErrors(page);
    await stubVisitCounter(page);
    await use(page);
    expect([...errors], 'page, console and graphics errors').toEqual([]);
  },
});

export { expect };
