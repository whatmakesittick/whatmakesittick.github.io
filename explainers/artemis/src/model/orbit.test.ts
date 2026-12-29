import { describe, expect, it } from 'vitest';
import { HOUR, MOMENTS, PUSH_MIDDLE } from './moments';
import {
  FIRST_ORBIT,
  FIRST_TOP_SECONDS,
  HIGH_ORBIT,
  PUSH,
  RAISED_ORBIT,
  climbAngle,
  firstDayAt,
  lapSeconds,
  orbitAt,
  pushMissingKmh,
  pushedShare,
} from './orbit';
import { EARTH_RADIUS_KM } from './scale';

describe('orbits of the first day', () => {
  it('swing between their low and their high point', () => {
    [FIRST_ORBIT, RAISED_ORBIT, HIGH_ORBIT].forEach((orbit) => {
      const lap = lapSeconds(orbit);
      expect(orbitAt(orbit, orbit.lowSeconds).radius).toBeCloseTo(orbit.low, 6);
      expect(orbitAt(orbit, orbit.lowSeconds + lap / 2).radius).toBeCloseTo(orbit.high, 4);
      const [first, second] = [100, 100 + lap].map((time) => orbitAt(orbit, time));
      expect(second.radius).toBeCloseTo(first.radius, 4);
      expect(second.angle - first.angle).toBeCloseTo(2 * Math.PI, 6);
    });
  });

  it('take the known times', () => {
    expect(FIRST_TOP_SECONDS / 60).toBeCloseTo(54.7, 1);
    expect(lapSeconds(HIGH_ORBIT) / HOUR).toBeCloseTo(23.41, 2);
    expect(orbitAt(HIGH_ORBIT, PUSH_MIDDLE).radius).toBeCloseTo(PUSH.radius, 6);
  });

  it('have the speed that their two parts give', () => {
    [0, 9000, 40_000].forEach((seconds) => {
      const { speed, outward, across } = orbitAt(HIGH_ORBIT, seconds);
      expect(Math.hypot(outward, across)).toBeCloseTo(speed, 9);
    });
  });

  it('start where the climb ends', () => {
    const { radius, angle } = orbitAt(FIRST_ORBIT, MOMENTS.core);
    expect(radius - EARTH_RADIUS_KM).toBeCloseTo(162.5, 4);
    expect(angle).toBeCloseTo(climbAngle(1481, MOMENTS.core), 9);
    expect(firstDayAt(MOMENTS.core).speedKmh).toBeCloseTo(28_502, 3);
  });

  it('reach the push with the right speed', () => {
    expect(pushedShare(MOMENTS.push)).toBe(0);
    expect(pushedShare(MOMENTS.pushEnd)).toBe(1);
    expect(pushMissingKmh(MOMENTS.pushEnd)).toBe(0);
    expect(pushMissingKmh(MOMENTS.push)).toBeCloseTo(1314.8, 1);
  });
});
