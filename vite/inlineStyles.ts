import { posix } from 'node:path';
import type { Plugin } from 'vite';

export const INLINE_STYLE_LIMIT = 8192;

const STYLE_FILE = /\.css$/;
const PAGE_FILE = /\.html$/;
const STYLESHEET_LINK = /<link rel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g;
const URL_REFERENCE = 'url(';
const STYLE_END = '</style';

type Source = string | Uint8Array;

function text(source: Source): string {
  return typeof source === 'string' ? source : Buffer.from(source).toString('utf8');
}

function fitsInPage(source: string): boolean {
  return (
    Buffer.byteLength(source) <= INLINE_STYLE_LIMIT &&
    !source.includes(URL_REFERENCE) &&
    !source.includes(STYLE_END)
  );
}

export function inlinableStyles(
  styles: ReadonlyMap<string, string>,
  scripts: readonly string[],
): Map<string, string> {
  const isLoadedByScript = (fileName: string) =>
    scripts.some((code) => code.includes(posix.basename(fileName)));
  return new Map(
    [...styles].filter(([fileName, source]) => fitsInPage(source) && !isLoadedByScript(fileName)),
  );
}

export function inlineStyles(html: string, styles: ReadonlyMap<string, string>): string {
  return html.replace(STYLESHEET_LINK, (link, href: string) => {
    const source = styles.get(href);
    return source === undefined ? link : `<style>${source.trim()}</style>`;
  });
}

export function inlineSmallStyles(): Plugin {
  let base = '/';

  return {
    name: 'inline-small-styles',
    apply: 'build',

    configResolved(config) {
      base = config.base;
    },

    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const outputs = Object.values(bundle);
        const scripts = outputs.filter((output) => output.type === 'chunk').map(({ code }) => code);
        const assets = outputs.filter((output) => output.type === 'asset');
        const styles = new Map(
          assets
            .filter(({ fileName }) => STYLE_FILE.test(fileName))
            .map(({ fileName, source }) => [fileName, text(source)]),
        );
        const inlined = inlinableStyles(styles, scripts);
        const byHref = new Map([...inlined].map(([file, source]) => [`${base}${file}`, source]));
        for (const page of assets.filter(({ fileName }) => PAGE_FILE.test(fileName))) {
          page.source = inlineStyles(text(page.source), byHref);
        }
        for (const fileName of inlined.keys()) delete bundle[fileName];
      },
    },
  };
}
