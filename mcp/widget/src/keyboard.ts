import { useEffect, useRef } from 'preact/hooks';
import { pageKey } from '../../../src/core/ui/keys.ts';
import { stageShortcuts, type ExpandableStage } from '../../../src/core/ui/stageShortcuts.ts';
import type { Actions, Discrete } from './views/types.ts';

export function useKeyboard(
  actions: Actions,
  disc: Discrete,
  ready: boolean,
  stage?: ExpandableStage,
): void {
  const latest = useRef({ actions, disc, ready, stage });
  latest.current = { actions, disc, ready, stage };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = pageKey(e);
      if (key === undefined) return;
      const { actions: a, disc: d, ready: r, stage: st } = latest.current;
      if (st && stageShortcuts(st)[key]?.()) {
        e.preventDefault();
        return;
      }
      if (!r) return;
      if (st?.expanded) {
        a.handleKey(e);
        return;
      }
      if (key === ' ') {
        a.togglePlay();
        e.preventDefault();
        return;
      }
      if (key === 'l') a.setView('labels', !d.view.labels);
      if (key === 'r') a.resetCamera();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
