import { describe, expect, it } from 'vitest';
import { createHoverboardStore } from './store';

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
});
