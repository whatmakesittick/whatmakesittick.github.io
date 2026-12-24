import { afterEach, describe, expect, it, vi } from 'vitest';
import { FINALE } from '../model/finale';
import { CYCLE_UNITS, MOMENTS, STILLS } from '../model/phases';
import { viewOf } from './derived';
import type { FireworkStore, FireworkStoreState } from './store';
import { createFireworkStore } from './store';

const FRAME_S = 0.05;
const PAUSED_AT = 24.5;

function inTheFinale() {
  const store = createFireworkStore();
  store.getState().applyPreset('pattern');
  store.getState().toggleFinale();
  store.getState().tick(1);
  return store;
}

function afterAPause() {
  const store = createFireworkStore();
  store.getState().applyPreset('pattern');
  store.getState().setPhase(PAUSED_AT);
  store.getState().pause();
  store.getState().toggleFinale();
  store.getState().tick(1);
  return store;
}

function playOut(store: FireworkStore): void {
  for (let at = 0; at < FINALE.seconds; at += FRAME_S) store.getState().tick(FRAME_S);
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
    playOut(store);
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

  it('flies with air and faces the reader, and leaves both choices so', () => {
    [playOut, (store: FireworkStore) => store.getState().toggleFinale()].forEach((leave) => {
      const store = createFireworkStore();
      store.getState().applyPreset('pattern');
      store.getState().setAir('off');
      store.getState().setAngle('side');
      store.getState().toggleFinale();
      expect(store.getState()).toMatchObject({ air: 'on', angle: 'front', packing: 'heart' });
      leave(store);
      expect(store.getState()).toMatchObject({ finale: null, air: 'on', angle: 'front' });
    });
  });

  it('gives a running show back where the button interrupted it', () => {
    const store = createFireworkStore();
    store.getState().applyPreset('pattern');
    store.getState().tick(1);
    const { phase } = store.getState();
    store.getState().toggleFinale();
    store.getState().tick(1);
    store.getState().toggleFinale();
    expect(store.getState()).toMatchObject({ finale: null, playing: true, phase });
  });

  it('gives a paused reader the paused moment back', () => {
    [playOut, (store: FireworkStore) => store.getState().toggleFinale()].forEach((leave) => {
      const store = afterAPause();
      leave(store);
      expect(store.getState()).toMatchObject({ finale: null, playing: false, phase: PAUSED_AT });
      store.getState().applyPreset('star');
      expect(store.getState()).toMatchObject({ playing: false, phase: STILLS.star });
    });
  });

  it.each(['chapter', 'fuse', 'moment', 'cut', 'labels'])(
    'keeps the pause of a reader who leaves with the %s',
    (way) => {
      const store = afterAPause();
      WAYS_OUT[way](store.getState());
      store.getState().applyPreset('star');
      expect(store.getState()).toMatchObject({ playing: false, phase: STILLS.star });
    },
  );

  it('goes to the shell of a pattern chosen in the middle of it, and on to its burst', () => {
    const store = inTheFinale();
    store.getState().setPacking('heart');
    expect(store.getState()).toMatchObject({ playing: true, finale: null });
    expect(viewOf(store.getState())).toBe('ride');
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
