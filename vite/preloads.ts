import { join } from 'node:path';
import type { Plugin } from 'vite';
import { DEFAULT_LANGUAGE } from '../src/core/i18n/languages.ts';
import type { LanguageCode } from '../src/core/i18n/languages.ts';
import { splitLanguagePath } from '../src/core/i18n/paths.ts';
import { EMBED_FONTS, fontFileName } from '../src/core/embed/fontFiles.ts';
import type { EmbedFont } from '../src/core/embed/fontFiles.ts';
import { ABOUT_PAGE, CATALOGUE_PAGE } from '../src/core/pages.ts';
import { ENGINE_CHUNKS_META, joinEngineChunks } from '../src/site/engineChunks.ts';
import { aboutLocaleFile } from './about.ts';
import { SCENE_CHUNK, THREE_CHUNK } from './chunks.ts';
import { CORE_LOCALES_DIRECTORY } from './i18n.ts';
import { EXPLAINERS_DIRECTORY, localeFile } from './manifest.ts';

export interface EmittedChunk {
  fileName: string;
  facadeModuleId: string | null;
}

export interface NamedChunk {
  fileName: string;
  name: string;
}

export interface EmittedAsset {
  fileName: string;
  names: readonly string[];
}

const PAGE_FILE = /index\.html$/;
const MODULE_SCRIPT = /^([ \t]*)<script type="module"/m;
const TEXT_FONTS: readonly EmbedFont[] = ['sans', 'display'];
const EXTRA_TEXT_FONTS: Partial<Record<LanguageCode, readonly EmbedFont[]>> = {
  uk: ['sansCyrillic', 'displayCyrillic'],
};
const ANY_PATH = '*';
const FILE_PATH = '*.*';
const SAME_PAGE_LINK = '[href^="#"]';
const PREFETCH_EAGERNESS = 'moderate';
const ENGINE_CHUNKS = [THREE_CHUNK, SCENE_CHUNK];

function pageLocaleFile(root: string, page: string, code: LanguageCode): string {
  return page === ABOUT_PAGE
    ? aboutLocaleFile(root, code)
    : localeFile(join(root, EXPLAINERS_DIRECTORY, page), code);
}

function languageModules(root: string, pagePath: string): string[] {
  const { code, page } = splitLanguagePath(pagePath.replace(PAGE_FILE, ''));
  if (!code || code === DEFAULT_LANGUAGE) return [];
  const core = join(root, CORE_LOCALES_DIRECTORY, `${code}.json`);
  return page ? [pageLocaleFile(root, page, code), core] : [core];
}

export function languageChunks(
  root: string,
  pagePath: string,
  chunks: readonly EmittedChunk[],
): string[] {
  return languageModules(root, pagePath).flatMap((id) =>
    chunks.filter(({ facadeModuleId }) => facadeModuleId === id).map(({ fileName }) => fileName),
  );
}

export function fontFiles(pagePath: string, assets: readonly EmittedAsset[]): string[] {
  const { code = DEFAULT_LANGUAGE } = splitLanguagePath(pagePath.replace(PAGE_FILE, ''));
  return [...TEXT_FONTS, ...(EXTRA_TEXT_FONTS[code] ?? [])]
    .map((font) => fontFileName(EMBED_FONTS[font]))
    .flatMap((name) =>
      assets.filter(({ names }) => names.includes(name)).map(({ fileName }) => fileName),
    );
}

function modulePreloadLink(href: string): string {
  return `<link rel="modulepreload" crossorigin href="${href}">`;
}

function fontPreloadLink(href: string): string {
  return `<link rel="preload" as="font" type="font/woff2" crossorigin href="${href}">`;
}

function injectBeforeModules(html: string, links: readonly string[]): string {
  return html.replace(MODULE_SCRIPT, (script, indent: string) =>
    [...links.map((link) => `${indent}${link}`), script].join('\n'),
  );
}

export function injectModulePreloads(html: string, hrefs: readonly string[]): string {
  return injectBeforeModules(html, hrefs.map(modulePreloadLink));
}

export function injectFontPreloads(html: string, hrefs: readonly string[]): string {
  return injectBeforeModules(html, hrefs.map(fontPreloadLink));
}

export function speculationRulesTag(base: string): string {
  const pages = { href_matches: `${base}${ANY_PATH}` };
  const files = { href_matches: `${base}${FILE_PATH}` };
  const samePage = { selector_matches: SAME_PAGE_LINK };
  const where = { and: [pages, { not: files }, { not: samePage }] };
  const rules = { prefetch: [{ where, eagerness: PREFETCH_EAGERNESS }] };
  return `<script type="speculationrules">${JSON.stringify(rules)}</script>`;
}

export function injectSpeculationRules(html: string, base: string): string {
  return injectBeforeModules(html, [speculationRulesTag(base)]);
}

export function engineFiles(pagePath: string, chunks: readonly NamedChunk[]): string[] {
  const { page } = splitLanguagePath(pagePath.replace(PAGE_FILE, ''));
  if (page !== CATALOGUE_PAGE) return [];
  return ENGINE_CHUNKS.flatMap((engine) =>
    chunks.filter(({ name }) => name === engine).map(({ fileName }) => fileName),
  );
}

export function injectEngineChunks(html: string, hrefs: readonly string[]): string {
  if (hrefs.length === 0) return html;
  const content = joinEngineChunks(hrefs);
  return injectBeforeModules(html, [`<meta name="${ENGINE_CHUNKS_META}" content="${content}">`]);
}

export function pagePreloads(): Plugin {
  let root = process.cwd();
  let base = '/';

  return {
    name: 'page-preloads',
    apply: 'build',

    configResolved(config) {
      root = config.root;
      base = config.base;
    },

    transformIndexHtml: {
      order: 'post',
      handler(html, { path, bundle }) {
        if (!bundle) return html;
        const outputs = Object.values(bundle);
        const chunks = outputs.filter((output) => output.type === 'chunk');
        const assets = outputs.filter((output) => output.type === 'asset');
        const href = (file: string) => `${base}${file}`;
        const withFonts = injectFontPreloads(html, fontFiles(path, assets).map(href));
        const withRules = injectSpeculationRules(withFonts, base);
        const withEngine = injectEngineChunks(withRules, engineFiles(path, chunks).map(href));
        return injectModulePreloads(withEngine, languageChunks(root, path, chunks).map(href));
      },
    },
  };
}
