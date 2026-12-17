import { describe, expect, it } from 'vitest';
import { CHAPTER_CONTROL_DEFAULTS, createAirTaxiStore, snapEarlyTilt } from './store';

describe('air taxi store', () => {
  it('opens on the pad, playing, with the airflow and labels on', () => {
    const state = createAirTaxiStore().getState();
    expect(state).toMatchObject({ phase: 0, playing: true, preset: 'hover', speed: 1 });
    expect(state.view).toEqual({ forces: false, airflow: true, cutaway: false, labels: true });
    expect(state).toMatchObject(CHAPTER_CONTROL_DEFAULTS);
  });

  it('snaps the early tilt to whole degrees from 0 to 40', () => {
    expect(snapEarlyTilt(12.4)).toBe(12);
    expect(snapEarlyTilt(-3)).toBe(0);
    expect(snapEarlyTilt(55)).toBe(40);
  });

  it('stops two propellers in the failure chapter and restores six elsewhere', () => {
    const store = createAirTaxiStore();
    store.getState().setEarlyTilt(30);
    store.getState().applyPreset('failure');
    expect(store.getState()).toMatchObject({ propellers: 'twoStopped', earlyTilt: 0, phase: 136 });
    store.getState().applyPreset('back');
    expect(store.getState()).toMatchObject(CHAPTER_CONTROL_DEFAULTS);
  });

  it('keeps the chapter controls and the phase when a chip changes the framing', () => {
    const store = createAirTaxiStore();
    store.getState().applyPreset('handover');
    store.getState().setEarlyTilt(20);
    store.getState().setPhase(40);
    store.getState().applyPreset('podClose');
    expect(store.getState()).toMatchObject({ earlyTilt: 20, phase: 40, speed: 0.5 });
    store.getState().applyPreset('linkageClose');
    expect(store.getState()).toMatchObject({ earlyTilt: 20, phase: 40, speed: 0.5 });
  });
});
