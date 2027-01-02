import { PRESETS } from './presets';
import type { AirClock, Change, TornadoStore, TornadoStoreState } from './store';

type Clock = Pick<
  TornadoStoreState,
  'play' | 'pause' | 'togglePlaying' | 'setPhase' | 'step' | 'jumpToPhase' | 'resetCamera'
>;

const AFTER_A_PAUSE: Readonly<Record<AirClock, AirClock>> = {
  moving: 'halted',
  halted: 'halted',
  stopped: 'stopped',
};
const AFTER_A_MOVE: Readonly<Record<AirClock, AirClock>> = {
  moving: 'moving',
  halted: 'moving',
  stopped: 'stopped',
};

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
  const setAir = (after: Readonly<Record<AirClock, AirClock>>) =>
    store.setState({ airClock: after[store.getState().airClock] });
  const onTheDay =
    <Args extends readonly unknown[]>(action: (...args: Args) => void) =>
    (...args: Args) => {
      if (store.getState().held) store.setState(letTheDayRun(store.getState()));
      action(...args);
    };
  const play = () => {
    store.setState({ airClock: 'moving' });
    onTheDay(core.play)();
  };
  return {
    play,
    pause: () => {
      setAir(AFTER_A_PAUSE);
      core.pause();
    },
    togglePlaying: () => {
      if (!store.getState().playing) return play();
      store.setState({ airClock: 'stopped' });
      core.pause();
    },
    setPhase: (phase) => {
      setAir(AFTER_A_MOVE);
      onTheDay(core.setPhase)(phase);
    },
    step: onTheDay(core.step),
    jumpToPhase: onTheDay(core.jumpToPhase),
    resetCamera: () => {
      core.applyPreset(store.getState().preset);
      core.resetCamera();
    },
  };
}

export function followPlaybackRules(store: TornadoStore): TornadoStore {
  store.setState(clockRules(store));
  return store;
}
