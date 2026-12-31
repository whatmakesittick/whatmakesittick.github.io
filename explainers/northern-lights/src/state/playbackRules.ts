import { parseOption } from '@core/ui/parse';
import { prefersReducedMotion } from '@core/reducedMotion';
import { PRESET_IDS } from '../ids';
import { REST_UNITS } from '../model';
import { NIGHT_RING, hasEnded } from './rules';
import type { AuroraStore } from './store';

export function followPlaybackRules(store: AuroraStore): AuroraStore {
  const { setPhase, step, jumpToPhase, play, pause, applyPreset } = store.getState();
  const letTheRingGo = () => {
    const { kp, turned } = store.getState();
    if (kp !== null || turned) store.setState(NIGHT_RING);
  };
  const playOn = () => {
    letTheRingGo();
    play();
  };
  store.setState({
    setPhase: (phase) => {
      letTheRingGo();
      setPhase(phase);
    },
    step: (delta) => {
      letTheRingGo();
      step(delta);
    },
    jumpToPhase: (id) => {
      store.setState({ ...NIGHT_RING, imf: 'south' });
      jumpToPhase(id);
    },
    play: playOn,
    togglePlaying: () => (store.getState().playing ? pause() : playOn()),
    applyPreset: (id) => {
      const still = prefersReducedMotion();
      if (hasEnded(store.getState()) && !still) store.setState({ pausedByPreset: true });
      applyPreset(id);
      if (still && !store.getState().playing) {
        store.setState({ phase: REST_UNITS[parseOption(id, PRESET_IDS)] });
      }
    },
  });
  return store;
}
