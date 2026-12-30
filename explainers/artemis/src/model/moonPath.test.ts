import { describe, expect, it } from 'vitest';
import { HOUR, MOMENTS } from './moments';
import {
  MOON_ORBIT,
  PASS_RANGE,
  REAL_PASS,
  flownAt,
  moonAt,
  outcomeOf,
  passExtraKmh,
  trackOf,
} from './moonPath';
import { EARTH_RADIUS_KM } from './scale';

const PASSES = Array.from({ length: 21 }, (_, index) => PASS_RANGE.min + index * PASS_RANGE.step);

const MISSES = [
  [1545, 55_386, 205.5],
  [3545, 15_270, 206.9],
  [5545, 2873, 213.3],
  [6045, 1296, 215.2],
] as const;

const DIVES = [
  [7045, 24, 219.1],
  [7545, 32, 221.1],
  [8045, 38, 223.2],
  [8545, 43, 225.3],
  [9045, 47, 227.4],
  [11_545, 59, 238.1],
] as const;

describe('path round the Moon', () => {
  it('passes the Moon at the height that was asked for', () => {
    PASSES.forEach((pass) => expect(Math.abs(trackOf(pass).closestKm - pass)).toBeLessThan(3));
  });

  it('comes home only on the real path', () => {
    const { closestSeconds, endSeconds, outcome } = trackOf(REAL_PASS);
    expect(outcome).toEqual({ kind: 'home' });
    expect(closestSeconds / HOUR).toBeCloseTo(120.75, 1);
    expect(endSeconds / HOUR).toBeCloseTo(217.14, 1);
    expect(PASSES.filter((pass) => outcomeOf(pass).kind === 'home')).toEqual([REAL_PASS]);
  });

  it('misses the Earth when it passes too close to the Moon', () => {
    MISSES.forEach(([pass, wanted, hours]) => {
      const outcome = outcomeOf(pass);
      if (outcome.kind !== 'miss') throw new Error(`pass ${pass} does not miss`);
      expect(Math.abs(outcome.missKm / wanted - 1)).toBeLessThan(0.002);
      expect(trackOf(pass).endSeconds / HOUR).toBeCloseTo(hours, 1);
    });
  });

  it('dives in too steeply when it passes too far out', () => {
    DIVES.forEach(([pass, degrees, hours]) => {
      const outcome = outcomeOf(pass);
      if (outcome.kind !== 'steep') throw new Error(`pass ${pass} does not dive`);
      expect(Math.round(outcome.angleDeg)).toBe(degrees);
      expect(Math.abs(trackOf(pass).endSeconds / HOUR - hours)).toBeLessThan(0.06);
    });
  });

  it('needs only a small change of the push', () => {
    expect(passExtraKmh(REAL_PASS)).toBe(0);
    expect(passExtraKmh(PASS_RANGE.min)).toBeCloseTo(-9.5, 1);
    expect(passExtraKmh(PASS_RANGE.max)).toBeCloseTo(9.2, 1);
    expect(trackOf(6400)).toBe(trackOf(REAL_PASS));
  });

  it('meets the flown moments exactly', () => {
    const closest = flownAt(MOMENTS.closest, REAL_PASS);
    const gap = Math.hypot(closest.moon.x - closest.x, closest.moon.y - closest.y);
    expect(gap).toBeCloseTo(8282, -1);
    const { x, y } = flownAt(MOMENTS.air, REAL_PASS);
    expect(Math.hypot(x, y) - EARTH_RADIUS_KM).toBeCloseTo(122, 2);
  });

  it('keeps the simulated Moon on its own orbit', () => {
    const { x, y } = moonAt(MOMENTS.closest);
    const { moon } = flownAt(MOMENTS.closest, REAL_PASS);
    expect(Math.hypot(moon.x - x, moon.y - y)).toBeLessThan(1500);
    expect(MOON_ORBIT.low).toBeLessThan(MOON_ORBIT.high);
  });
});
