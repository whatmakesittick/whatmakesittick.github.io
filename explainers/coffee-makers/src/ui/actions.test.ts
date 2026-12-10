import { describe, expect, it } from 'vitest';
import { createCoffeeStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';

describe('chapter actions', () => {
  it('runs the machine action through setMachine and reports it as current', () => {
    const store = createCoffeeStore();
    CHAPTER_ACTIONS.machine.run?.(store.getState(), 'drip');
    expect(store.getState().machine).toBe('drip');
    expect(CHAPTER_ACTIONS.machine.current?.(store.getState())).toBe('drip');
  });

  it('puts the path step on the espresso machine and pauses', () => {
    const store = createCoffeeStore({ playing: true });
    CHAPTER_ACTIONS.pathStep.run?.(store.getState(), 'opv');
    const state = store.getState();
    expect(state.machine).toBe('espresso');
    expect(state.pathStep).toBe('opv');
    expect(state.playing).toBe(false);
    expect(CHAPTER_ACTIONS.pathStep.current?.(state)).toBe('opv');
  });

  it('clears the step when the pressed step is pressed again', () => {
    const store = createCoffeeStore({ playing: true });
    CHAPTER_ACTIONS.pathStep.run?.(store.getState(), 'opv');
    CHAPTER_ACTIONS.pathStep.run?.(store.getState(), 'opv');
    expect(store.getState().pathStep).toBeNull();
    CHAPTER_ACTIONS.pathStep.run?.(store.getState(), 'opv');
    CHAPTER_ACTIONS.pathStep.run?.(store.getState(), 'pump');
    expect(store.getState().pathStep).toBe('pump');
  });

  it('reports an empty current value without a path step', () => {
    const store = createCoffeeStore();
    expect(CHAPTER_ACTIONS.pathStep.current?.({ ...store.getState(), pathStep: null })).toBe('');
  });
});
