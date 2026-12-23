import { join } from 'node:path';
import type { Plugin } from 'vite';
import { DEFAULT_LANGUAGE } from '../src/core/i18n/languages.ts';
import type { LanguageCode } from '../src/core/i18n/languages.ts';
import { splitLanguagePath } from '../src/core/i18n/paths.ts';
import { EMBED_FONTS, fontFileName } from '../src/core/embed/fontFiles.ts';
import type { EmbedFont } from '../src/core/embed/fontFiles.ts';
import { ABOUT_PAGE } from '../src/core/pages.ts';
import { aboutLocaleFile } from './about.ts';
import { CORE_LOCALES_DIRECTORY } from './i18n.ts';
import { EXPLAINERS_DIRECTORY, localeFile } from './manifest.ts';

export interface EmittedChunk {
  fileName: string;
  facadeModuleId: string | null;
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
        return injectModulePreloads(withFonts, languageChunks(root, path, chunks).map(href));
      },
    },
  };
}
