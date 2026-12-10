import { describe, expect, it } from 'vitest';
import { CHAPTER_CONTROL_DEFAULTS, PRESETS } from './presets';
import { createCoffeeStore } from './store';

describe('coffee store', () => {
  it('opens on the job chapter with default controls', () => {
    expect(createCoffeeStore().getState()).toMatchObject({
      preset: 'job',
      phase: 40,
      machine: 'moka',
      boilerTempC: 70,
      heaterW: 1000,
      grindUm: 400,
      pathStep: null,
      view: { cutaway: true, labels: true },
    });
  });

  it('snaps and clamps the sliders', () => {
    const store = createCoffeeStore();
    store.getState().setBoilerTemp(73);
    store.getState().setHeaterPower(1023);
    store.getState().setGrind(404);
    expect(store.getState()).toMatchObject({ boilerTempC: 75, heaterW: 1000, grindUm: 400 });
    store.getState().setBoilerTemp(500);
    store.getState().setHeaterPower(0);
    store.getState().setGrind(9999);
    expect(store.getState()).toMatchObject({ boilerTempC: 120, heaterW: 600, grindUm: 700 });
  });

  it.each(['moka', 'puck'] as const)('reframes the camera on a machine change in %s', (preset) => {
    const store = createCoffeeStore();
    store.getState().applyPreset(preset);
    const before = store.getState().cameraResetToken;
    store.getState().setMachine('drip');
    expect(store.getState().machine).toBe('drip');
    expect(store.getState().cameraResetToken).toBe(before + 1);
  });

  it.each(['job', 'cup'] as const)('keeps the camera on a machine change in %s', (preset) => {
    const store = createCoffeeStore();
    store.getState().applyPreset(preset);
    store.getState().setMachine('espresso');
    const before = store.getState().cameraResetToken;
    store.getState().setMachine('moka');
    expect(store.getState().machine).toBe('moka');
    expect(store.getState().cameraResetToken).toBe(before);
  });

  it('ignores the machine already chosen', () => {
    const store = createCoffeeStore();
    store.getState().applyPreset('moka');
    const before = store.getState().cameraResetToken;
    store.getState().setMachine('moka');
    expect(store.getState().cameraResetToken).toBe(before);
  });

  it('resets the controls and sets the machine on a chapter change', () => {
    const store = createCoffeeStore();
    const state = () => store.getState();
    state().setBoilerTemp(100);
    state().setHeaterPower(1500);
    state().setGrind(600);
    state().setPathStep('pump');
    state().applyPreset('puck');
    expect(state()).toMatchObject({ ...CHAPTER_CONTROL_DEFAULTS, machine: PRESETS.puck.machine });
  });

  it('keeps the controls when the same chapter is applied again', () => {
    const store = createCoffeeStore();
    store.getState().applyPreset('espresso');
    store.getState().setGrind(600);
    store.getState().setPathStep('valve');
    store.getState().applyPreset('espresso');
    expect(store.getState()).toMatchObject({ grindUm: 600, pathStep: 'valve' });
  });

  it('clears the path step when another machine is chosen', () => {
    const store = createCoffeeStore();
    store.getState().setMachine('espresso');
    store.getState().setPathStep('valve');
    store.getState().setMachine('moka');
    expect(store.getState().pathStep).toBeNull();
  });
});
