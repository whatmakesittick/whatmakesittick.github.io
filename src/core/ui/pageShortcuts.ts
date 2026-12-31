import type { Timeline } from '../explainer';
import { requireElement } from './dom';
import { jumpablePhases, phaseShortcut } from './phases';
import type { ChapterSteps } from './sections';
import type { Shortcut } from './shortcuts';

const NEIGHBOURS_SELECTOR = '[data-next-explainer]';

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
  ];
}

export function modelShortcuts(timeline: Timeline): () => Shortcut[] {
  const phases = jumpablePhases(timeline);
  return () => [
    { labelKey: 'keyboard.playPause', keys: ['Space'] },
    { labelKey: 'keyboard.stepTime', keys: ['←', '→'] },
    { labelKey: 'keyboard.speed', keys: ['↑', '↓'] },
    {
      labelKey: timeline.phasesLabelKey,
      keys: phases().flatMap((_, index) => phaseShortcut(index) ?? []),
    },
    { labelKey: 'keyboard.labels', keys: ['L'] },
    { labelKey: 'keyboard.resetCamera', keys: ['R'] },
    { labelKey: 'stage.expand', keys: ['F'] },
  ];
}
