import { describe, expect, it } from 'vitest';
import { PRESET_IDS } from '../ids';
import { CYCLE_SECONDS } from '../model';
import { PRESETS } from './presets';
import { createHoverboardStore } from './store';
import type { HoverboardStore } from './store';

const NEAR_END_S = CYCLE_SECONDS - 1;
const FRAME_S = 0.25;
const MID_CRUISE_S = 30;

function playToEnd(store: HoverboardStore): void {
  while (store.getState().playing) store.getState().tick(FRAME_S);
}

describe('hoverboard store', () => {
  it('opens on the board chapter, playing at six seconds', () => {
    expect(createHoverboardStore().getState()).toMatchObject({
      preset: 'board',
      phase: 6,
      playing: true,
      speed: 1,
      riderKg: 75,
      motors: 'all',
      batteryKg: 30,
      view: { airflow: false, forces: false, centreOfMass: false, labels: true },
    });
  });

  it('snaps the battery mass to the slider steps and range', () => {
    const store = createHoverboardStore();
    store.getState().setBatteryKg(43);
    expect(store.getState().batteryKg).toBe(45);
    store.getState().setBatteryKg(400);
    expect(store.getState().batteryKg).toBe(150);
    store.getState().setBatteryKg(0);
    expect(store.getState().batteryKg).toBe(10);
  });

  it('keeps the phase and the playing state when the rider or the motors change', () => {
    const store = createHoverboardStore({ phase: 37 });
    store.getState().setRiderKg(100);
    store.getState().setMotors('oneOut');
    expect(store.getState()).toMatchObject({
      phase: 37,
      playing: true,
      riderKg: 100,
      motors: 'oneOut',
    });
  });

  it('stops a motor in the failure chapter and restores it in the others', () => {
    const store = createHoverboardStore();
    const state = () => store.getState();
    state().setRiderKg(60);
    state().setBatteryKg(80);
    state().applyPreset('failure');
    expect(state()).toMatchObject({ motors: 'oneOut', batteryKg: 30, riderKg: 60, phase: 9.5 });
    state().applyPreset('energy');
    expect(state()).toMatchObject({ motors: 'all', batteryKg: 30, riderKg: 60, phase: 30 });
  });

  it('keeps the controls when the same chapter is applied again', () => {
    const store = createHoverboardStore();
    store.getState().applyPreset('energy');
    store.getState().setBatteryKg(60);
    store.getState().applyPreset('energy');
    expect(store.getState().batteryKg).toBe(60);
  });

  it('plays the next chapter once the run has ended by itself', () => {
    const store = createHoverboardStore({ phase: NEAR_END_S });
    playToEnd(store);
    expect(store.getState()).toMatchObject({ phase: CYCLE_SECONDS, playing: false });
    store.getState().applyPreset('lift');
    expect(store.getState()).toMatchObject({ phase: PRESETS.lift.startAt, playing: true });
  });

  it('keeps a reader who paused paused in the next chapter', () => {
    const store = createHoverboardStore({ phase: MID_CRUISE_S });
    store.getState().togglePlaying();
    store.getState().applyPreset('lift');
    expect(store.getState().playing).toBe(false);
    store.getState().setPhase(CYCLE_SECONDS);
    store.getState().applyPreset('energy');
    expect(store.getState().playing).toBe(false);
  });

  it('never starts a chapter on its own after a pause at mount', () => {
    const store = createHoverboardStore();
    store.getState().pause();
    PRESET_IDS.forEach((id) => {
      store.getState().applyPreset(id);
      expect(store.getState()).toMatchObject({ preset: id, playing: false });
    });
  });

  it('rests a chapter that opens without playing on its still frame', () => {
    const store = createHoverboardStore();
    store.getState().pause();
    store.getState().applyPreset('moving');
    expect(store.getState().phase).toBe(19.5);
    store.getState().applyPreset('failure');
    expect(store.getState().phase).toBe(13);
    store.getState().applyPreset('lift');
    expect(store.getState().phase).toBe(PRESETS.lift.startAt);
  });

  it('opens a playing chapter at its start', () => {
    const store = createHoverboardStore();
    store.getState().applyPreset('moving');
    expect(store.getState()).toMatchObject({ phase: PRESETS.moving.startAt, playing: true });
  });

  it('moves to the still frame when playback stops as the chapter opens', () => {
    const store = createHoverboardStore();
    store.getState().applyPreset('failure');
    store.getState().pause();
    expect(store.getState()).toMatchObject({ phase: PRESETS.failure.stillAt, playing: false });
  });

  it('keeps the phase when the reader pauses inside a chapter', () => {
    const store = createHoverboardStore();
    store.getState().applyPreset('moving');
    store.getState().tick(FRAME_S);
    const { phase } = store.getState();
    store.getState().pause();
    expect(store.getState()).toMatchObject({ phase, playing: false });
  });
});
