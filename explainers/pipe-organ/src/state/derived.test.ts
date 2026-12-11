import { describe, expect, it } from 'vitest';
import { speechAt } from '../model/speech';
import { assemblyStateOf } from './derived';
import { createPipeOrganStore } from './store';

const stateIn = (preset: string) => {
  const store = createPipeOrganStore();
  store.getState().applyPreset(preset);
  return store.getState();
};

describe('assemblyStateOf', () => {
  it('carries the controls and the speech at the phase', () => {
    const state = createPipeOrganStore({ phase: 500 }).getState();
    expect(assemblyStateOf(state)).toMatchObject({
      phase: 500,
      note: 48,
      windMm: 70,
      ...speechAt({ phase: 500, note: 48, stops: ['principal8'], blower: true }),
    });
    expect(assemblyStateOf(state).pipes).toHaveLength(8);
    expect(assemblyStateOf(state, 100).phase).toBe(100);
  });

  it('shows the teaching models at the mouth and bench chapters', () => {
    expect(assemblyStateOf(stateIn('instrument')).station).toBe('organ');
    expect(assemblyStateOf(stateIn('pipe')).station).toBe('mouth');
    expect(assemblyStateOf(stateIn('length')).station).toBe('bench');
    expect(assemblyStateOf(stateIn('stops')).station).toBe('organ');
  });

  it('sections the wind and chest views while the cutaway is on', () => {
    expect(assemblyStateOf(stateIn('wind')).section).toBe(true);
    expect(assemblyStateOf(stateIn('stops')).section).toBe(true);
    expect(assemblyStateOf(stateIn('action')).section).toBe(false);
    const state = stateIn('stops');
    expect(assemblyStateOf({ ...state, view: { ...state.view, cutaway: false } }).section).toBe(
      false,
    );
  });
});
