import { describe, expect, it } from 'vitest';
import { packHits } from './clearance.testkit';
import { BIG_RADIATOR, MODULES, horizonDip } from './layout';
import {
  DAY_HALF,
  ORBIT_MINUTES,
  ORBIT_UNITS,
  isDaylight,
  orbitAngle,
  orbitAt,
  sunDirection,
  trackAngle,
} from './orbit';
import { PHASES } from './phases';

const DEGREES = 180 / Math.PI;
const FINE = Array.from({ length: 400 }, (_, i) => i / 20);
const LOOK_TEST_SUN = [0.29, 0.75, -0.59];

describe('orbit', () => {
  it('opens on the light chosen in the look test', () => {
    orbitAt(0).sun.forEach((value, i) =>
      expect(Math.abs(value - LOOK_TEST_SUN[i])).toBeLessThan(0.07),
    );
  });

  it('lets the Sun rise at the start of every phase after the pump stops', () => {
    PHASES.slice(2).forEach(({ start }) => {
      expect(orbitAt(start - 0.05).isDay).toBe(false);
      expect(orbitAt(start + 0.05).isDay).toBe(true);
    });
  });

  it('puts the Sun on the horizon at the edge of day', () => {
    const [, up] = sunDirection(DAY_HALF);
    expect(Math.asin(up)).toBeCloseTo(-horizonDip());
  });

  it('spends 30 to 36 of 90 minutes in the dark', () => {
    const dark = FINE.filter((unit) => !isDaylight(orbitAngle(unit))).length / FINE.length;
    const minutes = dark * ORBIT_MINUTES;
    expect(minutes).toBeGreaterThan(30);
    expect(minutes).toBeLessThan(36);
  });

  it('counts down to the next change of light', () => {
    FINE.forEach((unit) => {
      const { minutesToChange } = orbitAt(unit);
      expect(minutesToChange).toBeGreaterThanOrEqual(0);
      expect(minutesToChange).toBeLessThan(ORBIT_MINUTES);
    });
    expect(orbitAt(14.9).minutesToChange).toBeCloseTo(0.45, 1);
  });
});

describe('tracking joint', () => {
  it('stays inside its limits and never jumps', () => {
    const limit = BIG_RADIATOR.limit * DEGREES;
    FINE.forEach((unit) => {
      const angle = trackAngle(unit);
      expect(Math.abs(angle)).toBeLessThanOrEqual(limit + 1e-6);
      expect(Math.abs(trackAngle(unit + 0.05) - angle)).toBeLessThan(12);
    });
    expect(trackAngle(ORBIT_UNITS)).toBeCloseTo(trackAngle(0));
  });

  it('turns the thin edge to the Sun after the swing and the face to the Earth by night', () => {
    [1, 3, 5, 7].forEach((unit) => {
      const [x, y] = orbitAt(unit).sun;
      const joint = trackAngle(unit) / DEGREES;
      const normal = [Math.sin(joint), Math.cos(joint)];
      expect(x * normal[0] + y * normal[1]).toBeCloseTo(0, 1);
    });
    [9, 11, 13].forEach((unit) => expect(trackAngle(unit)).toBeCloseTo(0));
  });

  it('keeps the port radiators clear of the Bishop airlock', () => {
    const { from, to, diameter } = MODULES.bishop;
    const half = diameter / 2;
    const block = {
      low: [from[0] - half, to[1], from[2] - half],
      high: [from[0] + half, from[1], from[2] + half],
    } as const;
    FINE.forEach((unit) => expect(packHits(trackAngle(unit) / DEGREES, -1, block)).toBe(false));
  });
});
