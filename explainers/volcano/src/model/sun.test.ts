import { describe, expect, it } from 'vitest';
import { MOMENTS, lightMinutesAt } from './clock';
import { sunAt } from './sun';

describe('sun', () => {
  it('sets at 18:20 in the west-south-west', () => {
    const { elevationDeg, azimuthDeg, direction } = sunAt(MOMENTS.sunset);
    expect(elevationDeg).toBeCloseTo(-0.6, 0);
    expect(azimuthDeg).toBeCloseTo(257, 0);
    expect(direction[0]).toBeLessThan(-0.9);
    expect(direction[2]).toBeGreaterThan(0);
  });

  it.each([
    ['start', 53, 212],
    ['southTop', 32, 241],
  ] as const)('stands where the almanac puts it at %s', (moment, elevation, azimuth) => {
    const reading = sunAt(MOMENTS[moment]);
    expect(Math.abs(reading.elevationDeg - elevation)).toBeLessThan(1);
    expect(Math.abs(reading.azimuthDeg - azimuth)).toBeLessThan(1);
    expect(Math.hypot(...reading.direction)).toBeCloseTo(1, 9);
  });

  it('is deep below the horizon at both ends of the loop and high in the quiet days', () => {
    [0, 100].forEach((unit) => expect(sunAt(lightMinutesAt(unit)).elevationDeg).toBeLessThan(-18));
    expect(sunAt(lightMinutesAt(20)).elevationDeg).toBeGreaterThan(50);
  });
});
