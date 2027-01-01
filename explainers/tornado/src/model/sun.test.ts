import { describe, expect, it } from 'vitest';
import { toDegrees, toRadians } from '@core/math';
import { LAST_MINUTE, MOMENTS } from './clock';
import { PLACE } from './scale';
import { sunAt } from './sun';

const DECLINATION = toRadians(22.64);
const START_UTC_MINUTES = 1290;

function calculated(minutes: number): number {
  const hourAngle = (START_UTC_MINUTES + minutes + 1.41 + 4 * PLACE.longitude) / 4 - 180;
  const latitude = toRadians(PLACE.latitude);
  const height =
    Math.sin(latitude) * Math.sin(DECLINATION) +
    Math.cos(latitude) * Math.cos(DECLINATION) * Math.cos(toRadians(hourAngle));
  return toDegrees(Math.asin(height));
}

describe('sun', () => {
  it('stands where the solar formula puts it, all afternoon', () => {
    for (let minutes = 0; minutes <= LAST_MINUTE; minutes += 3)
      expect(Math.abs(sunAt(minutes).elevationDeg - calculated(minutes))).toBeLessThan(0.3);
  });

  it('shines from the west-south-west, high up', () => {
    const { direction, azimuthDeg } = sunAt(MOMENTS.birth);
    expect(Math.hypot(...direction)).toBeCloseTo(1, 9);
    expect(direction[0]).toBeLessThan(0);
    expect(direction[2]).toBeGreaterThan(0);
    expect(azimuthDeg).toBeCloseTo(256.6, 6);
  });
});
