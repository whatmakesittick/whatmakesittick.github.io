import { TEXT_ATTRIBUTE } from '../src/core/i18n/markup.ts';
import { element } from '../src/site/html.ts';
import type { Markup } from '../src/site/html.ts';
import { EXPLAINERS_DIRECTORY } from './manifestSchema.ts';

export const SOURCES_FILE = 'sources.json';

export interface Source {
  title: string;
  publisher: string;
  url: string;
}

const SOURCE_KEYS = ['title', 'publisher', 'url'] as const;
const WEB_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:']);
const TITLE_KEY = 'page.sources';
const TITLE_ID = 'sources-title';
const HOST_PREFIX = /^www\./;
const ORIGIN_SEPARATOR = ' · ';

function fail(folder: string, message: string): never {
  throw new Error(`${EXPLAINERS_DIRECTORY}/${folder}/${SOURCES_FILE}: ${message}`);
}

function isWebUrl(value: string): boolean {
  return URL.canParse(value) && WEB_PROTOCOLS.has(new URL(value).protocol);
}

function parseSource(value: unknown, position: number, folder: string): Source {
  if (typeof value !== 'object' || value === null) fail(folder, `source ${position} is no object`);
  const fields = value as Record<string, unknown>;
  const [title, publisher, url] = SOURCE_KEYS.map((key) => {
    const field = fields[key];
    if (typeof field !== 'string' || field.trim() === '')
      fail(folder, `source ${position} "${key}" must be a string`);
    return field;
  });
  if (!isWebUrl(url)) fail(folder, `source ${position} "url" must be an http or https link`);
  return { title, publisher, url };
}

export function parseSources(value: unknown, folder: string): Source[] {
  if (!Array.isArray(value) || value.length === 0) fail(folder, 'must list at least one source');
  const sources = value.map((source, index) => parseSource(source, index + 1, folder));
  const urls = sources.map(({ url }) => url);
  const repeated = urls.find((url, index) => urls.indexOf(url) !== index);
  if (repeated) fail(folder, `lists "${repeated}" more than once`);
  return sources;
}

function sourceHost(url: string): string {
  return new URL(url).hostname.replace(HOST_PREFIX, '');
}

function sourceItem({ title, publisher, url }: Source): Markup {
  return element('li', { class: 'source' }, [
    element('a', { class: 'source-title', href: url }, [title]),
    element('span', { class: 'source-origin' }, [
      `${publisher}${ORIGIN_SEPARATOR}${sourceHost(url)}`,
    ]),
  ]);
}

export function renderSources(sources: readonly Source[]): string {
  if (sources.length === 0) return '';
  return element('section', { class: 'sources', 'aria-labelledby': TITLE_ID }, [
    element('h2', { id: TITLE_ID, class: 'sources-title', [TEXT_ATTRIBUTE]: TITLE_KEY }),
    element('ol', { class: 'sources-list' }, sources.map(sourceItem)),
  ]).html;
}
