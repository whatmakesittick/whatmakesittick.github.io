import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import type { Browser, Page, Response } from '@playwright/test';
import { loadExplainers } from '../../vite/manifest.ts';

const [, , outDir, ...slugs] = process.argv;
const REPOSITORY_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const PARALLEL_PAGES = 6;
const NAVIGATION_MS = 30_000;
const SLOW_MS = 10_000;
const SETTLE_MS = 8_000;
const SCREENSHOT_MS = 10_000;
const BROWSER_CHECK_MS = 6_000;
const VIEWPORT = { width: 1280, height: 800 };
const MIN_TEXT_LENGTH = 200;
const MIN_TITLE_WORD_SHARE = 0.7;
const FIRST_ERROR_STATUS = 400;
const HEADLESS_MARK = 'Headless';
const FILE_TYPES = /pdf|octet-stream/i;
const BOT_CHECK =
  /just a moment|access denied|attention required|verify (that )?you are (a )?human|are you a robot|security check|403 forbidden|captcha/i;
const WORD_BREAK = /[^\p{L}\p{N}]+/u;

if (!outDir) {
  throw new Error('usage: node e2e/tools/sources.ts <out dir> [slug]...');
}

interface Link {
  slug: string;
  position: number;
  title: string;
  url: string;
}

interface Visit extends Link {
  problems: string[];
  ms: number;
}

interface PageText {
  title: string;
  text: string;
}

function listLinks(): Link[] {
  return loadExplainers(REPOSITORY_ROOT)
    .filter(({ manifest }) => slugs.length === 0 || slugs.includes(manifest.slug))
    .flatMap(({ manifest, sources }) =>
      sources.map(({ title, url }, index) => ({
        slug: manifest.slug,
        position: index + 1,
        title,
        url,
      })),
    );
}

function words(text: string): string[] {
  return text.toLowerCase().split(WORD_BREAK).filter(Boolean);
}

function titleWordShare(listed: string, shown: string): number {
  const present = new Set(words(shown));
  const wanted = words(listed);
  return wanted.filter((word) => present.has(word)).length / wanted.length;
}

function readPage(): PageText {
  return { title: document.title, text: document.body.innerText };
}

function contentProblems({ title, text }: PageText, link: Link): string[] {
  const problems: string[] = [];
  if (BOT_CHECK.test(`${title} ${text.slice(0, MIN_TEXT_LENGTH)}`)) problems.push('bot check');
  if (text.length < MIN_TEXT_LENGTH) problems.push(`${text.length} characters of text`);
  if (titleWordShare(link.title, `${title} ${text}`) < MIN_TITLE_WORD_SHARE)
    problems.push(`title is "${title}"`);
  return problems;
}

function isFile(response: Response | undefined): boolean {
  return response !== undefined && FILE_TYPES.test(response.headers()['content-type'] ?? '');
}

function shotName(link: Link, problems: readonly string[]): string {
  const state = problems.length === 0 ? 'ok' : 'check';
  return `${outDir}/${state}-${link.slug}-${String(link.position).padStart(2, '0')}.png`;
}

async function settledProblems(page: Page, link: Link): Promise<string[]> {
  const first = contentProblems(await page.evaluate(readPage), link);
  if (first.length === 0) return first;
  await page.waitForTimeout(BROWSER_CHECK_MS);
  return contentProblems(await page.evaluate(readPage), link);
}

async function inspect(page: Page, link: Link): Promise<string[]> {
  let main: Response | undefined;
  page.on('response', (response) => {
    if (response.request().isNavigationRequest() && response.frame() === page.mainFrame())
      main = response;
  });
  const started = Date.now();
  const failure = await page
    .goto(link.url, { waitUntil: 'domcontentloaded', timeout: NAVIGATION_MS })
    .then(() => undefined)
    .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));
  const elapsed = Date.now() - started;
  const status = main?.status() ?? 0;
  if (status >= FIRST_ERROR_STATUS) return [`status ${status}`];
  if (isFile(main)) return [];
  if (failure !== undefined) return [failure.split('\n')[0] ?? failure];
  await page.waitForLoadState('load', { timeout: SETTLE_MS }).catch(() => undefined);
  const problems = await settledProblems(page, link);
  if (elapsed > SLOW_MS) problems.push(`${Math.round(elapsed / 1000)} s until the content`);
  await page
    .screenshot({ path: shotName(link, problems), timeout: SCREENSHOT_MS })
    .catch(() => undefined);
  return problems;
}

async function visit(browser: Browser, userAgent: string, link: Link): Promise<Visit> {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    userAgent,
    acceptDownloads: false,
  });
  const started = Date.now();
  const problems = await inspect(await context.newPage(), link).catch((error: unknown) => [
    error instanceof Error ? error.message : String(error),
  ]);
  await context.close();
  return { ...link, problems, ms: Date.now() - started };
}

async function readerUserAgent(browser: Browser): Promise<string> {
  const page = await browser.newPage();
  const userAgent = await page.evaluate(() => navigator.userAgent);
  await page.close();
  return userAgent.replace(HEADLESS_MARK, '');
}

async function visitAll(browser: Browser, userAgent: string, links: Link[]): Promise<Visit[]> {
  const queue = [...links];
  const visits: Visit[] = [];
  async function work(): Promise<void> {
    for (let link = queue.shift(); link; link = queue.shift())
      visits.push(await visit(browser, userAgent, link));
  }
  await Promise.all(Array.from({ length: PARALLEL_PAGES }, work));
  return visits.sort((a, b) => a.slug.localeCompare(b.slug) || a.position - b.position);
}

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const visits = await visitAll(browser, await readerUserAgent(browser), listLinks());
await browser.close();

const doubtful = visits.filter(({ problems }) => problems.length > 0);
for (const { slug, position, problems, url } of doubtful)
  console.log(`check  ${slug} ${position}: ${problems.join('; ')}\n       ${url}`);
console.log(`${visits.length - doubtful.length} of ${visits.length} links opened without a doubt`);
writeFileSync(`${outDir}/report.json`, `${JSON.stringify(visits, null, 2)}\n`);
if (doubtful.length > 0) process.exitCode = 1;
