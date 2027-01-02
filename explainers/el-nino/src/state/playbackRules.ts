import type { Timeline } from '@core/explainer';
import { runOf } from '../model/ocean';
import { ONE_WAVE_SPAN } from '../model/waves';
import { prefersReducedMotion } from '@core/reducedMotion';
import { PRESETS } from './presets';
import { THE_EVENT, WAVE_STILLS, playFrom } from './store';
import type { Change, ElNinoStore, ElNinoStoreState } from './store';

type Playing = Pick<ElNinoStoreState, 'tick' | 'play' | 'togglePlaying'>;
type Seeking = Pick<ElNinoStoreState, 'setPhase' | 'step' | 'jumpToPhase' | 'applyPreset'>;

function waveHasPassed(state: ElNinoStoreState): boolean {
  return !state.playing && runOf(state) === 'oneWave' && state.phase >= ONE_WAVE_SPAN.end;
}

function restAfterWave({ phase }: ElNinoStoreState): Change {
  return {
    phase: Math.max(phase, ONE_WAVE_SPAN.end),
    playing: false,
    pausedByPreset: !prefersReducedMotion(),
  };
}

function handTheClockBack(store: ElNinoStore): void {
  const { wind, place } = store.getState();
  if (wind !== null || place !== null) store.setState({ wind: null, place: null });
}

function playingRules(store: ElNinoStore, timeline: Timeline): Playing {
  const { tick, play, togglePlaying } = store.getState();
  const again = (action: () => void) => () => {
    handTheClockBack(store);
    if (waveHasPassed(store.getState())) store.setState(playFrom(ONE_WAVE_SPAN.start));
    else action();
  };
  return {
    tick: (deltaSeconds) => {
      const state = store.getState();
      const { phase, playing, speed } = state;
      const next = phase + timeline.rate(speed, phase) * deltaSeconds;
      const passes = playing && runOf(state) === 'oneWave' && next >= ONE_WAVE_SPAN.end;
      if (passes) store.setState(restAfterWave(state));
      else tick(deltaSeconds);
    },
    play: again(play),
    togglePlaying: again(togglePlaying),
  };
}

function seekingRules(store: ElNinoStore): Seeking {
  const { setPhase, step, jumpToPhase, applyPreset } = store.getState();
  const released = (action: (value: number) => void) => (value: number) => {
    handTheClockBack(store);
    action(value);
  };
  return {
    setPhase: released(setPhase),
    step: released(step),
    jumpToPhase: (id) => {
      store.setState({ ...THE_EVENT, place: null });
      jumpToPhase(id);
    },
    applyPreset: (id) => {
      applyPreset(id);
      const { playing, preset } = store.getState();
      if (preset === 'wave' && !playing && prefersReducedMotion()) {
        store.setState({ phase: WAVE_STILLS.series });
      }
    },
  };
}

function playChapterAfterEnd(store: ElNinoStore, cycle: number): void {
  store.subscribe((state, previous) => {
    const ended = !previous.playing && previous.phase >= cycle && !prefersReducedMotion();
    if (state.preset === previous.preset || !ended || state.playing) return;
    if (PRESETS[state.preset].pauseAt === undefined) state.play();
    else if (!state.pausedByPreset) store.setState({ pausedByPreset: true });
  });
}

export function followPlaybackRules(store: ElNinoStore, timeline: Timeline): ElNinoStore {
  store.setState({ ...playingRules(store, timeline), ...seekingRules(store) });
  playChapterAfterEnd(store, timeline.cycle);
  return store;
}
