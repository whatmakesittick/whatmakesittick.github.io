import { parseOption } from '@core/ui/parse';
import { PRESET_IDS } from '../ids';
import { REST_UNITS, watchedNow } from '../model';
import { prefersReducedMotion } from '@core/reducedMotion';
import { AT_KILAUEA } from './store';
import type { VolcanoStore, VolcanoStoreState } from './store';

type Clock = Pick<
  VolcanoStoreState,
  'play' | 'togglePlaying' | 'setPhase' | 'step' | 'jumpToPhase' | 'applyPreset'
>;

function clockRules(store: VolcanoStore): Clock {
  const { play, togglePlaying, setPhase, step, jumpToPhase, applyPreset } = store.getState();
  const backAtKilauea =
    <Args extends readonly unknown[]>(action: (...args: Args) => void) =>
    (...args: Args) => {
      store.setState(AT_KILAUEA);
      action(...args);
    };
  const startPlaying = backAtKilauea(play);
  return {
    play: startPlaying,
    togglePlaying: () => (store.getState().playing ? togglePlaying() : startPlaying()),
    setPhase: backAtKilauea(setPhase),
    step: backAtKilauea(step),
    jumpToPhase: backAtKilauea(jumpToPhase),
    applyPreset: (id) => {
      applyPreset(id);
      if (store.getState().playing || !prefersReducedMotion()) return;
      store.setState({ phase: REST_UNITS[parseOption(id, PRESET_IDS)] });
    },
  };
}

function endWatchOutsideItsSpan(store: VolcanoStore): void {
  store.subscribe((state) => {
    if (state.watch !== null && !watchedNow(state, state.phase)) store.setState({ watch: null });
  });
}

export function followPlaybackRules(store: VolcanoStore): VolcanoStore {
  store.setState(clockRules(store));
  endWatchOutsideItsSpan(store);
  return store;
}
