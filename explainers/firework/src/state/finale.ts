import type { PlaybackState } from '@core/explainer';
import { FINALE } from '../model/finale';
import { CYCLE_UNITS, STILLS } from '../model/phases';
import { prefersReducedMotion } from '@core/reducedMotion';
import { PRESETS } from './presets';
import type { FireworkStore, FireworkStoreState } from './store';

export type Interrupted = Pick<PlaybackState, 'phase' | 'playing' | 'pausedByPreset'>;

type Start = Pick<FireworkStoreState, 'phase' | 'finale' | 'interrupted' | 'air' | 'angle'>;
type Stop = Partial<Interrupted> & Pick<FireworkStoreState, 'finale'>;

export function finaleStart(state: FireworkStoreState): Start {
  const { preset, phase, playing, pausedByPreset } = state;
  const interrupted = { phase, playing, pausedByPreset };
  const clock = prefersReducedMotion()
    ? { phase: STILLS[preset], finale: FINALE.still }
    : { phase: CYCLE_UNITS, finale: 0 };
  return { ...clock, interrupted, air: 'on', angle: 'front' };
}

export function finaleStop({ interrupted }: Pick<FireworkStoreState, 'interrupted'>): Stop {
  return { ...interrupted, finale: null };
}

function finaleEnd(state: FireworkStoreState): Stop {
  return state.pausedByPreset ? { finale: null } : finaleStop(state);
}

function nextClock(state: FireworkStoreState, finale: number, deltaSeconds: number): number {
  if (prefersReducedMotion()) return finale;
  return finale + (deltaSeconds * state.speed) / PRESETS[state.preset].speed;
}

type Leave = (state: FireworkStoreState) => Stop;

export function runFinale(store: FireworkStore): FireworkStore {
  const state = store.getState();
  const after =
    (leave: Leave) =>
    <Values extends unknown[]>(run: (...values: Values) => void) =>
    (...values: Values) => {
      const now = store.getState();
      if (now.finale !== null) store.setState(leave(now));
      run(...values);
    };
  const leaving = after(() => ({ finale: null }));
  const returning = after(finaleStop);
  store.setState({
    tick: (deltaSeconds) => {
      const now = store.getState();
      if (now.finale === null) {
        state.tick(deltaSeconds);
        return;
      }
      const finale = nextClock(now, now.finale, deltaSeconds);
      if (finale >= FINALE.seconds) store.setState(finaleEnd(now));
      else if (finale !== now.finale) store.setState({ finale });
    },
    play: leaving(state.play),
    pause: leaving(state.pause),
    togglePlaying: leaving(state.togglePlaying),
    setPhase: leaving(state.setPhase),
    step: leaving(state.step),
    jumpToPhase: leaving(state.jumpToPhase),
    applyPreset: returning(state.applyPreset),
    setView: returning(state.setView),
    toggleView: returning(state.toggleView),
    setFuse: returning(state.setFuse),
    showMoment: returning(state.showMoment),
    showInside: returning(state.showInside),
    showTint: returning(state.showTint),
  });
  return store;
}
