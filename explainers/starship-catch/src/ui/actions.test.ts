import { describe, expect, it } from 'vitest';
import type { PresetId } from '../ids';
import { MOMENTS, RUN_STARTS } from '../model';
import { createStarshipCatchStore } from '../state';
import { CHAPTER_ACTIONS, settledPhase } from './actions';
import { CLOSE_STARTS, STARSHIP_CATCH_CHOICES, WIDE_STARTS } from './dock';

const [vehicleChoice] = STARSHIP_CATCH_CHOICES;
const GAP_PHASE = 69.5;
const FIXED_VIEW_PRESETS: readonly PresetId[] = ['why', 'arms'];
const STEP_SETTLE_S = 0.3;

function pausedIn(preset: PresetId) {
  const store = createStarshipCatchStore();
  store.getState().applyPreset(preset);
  store.getState().pause();
  return store;
}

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

  it('seeks to each run from the dock in a chase view and keeps the playing state', () => {
    const store = pausedIn('fall');
    store.getState().setPhase(GAP_PHASE);
    vehicleChoice.apply(store.getState(), 'ship');
    expect(store.getState()).toMatchObject({ phase: RUN_STARTS.ship, playing: false });
    store.getState().setPhase(GAP_PHASE);
    vehicleChoice.apply(store.getState(), 'booster');
    expect(store.getState()).toMatchObject({ phase: RUN_STARTS.booster, playing: false });
  });

  it('seeks to where each vehicle comes into a fixed view', () => {
    FIXED_VIEW_PRESETS.forEach((preset) => {
      const store = pausedIn(preset);
      vehicleChoice.apply(store.getState(), 'ship');
      expect(store.getState().phase, preset).toBe(WIDE_STARTS.ship);
      expect(vehicleChoice.select(store.getState())).toBe('ship');
      act(store, 'vehicle', 'booster');
      expect(store.getState(), preset).toMatchObject({ phase: WIDE_STARTS.booster });
      expect(vehicleChoice.select(store.getState())).toBe('booster');
    });
  });

  it('seeks to where each vehicle comes into the catch close-up', () => {
    const store = pausedIn('weight');
    vehicleChoice.apply(store.getState(), 'ship');
    expect(store.getState().phase).toBe(CLOSE_STARTS.ship);
    vehicleChoice.apply(store.getState(), 'booster');
    expect(store.getState().phase).toBe(CLOSE_STARTS.booster);
  });

  it('starts a run from the chapter chip', () => {
    const store = pausedIn('ship');
    act(store, 'vehicle', 'ship');
    expect(store.getState()).toMatchObject({ phase: RUN_STARTS.ship, playing: true });
  });

  it('pauses just after a moment, once the step has settled, and marks it current', () => {
    const store = createStarshipCatchStore();
    act(store, 'moment', 'fiveEngines');
    expect(store.getState()).toMatchObject({ playing: false });
    expect(store.getState().phase).toBeCloseTo(MOMENTS.fiveEngines + STEP_SETTLE_S, 9);
    expect(CHAPTER_ACTIONS.moment.current?.(store.getState())).toBe('fiveEngines');
    store.getState().setPhase(MOMENTS.fiveEngines);
    expect(CHAPTER_ACTIONS.moment.current?.(store.getState())).toBe('');
    store.getState().setPhase(settledPhase('caught'));
    expect(store.getState().phase).toBeGreaterThan(MOMENTS.caught);
    expect(CHAPTER_ACTIONS.moment.current?.(store.getState())).toBe('caught');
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
