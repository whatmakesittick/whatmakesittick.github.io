import { describe, expect, it } from 'vitest';
import { posesAt } from '../model/brew';
import { assemblyStateOf } from './derived';
import { createCoffeeStore } from './store';

describe('assemblyStateOf', () => {
  it('carries the phase, machine, view and the poses of the phase', () => {
    const state = createCoffeeStore({ phase: 500 }).getState();
    expect(assemblyStateOf(state)).toEqual({
      phase: 500,
      machine: state.machine,
      view: state.view,
      ...posesAt(500),
    });
  });

  it('uses the given phase instead of the state phase', () => {
    const state = createCoffeeStore({ phase: 500 }).getState();
    const result = assemblyStateOf(state, 300);
    expect(result.phase).toBe(300);
    expect(result.moka).toEqual(posesAt(300).moka);
  });
});
