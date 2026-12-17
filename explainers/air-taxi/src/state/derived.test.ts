import { describe, expect, it } from 'vitest';
import { flightAt } from '../model';
import { createAssemblyState, createLiveReader, writeAssemblyState } from './derived';
import { DEFAULT_VIEW } from './presets';

describe('air taxi derived state', () => {
  it('reads the flight once per phase and choice', () => {
    const read = createLiveReader();
    const source = { phase: 38, propellers: 'allSix', earlyTilt: 0 } as const;
    const first = read(source);
    expect(read(source)).toBe(first);
    expect(read({ ...source, earlyTilt: 30 })).not.toBe(first);
    expect(first).toEqual(flightAt(38, 'allSix', 0));
  });

  it('writes the flight, the playing state and a copy of the view into the buffer', () => {
    const source = {
      phase: 30,
      playing: true,
      propellers: 'allSix',
      earlyTilt: 0,
      view: { ...DEFAULT_VIEW },
    } as const;
    const state = createAssemblyState(source, undefined, 'dark');
    const next = writeAssemblyState(state, {
      ...source,
      phase: 150,
      propellers: 'twoStopped',
      view: { ...DEFAULT_VIEW, forces: true },
    });
    expect(next).toBe(state);
    expect(next.flight.stopped.filter(Boolean)).toHaveLength(2);
    expect(next.view.forces).toBe(true);
    expect(source.view.forces).toBe(false);
    expect(next.scheme).toBe('dark');
  });
});
