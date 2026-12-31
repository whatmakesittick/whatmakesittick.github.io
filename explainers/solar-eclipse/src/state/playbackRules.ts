import type { Timeline } from '@core/explainer';
import { clampPhase } from '@core/store';
import { parseOption } from '@core/ui/parse';
import { PRESET_IDS, VIEW_IDS } from '../ids';
import type { ViewId } from '../ids';
import { REST_UNITS } from '../model';
import { prefersReducedMotion } from '@core/reducedMotion';
import { PRESETS } from './presets';
import { LOOSE, changed, hasEnded } from './rules';
import type { Wish } from './rules';
import type { EclipseStore, EclipseStoreState } from './store';

type Playing = Pick<EclipseStoreState, 'play' | 'togglePlaying'>;
type Seeking = Pick<EclipseStoreState, 'setPhase' | 'step' | 'jumpToPhase' | 'applyPreset'>;
type Viewing = Pick<EclipseStoreState, 'setView' | 'toggleView'>;

function playingRules(store: EclipseStore, cycle: number): Playing {
  const play = () => {
    const { phase } = store.getState();
    const from = phase >= cycle ? 0 : phase;
    store.setState({ ...LOOSE, phase: from, playing: true, pausedByPreset: false });
  };
  return {
    play,
    togglePlaying: () => {
      const { playing, pause } = store.getState();
      if (playing) pause();
      else play();
    },
  };
}

function startOf(id: string, { phases }: Pick<Timeline, 'phases'>): number {
  const phase = phases.find((candidate) => candidate.id === id);
  if (!phase) throw new Error(`Unknown phase "${id}"`);
  return phase.start;
}

function seekingRules(store: EclipseStore, timeline: Timeline): Seeking {
  const { applyPreset } = store.getState();
  const seek = (phase: number) => ({ ...LOOSE, phase: clampPhase(phase, timeline.cycle) });
  return {
    setPhase: (phase) => store.setState(seek(phase)),
    step: (delta) => store.setState({ ...seek(store.getState().phase + delta), playing: false }),
    jumpToPhase: (id) => store.setState({ ...seek(startOf(id, timeline)), playing: false }),
    applyPreset: (id) => {
      applyPreset(id);
      const { playing } = store.getState();
      if (playing || !prefersReducedMotion()) return;
      store.setState({ phase: REST_UNITS[parseOption(id, PRESET_IDS)] });
    },
  };
}

function sightFor(view: Wish['view'], { sight }: EclipseStoreState): Wish {
  if (view?.glasses) return { view, gaze: 'sky', sight: sight === 'space' ? 'ground' : sight };
  return view?.track && sight !== 'space' ? { view, sight: 'space' } : { view };
}

function viewingRules(store: EclipseStore): Viewing {
  const show = (view: Partial<Record<ViewId, boolean>>) => {
    const state = store.getState();
    store.setState(changed(state, sightFor(view, state)));
  };
  return {
    setView: (view) => show(view),
    toggleView: (key) => {
      const view = parseOption(key, VIEW_IDS);
      const { view: shown, sight } = store.getState();
      const comesBack = view === 'track' && sight !== 'space';
      show({ [view]: comesBack || !shown[view] });
    },
  };
}

function carryOnAfterTheEnd(store: EclipseStore): void {
  store.subscribe((state, previous) => {
    if (state.preset === previous.preset || state.playing) return;
    if (!hasEnded(previous) || prefersReducedMotion()) return;
    if (PRESETS[state.preset].pauseAt === undefined) state.play();
    else if (!state.pausedByPreset) store.setState({ pausedByPreset: true });
  });
}

export function followPlaybackRules(store: EclipseStore, timeline: Timeline): EclipseStore {
  store.setState({
    ...playingRules(store, timeline.cycle),
    ...seekingRules(store, timeline),
    ...viewingRules(store),
  });
  carryOnAfterTheEnd(store);
  return store;
}
