import { afterEach, describe, expect, it, vi } from 'vitest';
import { FINALE } from '../model/finale';
import { CYCLE_UNITS, MOMENTS, STILLS } from '../model/phases';
import { viewOf } from './derived';
import type { FireworkStoreState } from './store';
import { createFireworkStore } from './store';

const FRAME_S = 0.05;

function inTheFinale() {
  const store = createFireworkStore();
  store.getState().applyPreset('pattern');
  store.getState().toggleFinale();
  store.getState().tick(1);
  return store;
}

const WAYS_OUT: Readonly<Record<string, (state: FireworkStoreState) => void>> = {
  button: (state) => state.toggleFinale(),
  play: (state) => state.togglePlaying(),
  scrubber: (state) => state.setPhase(MOMENTS.climbing),
  arrowKey: (state) => state.step(-1),
  phaseButton: (state) => state.jumpToPhase('launch'),
  chapter: (state) => state.applyPreset('round'),
  pattern: (state) => state.setPacking('ring'),
  samePattern: (state) => state.setPacking('heart'),
  air: (state) => state.setAir('off'),
  sameAir: (state) => state.setAir('on'),
  angle: (state) => state.setAngle('side'),
  fuse: (state) => state.setFuse(3),
  moment: (state) => state.showMoment('inTube'),
  cut: (state) => state.showInside(false),
  tint: (state) => state.showTint(false),
  labels: (state) => state.toggleView('labels'),
};

describe('the finale in the store', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('runs in real time beside the timeline and rests at the end of the show', () => {
    const store = inTheFinale();
    expect(store.getState().finale).toBeCloseTo(1);
    expect(store.getState()).toMatchObject({ playing: false, phase: CYCLE_UNITS });
    expect(viewOf(store.getState())).toBe('finale');
    for (let at = 1; at < FINALE.seconds + FRAME_S; at += FRAME_S) store.getState().tick(FRAME_S);
    expect(store.getState()).toMatchObject({ finale: null, playing: false, phase: CYCLE_UNITS });
    expect(viewOf(store.getState())).toBe('pair');
  });

  it('follows the speed slider', () => {
    const store = inTheFinale();
    store.getState().setSpeed(store.getState().speed / 2);
    store.getState().tick(1);
    expect(store.getState().finale).toBeCloseTo(1.5);
  });

  it.each(Object.entries(WAYS_OUT))('ends with the %s', (_name, leave) => {
    const store = inTheFinale();
    leave(store.getState());
    expect(store.getState().finale).toBeNull();
    expect(viewOf(store.getState())).not.toBe('finale');
  });

  it('plays the burst of a pattern chosen in the middle of it', () => {
    const store = inTheFinale();
    store.getState().setPacking('heart');
    expect(store.getState()).toMatchObject({ playing: true, phase: MOMENTS.starsLit });
  });

  it('starts the show of the shell from the stand when the reader presses play', () => {
    const store = inTheFinale();
    store.getState().togglePlaying();
    expect(store.getState()).toMatchObject({ playing: true, phase: 0 });
  });

  it('stays through a reset of the camera', () => {
    const store = inTheFinale();
    store.getState().resetCamera();
    expect(store.getState().finale).not.toBeNull();
  });

  it('is one still picture for a reader who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const store = inTheFinale();
    const redraw = vi.fn();
    store.subscribe(redraw);
    store.getState().tick(FINALE.seconds);
    expect(redraw).not.toHaveBeenCalled();
    expect(store.getState()).toMatchObject({ finale: FINALE.still, playing: false });
    store.getState().toggleFinale();
    expect(store.getState()).toMatchObject({
      finale: null,
      playing: false,
      phase: STILLS.pattern,
    });
  });
});
