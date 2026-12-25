import { describe, expect, it } from 'vitest';
import { BOUNDARY_C, DEEP_C, rainAt, surfaceAcross, waterTemperature } from './water';

const LAYER_M = 120;
const SURFACE_C = 28;

describe('water', () => {
  it('runs from the surface through 20 degrees at the boundary to the cold deep', () => {
    expect(waterTemperature(0, LAYER_M, SURFACE_C)).toBeCloseTo(SURFACE_C);
    expect(waterTemperature(LAYER_M, LAYER_M, SURFACE_C)).toBeCloseTo(BOUNDARY_C);
    expect(waterTemperature(4000, LAYER_M, SURFACE_C)).toBeCloseTo(DEEP_C);
  });

  it('gets colder with every metre', () => {
    const depths = Array.from({ length: 60 }, (_, index) => index * 5);
    const degrees = depths.map((depth) => waterTemperature(depth, LAYER_M, SURFACE_C));
    degrees.slice(1).forEach((degree, index) => expect(degree).toBeLessThan(degrees[index]));
  });

  it('keeps a cold tongue on the equator between warmer water', () => {
    expect(surfaceAcross(22, 0)).toBe(22);
    expect(surfaceAcross(22, 13)).toBe(28);
    expect(surfaceAcross(29, 13)).toBe(29);
  });

  it('rains under the storms only', () => {
    expect(rainAt(132, 132, 30)).toBe(1);
    expect(rainAt(170, 132, 30)).toBe(0);
  });
});
