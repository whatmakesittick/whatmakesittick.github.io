import { THEME_COLOR } from './scheme.ts';
import type { Scheme } from './scheme.ts';

const THEME_COLOR_SELECTOR = 'meta[name="theme-color"]';

export function pinScheme(root: Document, scheme: Scheme): void {
  root.documentElement.dataset.theme = scheme;
  root.querySelectorAll<HTMLMetaElement>(THEME_COLOR_SELECTOR).forEach((meta) => {
    meta.content = THEME_COLOR[scheme];
  });
}
