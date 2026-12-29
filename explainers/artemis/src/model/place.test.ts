import { describe, expect, it } from 'vitest';
import type { Run } from '../ids';
import { CYCLE, FLIGHT, KEPT, aimedRun, secondsAt } from './clock';
import { DAY, HOUR, MOMENTS } from './moments';
import { CABIN_FOCUS, ORION_FOCUS, liftOffset, placeAt, poseAt } from './place';
import { MOON_RADIUS_KM, PAD_FOCUS } from './scale';

const RUNS: readonly Run[] = [FLIGHT, KEPT, aimedRun(1545), aimedRun(11_545)];

const TABLE = [
  [0, 0, 0],
  [12, 0, 0],
  [24, 14.3, 1895],
  [30, 47.5, 5113],
  [37, 82.4, 6680],
  [44, 156.8, 28_442],
  [45, 162.5, 28_502],
  [50, 1043.5, 25_687],
  [54.3, 2042, 33_206],
  [57, 23_489, 14_885],
  [58, 69_899, 3333],
  [59, 20_506, 16_123],
  [61, 307.6, 37_696],
  [62, 190, 38_719],
  [63, 326.3, 38_966],
  [67, 377_219, 2138],
  [72, 406_792, 1477],
  [82, 5067, 29_666],
  [86, 122, 38_405],
  [90, 50.3, 13_656],
  [95, 1.65, 219],
  [100, 0, 30],
] as const;

const FLOWN = [
  [1.5, 117_700, 7800],
  [2, 192_400, 5430],
  [2.5, 248_400, 4260],
  [3, 293_200, 3480],
  [3.5, 330_100, 2890],
  [4, 360_800, 2400],
  [4.5, 386_500, 1990],
  [5, 406_700, 1510],
  [5.5, 389_400, 1880],
  [6, 365_200, 2280],
  [6.5, 336_100, 2750],
  [7, 301_000, 3310],
  [7.5, 258_400, 4040],
  [8, 205_500, 5100],
  [8.5, 136_200, 7050],
] as const;

const FLOWN_FIRST_DAY = [
  [3.4, 22_500],
  [9.4, 63_600],
  [13.4, 70_100],
  [21.4, 44_500],
  [24, 18_500],
  [24.4, 12_400],
] as const;

const BORDERS = [
  129, 193, 494, 2990, 3284, 6477, 7500, 90_840, 91_015, 91_190, 433_548, 781_080, 782_268, 782_895,
];

describe('place', () => {
  it('matches the table of the spec', () => {
    TABLE.forEach(([unit, heightKm, speedKmh]) => {
      const reading = placeAt(secondsAt(unit, FLIGHT), FLIGHT);
      expect(Math.abs(reading.heightKm - heightKm)).toBeLessThan(0.06 + heightKm * 3e-4);
      expect(Math.abs(reading.speedKmh - speedKmh)).toBeLessThan(1);
    });
  });

  it('follows the flown path within one part in a hundred', () => {
    FLOWN.forEach(([days, heightKm, speedKmh]) => {
      const reading = placeAt(days * DAY, FLIGHT);
      expect(Math.abs(reading.heightKm / heightKm - 1)).toBeLessThan(0.012);
      expect(Math.abs(reading.speedKmh / speedKmh - 1)).toBeLessThan(0.035);
    });
  });

  it('follows the flown first day', () => {
    FLOWN_FIRST_DAY.forEach(([hours, heightKm]) =>
      expect(Math.abs(placeAt(hours * HOUR, FLIGHT).heightKm - heightKm)).toBeLessThan(900),
    );
  });

  it('passes the Moon 6,545 kilometres above its far side', () => {
    const { x, y, moonX, moonY, radiusKm } = placeAt(MOMENTS.closest, FLIGHT);
    expect(Math.hypot(moonX - x, moonY - y) - MOON_RADIUS_KM).toBeCloseTo(6545, -1);
    expect(radiusKm).toBeGreaterThan(Math.hypot(moonX, moonY));
  });

  it('never jumps where two parts of the flight meet', () => {
    RUNS.forEach((run) =>
      BORDERS.forEach((seconds) => {
        const [before, after] = [seconds - 0.01, seconds + 0.01].map((at) => placeAt(at, run));
        expect(Math.abs(after.heightKm - before.heightKm)).toBeLessThan(1);
        expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(2);
        expect(Math.abs(after.speedKmh - before.speedKmh)).toBeLessThan(10);
      }),
    );
  });

  it('falls back when nothing is dropped', () => {
    const { heightKm, speedKmh } = placeAt(secondsAt(CYCLE, KEPT), KEPT);
    expect(heightKm).toBeCloseTo(60.3, 6);
    expect(speedKmh).toBeCloseTo(19_810, 6);
  });
});

describe('pose', () => {
  it('stands upright on the pad and in the sea, and points along the push', () => {
    expect(poseAt(0, FLIGHT)).toEqual({ nose: [0, 1, 0], focus: PAD_FOCUS, lift: 0 });
    expect(poseAt(CYCLE, FLIGHT)).toEqual({ nose: [0, 1, 0], focus: CABIN_FOCUS, lift: 0 });
    expect(poseAt(62, FLIGHT)).toEqual({ nose: [1, 0, 0], focus: ORION_FOCUS, lift: 0 });
  });

  it('comes in with the heat shield first', () => {
    const { nose } = poseAt(88, FLIGHT);
    expect(nose[0]).toBeLessThan(-0.9);
  });

  it('turns smoothly in every run', () => {
    RUNS.forEach((run) => {
      let last = poseAt(0, run);
      for (let unit = 0.02; unit <= CYCLE; unit += 0.02) {
        const pose = poseAt(unit, run);
        const turn = Math.hypot(...pose.nose.map((value, axis) => value - last.nose[axis]));
        expect(Math.hypot(...pose.nose)).toBeCloseTo(1, 9);
        expect(turn).toBeLessThan(0.08);
        expect(Math.abs(pose.focus - last.focus)).toBeLessThan(0.5);
        last = pose;
      }
    });
  });

  it('lets the rocket rise in the picture right after liftoff only', () => {
    expect(liftOffset(12, FLIGHT)).toBe(0);
    expect(liftOffset(14.5, FLIGHT)).toBeGreaterThan(8);
    expect(liftOffset(17, FLIGHT)).toBe(0);
    const lifts = Array.from({ length: 501 }, (_, index) => liftOffset(12 + index / 100, FLIGHT));
    expect(Math.max(...lifts)).toBeLessThanOrEqual(16);
  });
});
