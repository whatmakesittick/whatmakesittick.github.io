import { prefersReducedMotion } from '@core/reducedMotion';
import { unitOf } from '../model/clock';
import { PRESETS } from './presets';
import type { Change, TornadoStore, TornadoStoreState } from './store';

type Clock = Pick<
  TornadoStoreState,
  'tick' | 'play' | 'togglePlaying' | 'setPhase' | 'step' | 'jumpToPhase' | 'applyPreset'
>;

function letTheDayRun({ preset, stand, record }: TornadoStoreState): Change {
  const { shearMs, ringM, spreadC, swirl, gustKmh } = PRESETS[preset].setup;
  const compares = stand === 'compare';
  return {
    held: false,
    ...{ shearMs, ringM, spreadC, swirl, gustKmh },
    stand: compares ? 'outside' : stand,
    record: compares ? 'goshen' : record,
  };
}

function clockRules(store: TornadoStore): Clock {
  const core = store.getState();
  const onTheDay =
    <Args extends readonly unknown[]>(action: (...args: Args) => void) =>
    (...args: Args) => {
      if (store.getState().held) store.setState(letTheDayRun(store.getState()));
      action(...args);
    };
  const play = onTheDay(core.play);
  return {
    tick: (deltaSeconds) => {
      const { held, playing } = store.getState();
      if (held) return;
      core.tick(deltaSeconds);
      if (playing && !store.getState().playing) store.setState({ pausedByPreset: true });
    },
    play,
    togglePlaying: () => (store.getState().playing ? core.togglePlaying() : play()),
    setPhase: onTheDay(core.setPhase),
    step: onTheDay(core.step),
    jumpToPhase: onTheDay(core.jumpToPhase),
    applyPreset: (id) => {
      core.applyPreset(id);
      if (store.getState().held || store.getState().playing || !prefersReducedMotion()) return;
      store.setState({ phase: unitOf('rope') });
    },
  };
}

export function followPlaybackRules(store: TornadoStore): TornadoStore {
  store.setState(clockRules(store));
  return store;
}
