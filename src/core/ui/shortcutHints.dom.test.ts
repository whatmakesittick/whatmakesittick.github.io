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

const LABELS_HINT = /[(（]L[)）]$/;
const LETTER_HINT = /[(（][A-Z][)）]$/;

describe('keys in the hints', () => {
  it.each(Object.entries(docks))('%s names only the key of the labels', (path, toggles) => {
    expect(toggles.map(({ view }) => view)).toContain('labels');
    const folder = path.replace('src/ui/dock.ts', 'locales/');
    const dictionaries = Object.entries(locales).filter(([file]) => file.startsWith(folder));
    expect(dictionaries.length).toBeGreaterThan(0);
    for (const [file, dictionary] of dictionaries) {
      for (const { view, hintKey } of toggles) {
        const hint = expect(text(dictionary, hintKey), file);
        if (view === 'labels') hint.toMatch(LABELS_HINT);
        else hint.not.toMatch(LETTER_HINT);
      }
    }
  });
});
