import { describe, expect, it } from 'vitest';
import { DESCENT_SECONDS, ENTRY, brakeAt, entryAt } from './entry';

describe('entry', () => {
  it('passes through the known points', () => {
    ENTRY.forEach(([since, heightKm, speedKmh]) => {
      expect(entryAt(since).heightKm).toBeCloseTo(heightKm, 6);
      expect(entryAt(since).speedKmh).toBeCloseTo(speedKmh, 6);
    });
    expect(ENTRY.at(-1)?.[0]).toBe(DESCENT_SECONDS);
  });

  it('only comes down and only slows', () => {
    const readings = Array.from({ length: DESCENT_SECONDS + 1 }, (_, since) => entryAt(since));
    readings.slice(1).forEach(({ heightKm, speedKmh, distanceKm }, index) => {
      expect(heightKm).toBeLessThanOrEqual(readings[index].heightKm);
      expect(speedKmh).toBeLessThanOrEqual(readings[index].speedKmh);
      expect(distanceKm).toBeGreaterThanOrEqual(readings[index].distanceKm);
    });
  });

  it('never brakes harder than planned', () => {
    const [step, kmhPerG] = [5, 9.81 * 3.6];
    const loads = Array.from({ length: 125 }, (_, index) => {
      const since = index * step;
      return (entryAt(since).speedKmh - entryAt(since + step).speedKmh) / step / kmhPerG;
    });
    expect(Math.max(...loads)).toBeLessThan(3.9);
    expect(Math.max(...loads)).toBeGreaterThan(3);
  });

  it('names what does the braking', () => {
    expect([0, 100, 640, 700, DESCENT_SECONDS].map(brakeAt)).toEqual([
      'none',
      'air',
      'drogues',
      'mains',
      'water',
    ]);
  });
});
