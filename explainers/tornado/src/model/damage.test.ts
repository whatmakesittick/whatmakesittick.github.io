import { describe, expect, it } from 'vitest';
import {
  DEGREES,
  GUST_RANGE,
  QUIET_GUST_KMH,
  degreeOf,
  efStepOf,
  pushKgPerM2,
  pushPa,
} from './damage';

describe('the official table', () => {
  it('reads the step of the scale from the wind', () => {
    expect([100, 105, 135, 140, 180, 220, 270, 320, 325].map(efStepOf)).toEqual([
      null,
      0,
      0,
      1,
      2,
      3,
      4,
      4,
      5,
    ]);
  });

  it('counts the degrees of damage from nothing to an empty slab', () => {
    expect(degreeOf(QUIET_GUST_KMH)).toBe(0);
    expect(degreeOf(GUST_RANGE.max)).toBe(10);
    DEGREES.forEach(({ degree, kmh, weakestKmh, strongestKmh }) => {
      expect(degreeOf(kmh)).toBe(degree);
      expect(weakestKmh).toBeLessThan(kmh);
      expect(strongestKmh).toBeGreaterThan(kmh);
    });
  });

  it('pushes four times as hard at twice the wind', () => {
    expect(Math.round(pushPa(179))).toBe(1514);
    expect(Math.round(pushKgPerM2(179))).toBe(154);
    expect(pushPa(300) / pushPa(150)).toBeCloseTo(4, 9);
  });
});
