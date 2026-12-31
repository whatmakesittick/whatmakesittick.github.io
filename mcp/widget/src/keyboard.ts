import { useEffect, useRef } from 'preact/hooks';
import type { EmbedInfo } from '../../../src/core/embed/contract.ts';
import { pageKey } from '../../../src/core/ui/keys.ts';
import { stageShortcuts, type ExpandableStage } from '../../../src/core/ui/stageShortcuts.ts';
import type { Actions, Discrete } from './views/types.ts';

export function useKeyboard(
  actions: Actions,
  info: EmbedInfo | undefined,
  disc: Discrete,
  ready: boolean,
  stage?: ExpandableStage,
): void {
  const latest = useRef({ actions, info, disc, ready, stage });
  latest.current = { actions, info, disc, ready, stage };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = pageKey(e);
      if (key === undefined) return;
      const { actions: a, info: i, disc: d, ready: r, stage: st } = latest.current;
      if (st && stageShortcuts(st)[key]?.()) {
        e.preventDefault();
        return;
      }
      if (!r || !i) return;
      if (st?.expanded) {
        a.handleKey(e);
        return;
      }
      if (key === ' ') {
        a.togglePlay();
        e.preventDefault();
        return;
      }
      const toggle = i.toggles.find((t) => t.shortcut.toLowerCase() === key);
      if (toggle) {
        a.setView(toggle.id, !d.view[toggle.id]);
        return;
      }
      const choice = i.choices.find((c) => c.shortcut?.toLowerCase() === key);
      if (choice && choice.options.length > 0) {
        const at = choice.options.findIndex((o) => o.value === d.choices[choice.id]);
        const next = choice.options[(at + 1) % choice.options.length];
        if (next) a.setChoice(choice.id, next.value);
        return;
      }
      if (key === 'r') a.resetCamera();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
