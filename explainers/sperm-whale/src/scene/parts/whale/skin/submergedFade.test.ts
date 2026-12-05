import { describe, expect, it } from 'vitest';
import { submergedFade, submergedPathM } from './submergedFade';

describe('submergedFade', () => {
  it('is fully visible at the surface', () => {
    expect(submergedFade(0)).toBe(1);
  });

  it('fades with the path under water', () => {
    expect(submergedFade(2)).toBeGreaterThan(0.2);
    expect(submergedFade(2)).toBeLessThan(0.3);
    expect(submergedFade(5)).toBeLessThan(0.04);
  });

  it('lengthens the path for a slanted view and caps grazing rays', () => {
    expect(submergedPathM(1, 0.5)).toBe(2);
    expect(submergedPathM(1, 0.001)).toBeCloseTo(1 / 0.12);
  });
});
