import { toRadians } from '@core/math';
import { describe, expect, it } from 'vitest';
import { FIT_KEYS, MOMENTS } from '../model/phases';
import { PRESETS } from './presets';
import { CHAPTER_CONTROL_DEFAULTS, clampKneeBend, createHumanoidRobotStore } from './store';
import type { HumanoidRobotStore } from './store';

const END_S = 30;
const WALK_S = 4.2;
const DEEP_BEND = toRadians(110);

function bentInTheWalk(): HumanoidRobotStore {
  const store = createHumanoidRobotStore();
  store.getState().applyPreset('knee');
  store.getState().setKneeBend(DEEP_BEND);
  return store;
}

describe('humanoid robot store', () => {
  it('opens on the first chapter: playing, shell off and revealing, clean fit', () => {
    const state = createHumanoidRobotStore().getState();
    expect(state).toMatchObject({
      phase: 0,
      playing: true,
      preset: 'body',
      speed: 1,
      fit: 'clean',
      reveal: true,
    });
    expect(state.view).toEqual({ shell: false, forces: false, cables: false, labels: true });
    expect(state).toMatchObject(CHAPTER_CONTROL_DEFAULTS);
  });

  it('keeps the knee bend within 0 to 110 degrees', () => {
    expect(clampKneeBend(toRadians(-5))).toBe(0);
    expect(clampKneeBend(toRadians(140))).toBeCloseTo(toRadians(110));
    expect(clampKneeBend(toRadians(30))).toBeCloseTo(toRadians(30));
  });

  it('pauses when a knee bend is set and clears it when play is pressed', () => {
    const store = createHumanoidRobotStore();
    store.getState().setKneeBend(toRadians(60));
    expect(store.getState()).toMatchObject({ playing: false, kneeBend: toRadians(60) });
    store.getState().play();
    expect(store.getState()).toMatchObject({ playing: true, kneeBend: null });
    store.getState().pause();
    store.getState().setKneeBend(toRadians(20));
    store.getState().togglePlaying();
    expect(store.getState().kneeBend).toBeNull();
  });

  it('keeps the knee bend while the scrubber stays in the walk', () => {
    const store = bentInTheWalk();
    store.getState().setPhase(WALK_S);
    store.getState().step(1);
    expect(store.getState().kneeBend).toBeCloseTo(DEEP_BEND);
  });

  it('drops the knee bend once the scene time leaves the walk', () => {
    const leave: readonly ((store: HumanoidRobotStore) => void)[] = [
      (store) => store.getState().setPhase(FIT_KEYS.upperSeated),
      (store) => store.getState().jumpToPhase('seat'),
      (store) => store.getState().setPhase(MOMENTS.rodSeated),
    ];
    leave.forEach((move) => {
      const store = bentInTheWalk();
      move(store);
      expect(store.getState()).toMatchObject({ kneeBend: null, playing: false });
    });
  });

  it('seeks to the knee chapter start when the slider is dragged outside the walk', () => {
    const store = createHumanoidRobotStore();
    store.getState().setPhase(FIT_KEYS.rodSeated);
    store.getState().setKneeBend(DEEP_BEND);
    expect(store.getState()).toMatchObject({ phase: PRESETS.knee.startAt, playing: false });
    expect(store.getState().kneeBend).toBeCloseTo(DEEP_BEND);
  });

  it('resets the chapter controls on a chapter change but keeps the fit', () => {
    const store = createHumanoidRobotStore();
    const { setGait, setGrip, setFocus, setKneeBend, setFit, applyPreset } = store.getState();
    setGait('flat');
    setGrip('light');
    setFocus('linear');
    setKneeBend(toRadians(45));
    setFit('miss');
    applyPreset('knee');
    expect(store.getState()).toMatchObject({ ...CHAPTER_CONTROL_DEFAULTS, fit: 'miss' });
    expect(store.getState()).toMatchObject({ phase: 1.4, speed: 0.25, reveal: false });
  });

  it('keeps the chapter controls and the phase when a chip changes the framing', () => {
    const store = createHumanoidRobotStore();
    store.getState().applyPreset('walk');
    store.getState().setGait('flat');
    store.getState().setPhase(5);
    store.getState().applyPreset('soleView');
    expect(store.getState()).toMatchObject({ gait: 'flat', phase: 5, speed: 0.25 });
    expect(store.getState().view).toMatchObject({ shell: true, forces: true });
  });

  it('ends the reveal when the shell toggle is pressed, and only then', () => {
    const store = createHumanoidRobotStore();
    store.getState().applyPreset('walk');
    store.getState().applyPreset('body');
    expect(store.getState()).toMatchObject({ reveal: true, view: { shell: false } });
    store.getState().toggleView('forces');
    expect(store.getState().reveal).toBe(true);
    store.getState().toggleView('shell');
    expect(store.getState()).toMatchObject({ reveal: false, view: { shell: true } });
  });

  it('plays the next chapter when the reader scrolls on after the end', () => {
    const store = createHumanoidRobotStore();
    store.getState().applyPreset('real');
    store.getState().tick(END_S);
    expect(store.getState()).toMatchObject({ phase: END_S, playing: false });
    store.getState().applyPreset('fit');
    expect(store.getState()).toMatchObject({ preset: 'fit', phase: 13.2, playing: true });
  });

  it('keeps a pause the reader chose, and a framing chip at the end, paused', () => {
    const store = createHumanoidRobotStore();
    store.getState().applyPreset('walk');
    store.getState().pause();
    store.getState().applyPreset('fit');
    expect(store.getState().playing).toBe(false);
    store.getState().setPhase(END_S);
    store.getState().applyPreset('bayView');
    expect(store.getState().playing).toBe(false);
  });
});
