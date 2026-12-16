import { describe, expect, it } from 'vitest';
import { runAt } from '../model';
import { createAssemblyState, createLiveReader, writeAssemblyState } from './derived';
import { DEFAULT_VIEW } from './presets';

describe('starship catch derived state', () => {
  it('reads the run once per phase', () => {
    const read = createLiveReader();
    const first = read({ phase: 50 });
    expect(read({ phase: 50 })).toBe(first);
    expect(read({ phase: 51 })).not.toBe(first);
    expect(first).toEqual(runAt(50));
  });

  it('writes the run, the playing state and a copy of the view into the buffer', () => {
    const source = { phase: 30, playing: true, view: { ...DEFAULT_VIEW } };
    const state = createAssemblyState(source);
    const next = writeAssemblyState(state, {
      ...source,
      phase: 90,
      view: { ...DEFAULT_VIEW, path: true },
    });
    expect(next).toBe(state);
    expect(next.run.vehicle.id).toBe('ship');
    expect(next.view.path).toBe(true);
    expect(source.view.path).toBe(false);
  });
});
