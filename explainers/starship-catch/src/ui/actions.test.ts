import { describe, expect, it } from 'vitest';
import { MOMENTS, RUN_STARTS } from '../model';
import { createStarshipCatchStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { STARSHIP_CATCH_CHOICES } from './dock';

const [vehicleChoice] = STARSHIP_CATCH_CHOICES;
const GAP_PHASE = 69.5;

function act(
  store: ReturnType<typeof createStarshipCatchStore>,
  id: keyof typeof CHAPTER_ACTIONS,
  value: string,
) {
  CHAPTER_ACTIONS[id].run(store.getState(), value);
}

describe('starship catch actions and dock', () => {
  it('follows the scrubber with the vehicle choice, the gap counting as the ship', () => {
    const store = createStarshipCatchStore();
    expect(vehicleChoice.select(store.getState())).toBe('booster');
    store.getState().setPhase(GAP_PHASE);
    expect(vehicleChoice.select(store.getState())).toBe('ship');
    expect(CHAPTER_ACTIONS.vehicle.current?.(store.getState())).toBe('ship');
  });

  it('seeks to each run from the dock and keeps the playing state, also from the gap', () => {
    const store = createStarshipCatchStore();
    store.getState().pause();
    store.getState().setPhase(GAP_PHASE);
    vehicleChoice.apply(store.getState(), 'ship');
    expect(store.getState()).toMatchObject({ phase: RUN_STARTS.ship, playing: false });
    store.getState().setPhase(GAP_PHASE);
    vehicleChoice.apply(store.getState(), 'booster');
    expect(store.getState()).toMatchObject({ phase: RUN_STARTS.booster, playing: false });
  });

  it('starts a run from the chapter chip', () => {
    const store = createStarshipCatchStore();
    store.getState().pause();
    act(store, 'vehicle', 'ship');
    expect(store.getState()).toMatchObject({ phase: RUN_STARTS.ship, playing: true });
  });

  it('pauses on a moment and marks it current', () => {
    const store = createStarshipCatchStore();
    act(store, 'moment', 'fiveEngines');
    expect(store.getState()).toMatchObject({ phase: MOMENTS.fiveEngines, playing: false });
    expect(CHAPTER_ACTIONS.moment.current?.(store.getState())).toBe('fiveEngines');
    store.getState().setPhase(MOMENTS.fiveEngines + 0.2);
    expect(CHAPTER_ACTIONS.moment.current?.(store.getState())).toBe('');
  });

  it('picks the engine count for the burn readouts', () => {
    const store = createStarshipCatchStore();
    act(store, 'engines', '5');
    expect(CHAPTER_ACTIONS.engines.current?.(store.getState())).toBe('5');
  });

  it('switches the burn framing without moving the scrubber', () => {
    const store = createStarshipCatchStore();
    store.getState().applyPreset('burn');
    store.getState().setPhase(35.3);
    act(store, 'framing', 'bay');
    expect(store.getState()).toMatchObject({ preset: 'burnBay', phase: 35.3 });
    expect(CHAPTER_ACTIONS.framing.current?.(store.getState())).toBe('bay');
    store.getState().setPhase(37.1);
    act(store, 'framing', 'plume');
    expect(store.getState()).toMatchObject({ preset: 'burn', phase: 37.1 });
    expect(CHAPTER_ACTIONS.framing.current?.(store.getState())).toBe('plume');
    act(store, 'framing', 'plume');
    expect(store.getState().phase).toBe(37.1);
  });
});
