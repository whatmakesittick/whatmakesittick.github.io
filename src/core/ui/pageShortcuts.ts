import type { Explainer, Playback } from '../explainer';
import { requireElement } from './dom';
import { jumpablePhases, phaseShortcut } from './phases';
import type { ChapterSteps } from './sections';
import type { Shortcut } from './shortcuts';

export const SEARCH_HASH = '#search';

const CATALOGUE_LINK_SELECTOR = 'a[data-catalogue-link]';
const NEIGHBOURS_SELECTOR = '[data-next-explainer]';
const SEARCH_LABEL_KEY = 'catalogue.search';

export function searchShortcut(search: () => void): Shortcut {
  return {
    labelKey: SEARCH_LABEL_KEY,
    keys: ['/'],
    run: () => {
      search();
      return true;
    },
  };
}

export function openSearch(root: Document): void {
  const { href } = requireElement<HTMLAnchorElement>(root, CATALOGUE_LINK_SELECTOR);
  window.location.assign(`${href}${SEARCH_HASH}`);
}

export function explainerShortcuts(root: Document, chapters: ChapterSteps): Shortcut[] {
  const { nextExplainer = '', previousExplainer = '' } = requireElement(
    root,
    NEIGHBOURS_SELECTOR,
  ).dataset;
  return [
    {
      labelKey: 'keyboard.chapters',
      keys: ['J', 'K'],
      run: (key) => (key === 'J' ? chapters.next() : chapters.previous()),
    },
    {
      labelKey: 'keyboard.explainers',
      keys: ['Shift+N', 'Shift+P'],
      run: (key) => {
        window.location.assign(key === 'Shift+N' ? nextExplainer : previousExplainer);
        return true;
      },
    },
    searchShortcut(() => openSearch(root)),
  ];
}

export function modelShortcuts<S extends Playback>(explainer: Explainer<S>): () => Shortcut[] {
  const { timeline, dock, shortcuts = [] } = explainer;
  const phases = jumpablePhases(timeline);
  return () => [
    { labelKey: 'keyboard.playPause', keys: ['Space'] },
    { labelKey: 'keyboard.stepTime', keys: ['←', '→'] },
    { labelKey: 'keyboard.speed', keys: ['↑', '↓'] },
    {
      labelKey: timeline.phasesLabelKey,
      keys: phases().flatMap((_, index) => phaseShortcut(index) ?? []),
    },
    ...dock.choices.flatMap(({ labelKey, shortcut }) =>
      shortcut ? [{ labelKey, keys: [shortcut] }] : [],
    ),
    ...dock.toggles.map(({ nameKey, shortcut }) => ({ labelKey: nameKey, keys: [shortcut] })),
    ...shortcuts.map(({ labelKey, keys }) => ({ labelKey, keys: Object.keys(keys) })),
    { labelKey: 'keyboard.resetCamera', keys: ['R'] },
    { labelKey: 'stage.expand', keys: ['F'] },
  ];
}
