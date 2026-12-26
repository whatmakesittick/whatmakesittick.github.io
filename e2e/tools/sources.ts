import { mkdirSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { loadExplainers } from '../../vite/manifest.ts';
import { REPOSITORY_ROOT } from '../site.ts';

const [, , outDir, ...slugs] = process.argv;
const PARALLEL_PAGES = 6;
const NAVIGATION_MS = 30_000;
const SLOW_MS = 10_000;
const SETTLE_MS = 8_000;
const BROWSER_CHECK_MS = 6_000;
const MIN_TEXT_LENGTH = 200;
const MIN_TITLE_WORD_SHARE = 0.7;
const FIRST_ERROR_STATUS = 400;
const FILE_DOWNLOAD = 'Download is starting';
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

async function contentProblems(page: Page, link: Link): Promise<string[]> {
  const { title, text } = await page.evaluate(() => ({
    title: document.title,
    text: document.body.innerText,
  }));
  const problems: string[] = [];
  if (text.length < MIN_TEXT_LENGTH) problems.push(`${text.length} characters of text`);
  if (titleWordShare(link.title, `${title} ${text}`) < MIN_TITLE_WORD_SHARE)
    problems.push(`title is "${title}"`);
  return problems;
}

async function inspect(page: Page, link: Link): Promise<string[]> {
  const started = Date.now();
  const response = await page.goto(link.url, {
    waitUntil: 'domcontentloaded',
    timeout: NAVIGATION_MS,
  });
  const elapsed = Date.now() - started;
  const status = response?.status() ?? 0;
  if (status >= FIRST_ERROR_STATUS) return [`status ${status}`];
  await page.waitForLoadState('load', { timeout: SETTLE_MS }).catch(() => undefined);
  let problems = await contentProblems(page, link);
  if (problems.length > 0) {
    await page.waitForTimeout(BROWSER_CHECK_MS);
    problems = await contentProblems(page, link);
  }
  if (elapsed > SLOW_MS) problems.push(`${Math.round(elapsed / 1000)} s until the content`);
  const state = problems.length === 0 ? 'ok' : 'check';
  const path = `${outDir}/${state}-${link.slug}-${String(link.position).padStart(2, '0')}.png`;
  await page.screenshot({ path }).catch(() => undefined);
  return problems;
}

function navigationProblems(error: unknown): string[] {
  const [reason = ''] = String(error).split('\n');
  return reason.includes(FILE_DOWNLOAD) ? [] : [reason];
}

async function visit(browser: Browser, link: Link): Promise<Visit> {
  const context = await browser.newContext({
    ...devices['Desktop Chrome'],
    acceptDownloads: false,
  });
  const problems = await inspect(await context.newPage(), link).catch(navigationProblems);
  await context.close();
  return { ...link, problems };
}

async function visitAll(browser: Browser, links: Link[]): Promise<Visit[]> {
  const queue = [...links];
  const visits: Visit[] = [];
  async function work(): Promise<void> {
    for (let link = queue.shift(); link; link = queue.shift())
      visits.push(await visit(browser, link));
  }
  await Promise.all(Array.from({ length: PARALLEL_PAGES }, work));
  return visits.sort((a, b) => a.slug.localeCompare(b.slug) || a.position - b.position);
}

const links = listLinks();
if (links.length === 0) throw new Error('no links to open: check the slug');
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const visits = await visitAll(browser, links);
await browser.close();

const doubtful = visits.filter(({ problems }) => problems.length > 0);
for (const { slug, position, problems, url } of doubtful)
  console.log(`check  ${slug} ${position}: ${problems.join('; ')}\n       ${url}`);
console.log(`${visits.length - doubtful.length} of ${visits.length} links opened without a doubt`);
if (doubtful.length > 0) process.exitCode = 1;
