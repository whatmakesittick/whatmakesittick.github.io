import { describe, expect, it } from 'vitest';
import { coveredShare, daylight, lightLeft } from './cover';
import { TWILIGHT } from './scale';

const LIGHT_BY_COVER = [
  [0.5, 48],
  [0.75, 22],
  [0.83, 14],
  [0.9, 7],
  [0.975, 1.5],
  [0.99, 0.5],
] as const;

describe('coveredShare', () => {
  it('is nothing apart, everything behind a wider Moon and the ring behind a narrower one', () => {
    expect(coveredShare(1.05, 2.05)).toBe(0);
    expect(coveredShare(1.05, 0.05)).toBe(1);
    expect(coveredShare(0.9281, 0)).toBeCloseTo(0.8614, 4);
  });

  it('covers 39 % when two equal discs stand one radius apart', () => {
    expect(coveredShare(1, 1)).toBeCloseTo(0.391, 3);
  });

  it('runs into its limits without a jump', () => {
    expect(coveredShare(1.05, 0.0501)).toBeCloseTo(1, 4);
    expect(coveredShare(0.95, 0.0501)).toBeCloseTo(0.9025, 4);
    expect(coveredShare(0.95, 1.9499)).toBeCloseTo(0, 4);
  });
});

describe('lightLeft', () => {
  it('follows the countdown of the facts sheet', () => {
    LIGHT_BY_COVER.forEach(([covered, percent]) =>
      expect(Math.abs(lightLeft(covered) * 100 - percent)).toBeLessThan(percent * 0.06 + 0.15),
    );
  });

  it('never falls below the twilight of totality as daylight', () => {
    expect(daylight(1)).toBe(TWILIGHT);
    expect(daylight(0)).toBe(1);
  });
});
