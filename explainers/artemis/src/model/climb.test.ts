import { describe, expect, it } from 'vitest';
import { CLIMB, FALLBACK, NEEDED_KMH, climbAt, leanAt } from './climb';
import { MOMENTS } from './moments';

describe('climb', () => {
  it('passes through the known points of both climbs', () => {
    CLIMB.forEach(([seconds, heightKm, speedKmh, downrangeKm]) => {
      const reading = climbAt(seconds);
      expect(reading.heightKm).toBeCloseTo(heightKm, 6);
      expect(reading.speedKmh).toBeCloseTo(speedKmh, 6);
      expect(reading.downrangeKm).toBeCloseTo(downrangeKm, 6);
    });
    FALLBACK.forEach(([seconds, heightKm, speedKmh]) => {
      expect(climbAt(seconds, true).heightKm).toBeCloseTo(heightKm, 6);
      expect(climbAt(seconds, true).speedKmh).toBeCloseTo(speedKmh, 6);
    });
  });

  it('is the same climb until the boosters would leave', () => {
    [0, 40, 90, 129].forEach((seconds) =>
      expect(climbAt(seconds, true)).toEqual(climbAt(seconds, false)),
    );
  });

  it('reaches orbit speed only when it drops what is empty', () => {
    expect(climbAt(MOMENTS.cutoff).speedKmh).toBeGreaterThan(NEEDED_KMH);
    const heavy = Array.from({ length: 615 }, (_, seconds) => climbAt(seconds, true).speedKmh);
    expect(Math.max(...heavy)).toBeLessThan(NEEDED_KMH - 6000);
  });

  it('leans over more and more', () => {
    [false, true].forEach((kept) => {
      const leans = Array.from({ length: 495 }, (_, seconds) => leanAt(seconds, kept));
      expect(leans[0]).toBe(0);
      leans.slice(1).forEach((lean, index) => expect(lean).toBeGreaterThanOrEqual(leans[index]));
    });
    expect(leanAt(MOMENTS.core)).toBeCloseTo(88, 6);
  });
});
