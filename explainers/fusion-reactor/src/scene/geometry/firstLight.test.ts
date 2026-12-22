import { describe, expect, it } from 'vitest';
import { firstLightAt } from './firstLight';

describe('first light', () => {
  it('starts dark with the house light up and ends clear with it down', () => {
    expect(firstLightAt(0)).toEqual({
      startUp: 0,
      bands: 0,
      clearness: 0,
      haze: 0,
      edge: 0,
      dim: 0,
    });
    const steady = firstLightAt(1);
    expect(steady.clearness).toBe(1);
    expect(steady.edge).toBeCloseTo(1);
    expect(steady.dim).toBeCloseTo(1);
  });

  it('flashes before the bands race', () => {
    expect(firstLightAt(0.18).startUp).toBeGreaterThan(1);
    expect(firstLightAt(0.18).bands).toBe(0);
    expect(firstLightAt(0.45).bands).toBe(1);
  });
});
