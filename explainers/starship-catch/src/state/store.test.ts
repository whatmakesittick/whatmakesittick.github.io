import { describe, expect, it } from 'vitest';
import { RUN_STARTS } from '../model';
import { CHAPTER_CONTROL_DEFAULTS, createStarshipCatchStore, snapCatchMass } from './store';

describe('starship catch store', () => {
  it('opens on the booster sliding in, playing, with labels on', () => {
    const state = createStarshipCatchStore().getState();
    expect(state).toMatchObject({ phase: 50.5, playing: true, preset: 'why', speed: 1 });
    expect(state.view).toEqual({ forces: false, path: false, arms: false, labels: true });
    expect(state).toMatchObject(CHAPTER_CONTROL_DEFAULTS);
  });

  it('snaps the catch mass to the slider steps within the landing range', () => {
    expect(snapCatchMass(271)).toBe(272);
    expect(snapCatchMass(150)).toBe(200);
    expect(snapCatchMass(400)).toBe(344);
  });

  it('resets the chapter controls on a chapter change', () => {
    const store = createStarshipCatchStore();
    store.getState().setBurnEngines('3');
    store.getState().setCatchMassT(300);
    store.getState().applyPreset('fall');
    expect(store.getState()).toMatchObject(CHAPTER_CONTROL_DEFAULTS);
  });

  it('keeps the engine choice when the burn chapter switches its framing', () => {
    const store = createStarshipCatchStore();
    store.getState().applyPreset('burn');
    store.getState().setBurnEngines('5');
    store.getState().applyPreset('burnBay');
    expect(store.getState().burnEngines).toBe('5');
    store.getState().applyPreset('burn');
    expect(store.getState().burnEngines).toBe('5');
  });

  it('seeks each chapter to its moment and keeps a pause', () => {
    const store = createStarshipCatchStore();
    store.getState().pause();
    store.getState().applyPreset('ship');
    expect(store.getState()).toMatchObject({ phase: 79, playing: false, speed: 0.5 });
    store.getState().applyPreset('burnBay');
    expect(store.getState().phase).toBe(79);
    expect(RUN_STARTS.ship).toBe(71);
  });
});
