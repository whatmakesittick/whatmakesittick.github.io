import { describe, expect, it } from 'vitest';
import { EARTH_KM, MOON_DISTANCE_SHRINK, MOON_KM, MOON_RADIUS, drawnDistance } from './scale';

describe('scale', () => {
  it('counts the Moon in radii of the Earth', () => {
    expect(MOON_RADIUS * EARTH_KM).toBeCloseTo(MOON_KM, 0);
  });

  it('eases the Moon from ten times nearer to its true place', () => {
    expect(drawnDistance(56, 0)).toBeCloseTo(56 / MOON_DISTANCE_SHRINK, 9);
    expect(drawnDistance(56, 1)).toBeCloseTo(56, 9);
    expect(drawnDistance(56, 0.5)).toBeCloseTo(56 / Math.sqrt(MOON_DISTANCE_SHRINK), 9);
    expect(drawnDistance(56, 3)).toBeCloseTo(56, 9);
  });
});
