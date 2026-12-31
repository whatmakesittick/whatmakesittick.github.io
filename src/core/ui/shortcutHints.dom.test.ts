import { describe, expect, it } from 'vitest';
import type { ViewToggle } from '../explainer';
import type { Dictionary } from '../i18n';

const docks = import.meta.glob<readonly ViewToggle[]>('/explainers/*/src/ui/dock.ts', {
  eager: true,
  import: 'VIEW_TOGGLES',
});
const locales = import.meta.glob<Dictionary>('/explainers/*/locales/*.json', {
  eager: true,
  import: 'default',
});

function text(dictionary: Dictionary, path: string): string {
  const found = path
    .split('.')
    .reduce<Dictionary[string] | undefined>(
      (node, key) => (typeof node === 'object' ? node[key] : undefined),
      dictionary,
    );
  return typeof found === 'string' ? found : '';
}

describe('shortcut letters in the hints', () => {
  it.each(Object.entries(docks))('%s names the key of every view', (path, toggles) => {
    const folder = path.replace('src/ui/dock.ts', 'locales/');
    const dictionaries = Object.entries(locales).filter(([file]) => file.startsWith(folder));
    expect(dictionaries.length).toBeGreaterThan(0);
    for (const [file, dictionary] of dictionaries) {
      for (const { hintKey, shortcut } of toggles) {
        expect(text(dictionary, hintKey), file).toMatch(new RegExp(`[(（]${shortcut}[)）]$`));
      }
    }
  });
});
