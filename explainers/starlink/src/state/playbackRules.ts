import { parseOption } from '@core/ui/parse';
import { PHASE_IDS, STAGE_IDS, VIEW_IDS } from '../ids';
import type { PresetId } from '../ids';
import { STAGES, phaseAfter } from '../model/clock';
import { prefersReducedMotion } from '@core/reducedMotion';
import { canShow, contextOf, viewOf } from './derived';
import { TRIP_STILL } from './presets';
import type { StarlinkStore, StarlinkStoreState } from './store';

type Playing = Pick<StarlinkStoreState, 'tick' | 'play' | 'togglePlaying'>;
type Seeking = Pick<StarlinkStoreState, 'setPhase' | 'step' | 'jumpToPhase' | 'applyPreset'>;
type Showing = Pick<StarlinkStoreState, 'toggleView'>;

const STILLS: Readonly<Partial<Record<PresetId, number>>> = {
  laser: TRIP_STILL,
  life: STAGES.launch.still,
};

function includes(ids: readonly string[], id: string): boolean {
  return ids.includes(id);
}

function bringTheTrip(store: StarlinkStore): void {
  const { race, preset, trip } = store.getState();
  if (race === null && preset !== 'life' && !trip) store.setState({ trip: true });
}

function playingRules(store: StarlinkStore): Playing {
  const { play, togglePlaying } = store.getState();
  return {
    tick: (deltaSeconds) => {
      const state = store.getState();
      const { playing, phase, speed } = state;
      if (!playing) return;
      store.setState({ phase: phaseAfter(contextOf(state), phase, speed * deltaSeconds) });
    },
    play: () => {
      bringTheTrip(store);
      play();
    },
    togglePlaying: () => {
      if (!store.getState().playing) bringTheTrip(store);
      togglePlaying();
    },
  };
}

function seekingRules(store: StarlinkStore): Seeking {
  const { setPhase, step, jumpToPhase, applyPreset: applyCorePreset } = store.getState();
  const onTheTrip = (seek: (value: number) => void) => (value: number) => {
    bringTheTrip(store);
    seek(value);
  };
  const applyPreset = (id: string) => {
    applyCorePreset(id);
    const { playing, preset } = store.getState();
    const still = STILLS[preset];
    if (still !== undefined && !playing && prefersReducedMotion()) store.setState({ phase: still });
  };
  return {
    setPhase: onTheTrip(setPhase),
    step: onTheTrip(step),
    jumpToPhase: (id) => {
      if (includes(PHASE_IDS, id)) store.setState({ race: null, trip: true });
      if (includes(STAGE_IDS, id)) {
        if (store.getState().preset !== 'life') applyPreset('life');
        store.setState({ race: null, trip: false });
      }
      jumpToPhase(id);
    },
    applyPreset,
  };
}

function showingRules(store: StarlinkStore): Showing {
  const { toggleView } = store.getState();
  return {
    toggleView: (key) => {
      const view = parseOption(key, VIEW_IDS);
      if (!canShow(viewOf(store.getState()), view)) {
        store.setState(view === 'lasers' ? { route: 'ocean', trip: true } : { trip: true });
      }
      toggleView(view);
    },
  };
}

export function followPlaybackRules(store: StarlinkStore): StarlinkStore {
  store.setState({ ...playingRules(store), ...seekingRules(store), ...showingRules(store) });
  return store;
}
