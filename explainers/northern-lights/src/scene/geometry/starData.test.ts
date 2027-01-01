import { describe, expect, it } from 'vitest';
import { readStars } from './starData';
import { packStars } from './starData.testkit';
import type { StarRow } from './starData.testkit';

const ROWS: readonly StarRow[] = [
  [279.23, 38.784, 0.03, 0],
  [37.95, 89.264, 1.98, 0.6],
  [101.29, -16.716, -1.46, 0],
  [359.99, -89.9, 6.5, 1.8],
];

describe('the bright stars', () => {
  it('come back with their place, brightness and colour', () => {
    const { count, rightAscensionDeg, declinationDeg, magnitude, colour } = readStars(
      packStars(ROWS),
    );
    expect(count).toBe(ROWS.length);
    ROWS.forEach(([rightAscension, declination, brightness, tint], index) => {
      expect(rightAscensionDeg[index]).toBeCloseTo(rightAscension, 1);
      expect(declinationDeg[index]).toBeCloseTo(declination, 1);
      expect(Math.abs(magnitude[index] - brightness)).toBeLessThan(0.02);
      expect(Math.abs(colour[index] - tint)).toBeLessThan(0.01);
    });
  });

  it('are refused when some are missing', () => {
    expect(() => readStars({ ...packStars(ROWS), count: 5 })).toThrow('Expected 5 stars, found 4');
  });
});
