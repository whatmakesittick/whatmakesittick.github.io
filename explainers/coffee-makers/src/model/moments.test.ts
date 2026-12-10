import { describe, expect, it } from 'vitest';
import { MOMENT_IDS } from '../ids';
import { MOMENT_UNITS } from './moments';

describe('moments', () => {
  it('sits on the phase edges and the espresso peak', () => {
    expect(MOMENT_UNITS.flowStart).toBe(220);
    expect(MOMENT_UNITS.espressoPeak).toBeCloseTo(380);
    expect(MOMENT_UNITS.firstDrop).toBe(420);
    expect(MOMENT_UNITS.mokaPeak).toBeCloseTo(860);
    expect(MOMENT_UNITS.mokaSputter).toBeCloseTo(860);
    expect(MOMENT_UNITS.dripLastSlug).toBeCloseTo(860);
    expect(MOMENT_UNITS.espressoRelease).toBeCloseTo(860);
  });

  it('gives every moment a position', () => {
    expect(Object.keys(MOMENT_UNITS).sort()).toEqual([...MOMENT_IDS].sort());
  });
});
