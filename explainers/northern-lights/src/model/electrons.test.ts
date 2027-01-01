import { describe, expect, it } from 'vitest';
import { thinnerAt } from './air';
import { ENERGY_STEPS, NIGHT_ENERGY_STEP, speedKms, stopKm } from './electrons';

describe('the electrons', () => {
  it.each([
    [0.1, 5900],
    [0.3, 10_300],
    [1, 18_700],
    [3, 32_300],
    [10, 58_500],
    [30, 98_400],
  ])('with %s keV fly at %s km/s', (keV, kms) => {
    expect(Math.round(speedKms(keV) / 100) * 100).toBe(kms);
  });

  it.each([
    [0.3, 192],
    [1, 149],
    [3, 120],
    [5, 112],
    [10, 105],
    [30, 95],
  ])('with %s keV stop at about %s km', (keV, km) => {
    expect(Math.abs(stopKm(keV) - km)).toBeLessThanOrEqual(1);
  });

  it('get deeper with every step of the slider', () => {
    const heights = ENERGY_STEPS.map(stopKm);
    heights.slice(1).forEach((km, index) => expect(km).toBeLessThan(heights[index]));
    expect(ENERGY_STEPS[NIGHT_ENERGY_STEP]).toBe(5);
  });

  it('stop where the air is still millions of times thinner', () => {
    expect(thinnerAt(stopKm(1)) / 1e6).toBeGreaterThan(700);
    expect(thinnerAt(stopKm(10)) / 1e6).toBeCloseTo(5.2, 0);
    ENERGY_STEPS.forEach((keV) => expect(thinnerAt(stopKm(keV))).toBeGreaterThan(1e6));
  });
});
