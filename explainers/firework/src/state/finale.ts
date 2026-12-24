import { FINALE } from '../model/finale';
import { CYCLE_UNITS, STILLS } from '../model/phases';
import { prefersReducedMotion } from '../reducedMotion';
import { PRESETS } from './presets';
import type { FireworkStore, FireworkStoreState } from './store';

type Start = Pick<FireworkStoreState, 'phase' | 'finale'>;

export function finaleStart({ preset }: Pick<FireworkStoreState, 'preset'>): Start {
  return prefersReducedMotion()
    ? { phase: STILLS[preset], finale: FINALE.still }
    : { phase: CYCLE_UNITS, finale: 0 };
}

function nextClock(state: FireworkStoreState, finale: number, deltaSeconds: number): number | null {
  if (prefersReducedMotion()) return finale;
  const next = finale + (deltaSeconds * state.speed) / PRESETS[state.preset].speed;
  return next < FINALE.seconds ? next : null;
}

export function runFinale(store: FireworkStore): FireworkStore {
  const state = store.getState();
  const leaving =
    <Values extends unknown[]>(run: (...values: Values) => void) =>
    (...values: Values) => {
      if (store.getState().finale !== null) store.setState({ finale: null });
      run(...values);
    };
  store.setState({
    tick: (deltaSeconds) => {
      const now = store.getState();
      if (now.finale === null) {
        state.tick(deltaSeconds);
        return;
      }
      const finale = nextClock(now, now.finale, deltaSeconds);
      if (finale !== now.finale) store.setState({ finale });
    },
    play: leaving(state.play),
    pause: leaving(state.pause),
    togglePlaying: leaving(state.togglePlaying),
    setPhase: leaving(state.setPhase),
    step: leaving(state.step),
    jumpToPhase: leaving(state.jumpToPhase),
    applyPreset: leaving(state.applyPreset),
    setView: leaving(state.setView),
    toggleView: leaving(state.toggleView),
    setFuse: leaving(state.setFuse),
    showMoment: leaving(state.showMoment),
    showInside: leaving(state.showInside),
    showTint: leaving(state.showTint),
  });
  return store;
}
