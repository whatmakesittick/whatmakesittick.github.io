import type { Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { parseOption } from '@core/ui/parse';
import { PHASE_IDS, PRESET_IDS } from '../ids';
import type { PhaseId, RunInputs } from '../ids';
import { REAL_PASS, REST_UNITS, phasesOf } from '../model';
import { prefersReducedMotion } from '@core/reducedMotion';
import { liveRun } from './derived';
import { REAL_FLIGHT, placed } from './store';
import type { ArtemisStore, ArtemisStoreState } from './store';

type Playing = Pick<ArtemisStoreState, 'play' | 'togglePlaying'>;
type Seeking = Pick<ArtemisStoreState, 'setPhase' | 'step' | 'jumpToPhase' | 'applyPreset'>;

const MISSED_PASS = 5545;

function inputsWith(phase: PhaseId, inputs: RunInputs): RunInputs {
  if (phasesOf(liveRun(inputs)).some(({ id }) => id === phase)) return inputs;
  if (phase === 'fall') return { staging: 'keep', pass: REAL_PASS };
  return phase === 'arrival' ? { staging: 'drop', pass: MISSED_PASS } : REAL_FLIGHT;
}

function startOf(phase: PhaseId, inputs: RunInputs): number {
  const spans = phasesOf(liveRun(inputs));
  return (spans.find(({ id }) => id === phase) ?? spans[0]).start;
}

function playingRules(store: ArtemisStore, cycle: number): Playing {
  const play = () => {
    const state = store.getState();
    const phase = state.phase >= cycle ? 0 : state.phase;
    store.setState({ ...placed(phase, state), playing: true, pausedByPreset: false });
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

function seekingRules(store: ArtemisStore, cycle: number): Seeking {
  const { applyPreset } = store.getState();
  const seek = (phase: number) => placed(clamp(phase, 0, cycle), store.getState());
  return {
    setPhase: (phase) => store.setState(seek(phase)),
    step: (delta) => store.setState({ ...seek(store.getState().phase + delta), playing: false }),
    jumpToPhase: (id) => {
      const phase = parseOption(id, PHASE_IDS);
      const { staging, pass } = inputsWith(phase, store.getState());
      const start = startOf(phase, { staging, pass });
      store.setState({ staging, pass, ...seek(start), playing: false });
    },
    applyPreset: (id) => {
      applyPreset(id);
      const { playing } = store.getState();
      if (playing || !prefersReducedMotion()) return;
      store.setState({ phase: REST_UNITS[parseOption(id, PRESET_IDS)] });
    },
  };
}

function playChapterAfterEnd(store: ArtemisStore, cycle: number): void {
  store.subscribe((state, previous) => {
    const ended = !previous.playing && previous.phase >= cycle && !prefersReducedMotion();
    if (state.preset === previous.preset || !ended || state.playing) return;
    state.play();
  });
}

export function followPlaybackRules(store: ArtemisStore, { cycle }: Timeline): ArtemisStore {
  store.setState({ ...playingRules(store, cycle), ...seekingRules(store, cycle) });
  playChapterAfterEnd(store, cycle);
  return store;
}
