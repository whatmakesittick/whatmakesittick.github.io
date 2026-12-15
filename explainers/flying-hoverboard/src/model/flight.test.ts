import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import { MOTORS_CHOICES, PHASE_IDS, RIDER_KGS } from '../ids';
import type { FlightReading } from '../ids';
import { G, MOTOR_MAX_KGF, MOTOR_STOP_S, STOPPED_MOTOR } from './constants';
import { batteryAt } from './battery';
import {
  CYCLE_SECONDS,
  LANDING_X,
  MOMENTS,
  PHASE_RANGES,
  TOUCHDOWN_S,
  distanceAt,
  flightAt,
  heightAt,
  phaseAt,
  riderShiftAt,
  speedAt,
} from './flight';
import { MOTORS, SPIN_SIGNS } from './layout';
import { toKgf, toKmh } from './scale';

const STEP_S = 0.1;
const EPSILON_S = 1e-6;
const BALANCE_N = 1e-6;
const TIMES = Array.from(
  { length: Math.round(CYCLE_SECONDS / STEP_S) + 1 },
  (_, index) => index * STEP_S,
);
const BOUNDARIES = [
  ...PHASE_IDS.map((id) => PHASE_RANGES[id].start).slice(1),
  TOUCHDOWN_S,
  58,
  6,
  62,
];

function shareOfRider(flight: FlightReading, riderKg: number): [number, number] {
  const share = riderKg / (riderKg + 55);
  return [flight.riderShift[0] * share, flight.riderShift[1] * share];
}

function expectBalanced(flight: FlightReading, riderKg: number): void {
  const com = shareOfRider(flight, riderKg);
  const sum = (weight: (index: number) => number): number =>
    flight.motorThrustsN.reduce((acc, thrust, index) => acc + thrust * weight(index), 0);
  expect(Math.abs(sum(() => 1) - flight.thrustN)).toBeLessThan(BALANCE_N);
  expect(Math.abs(sum((index) => MOTORS[index].x - com[0]))).toBeLessThan(BALANCE_N);
  expect(Math.abs(sum((index) => MOTORS[index].z - com[1]))).toBeLessThan(BALANCE_N);
  expect(Math.abs(sum((index) => SPIN_SIGNS[index]))).toBeLessThan(BALANCE_N);
}

describe('flight timeline', () => {
  it('runs seven phases over 68 s with the moments inside them', () => {
    expect(PHASE_RANGES.spinUp.start).toBe(0);
    expect(PHASE_RANGES.landing.end).toBe(CYCLE_SECONDS);
    PHASE_IDS.slice(1).forEach((id, index) =>
      expect(PHASE_RANGES[id].start).toBe(PHASE_RANGES[PHASE_IDS[index]].end),
    );
    expect(phaseAt(MOMENTS.motorStops)).toBe('hover');
    expect(phaseAt(MOMENTS.touchdown)).toBe('landing');
    expect(phaseAt(CYCLE_SECONDS)).toBe('landing');
  });

  it('covers 28 m leaning, 224 m cruising and 20 m braking', () => {
    expect(distanceAt(PHASE_RANGES.lean.end)).toBeCloseTo(28, 9);
    expect(distanceAt(PHASE_RANGES.cruise.end)).toBeCloseTo(252, 9);
    expect(LANDING_X).toBeCloseTo(272, 9);
  });

  it('matches the check table in section 2', () => {
    const table = [
      [0, 0, 0, 0, 0, 0, 0, 100, 9.3],
      [4, 0, 0, 0, 0, 130, 23.4, 99.8, 9.3],
      [6.5, 0, 1.5, 0, 0, 130, 28.3, 99.3, 9.3],
      [13, 0, 3, 0, 0, 130, 28.4, 98.2, 9.2],
      [19.5, 5.3, 2.5, 14.4, 10.3, 132.1, 29.1, 97.0, 9.1],
      [37, 140, 2, 28.8, 1.8, 130.1, 28.4, 93.9, 8.8],
      [53.5, 268.3, 2, 14.4, -13.3, 133.6, 29.5, 90.9, 8.5],
      [61, 272, 1, 0, 0, 130, 28.2, 89.6, 8.4],
      [68, 272, 0, 0, 0, 0, 0, 88.8, 8.3],
    ] as const;
    table.forEach(([s, x, height, kmh, tilt, kgf, kw, battery, minutes]) => {
      const flight = flightAt(s, 75, 'all');
      const reading = batteryAt(s, 75, 'all');
      expect(flight.distance).toBeCloseTo(x, 0);
      expect(flight.height).toBeCloseTo(height, 2);
      expect(Math.abs(toKmh(flight.speed) - kmh)).toBeLessThan(0.1);
      expect(Math.abs(toDegrees(flight.tilt) - tilt)).toBeLessThan(0.06);
      expect(Math.abs(toKgf(flight.thrustN) - kgf)).toBeLessThan(0.1);
      expect(Math.abs(flight.powerW / 1000 - kw)).toBeLessThan(0.1);
      expect(Math.abs(reading.share * 100 - battery)).toBeLessThan(0.1);
      expect(Math.abs(reading.hoverMinutesLeft - minutes)).toBeLessThan(0.06);
    });
  });

  it('keeps position, speed, tilt and the rider shift continuous at every boundary', () => {
    BOUNDARIES.forEach((boundary) =>
      RIDER_KGS.forEach((rider) => {
        const before = flightAt(boundary - EPSILON_S, rider, 'all');
        const after = flightAt(boundary + EPSILON_S, rider, 'all');
        before.position.forEach((value, index) =>
          expect(after.position[index]).toBeCloseTo(value, 4),
        );
        expect(after.speed).toBeCloseTo(before.speed, 4);
        expect(after.tilt).toBeCloseTo(before.tilt, 4);
        expect(after.thrustN / G).toBeCloseTo(before.thrustN / G, 2);
        before.riderShift.forEach((value, index) =>
          expect(after.riderShift[index]).toBeCloseTo(value, 5),
        );
        const rate = (time: number, index: number): number =>
          (riderShiftAt(time + EPSILON_S)[index] - riderShiftAt(time - EPSILON_S)[index]) /
          (2 * EPSILON_S);
        [0, 1].forEach((index) =>
          expect(rate(boundary + 1e-3, index)).toBeCloseTo(rate(boundary - 1e-3, index), 2),
        );
      }),
    );
  });

  it('keeps the rider still on the ground and shifting at most 4 cm in the air', () => {
    [0, 2, 3.99, 64, 66, 68].forEach((time) =>
      riderShiftAt(time).forEach((value) => expect(Math.abs(value)).toBe(0)),
    );
    TIMES.forEach((time) => {
      const [x, z] = riderShiftAt(time);
      expect(Math.abs(x)).toBeLessThanOrEqual(0.02 + 1e-9);
      expect(Math.abs(z)).toBeLessThanOrEqual(0.04 + 1e-9);
    });
  });

  it('tips nose down to speed up and nose up to brake', () => {
    expect(flightAt(19.5, 75, 'all').tilt).toBeGreaterThan(0);
    expect(flightAt(37, 75, 'all').tilt).toBeGreaterThan(0);
    expect(flightAt(53.5, 75, 'all').tilt).toBeLessThan(0);
    expect(speedAt(19.5)).toBeGreaterThan(0);
    expect(heightAt(30)).toBe(2);
  });
});

describe('flight for every rider and motor choice', () => {
  it('stays balanced and within each motor range at every tenth of a second', () => {
    RIDER_KGS.forEach((rider) =>
      MOTORS_CHOICES.forEach((motors) =>
        TIMES.forEach((time) => {
          const flight = flightAt(time, rider, motors);
          expectBalanced(flight, rider);
          flight.motorThrustsN.forEach((thrust) => {
            expect(thrust).toBeGreaterThanOrEqual(-BALANCE_N);
            expect(toKgf(thrust)).toBeLessThan(MOTOR_MAX_KGF);
          });
        }),
      ),
    );
  });

  it('matches the rider table in section 4', () => {
    const table = [
      { rider: 60, cruise: 2.0, down: 10.4, up: -13.3, busiest: 56, peak: 58, power: 25.5 },
      { rider: 75, cruise: 1.8, down: 10.4, up: -13.4, busiest: 63, peak: 66, power: 30.6 },
      { rider: 100, cruise: 1.5, down: 10.3, up: -13.4, busiest: 76, peak: 78, power: 39.9 },
    ] as const;
    table.forEach(({ rider, cruise, down, up, busiest, peak, power }) => {
      const tilts = TIMES.map((time) => toDegrees(flightAt(time, rider, 'all').tilt));
      expect(toDegrees(flightAt(37, rider, 'all').tilt)).toBeCloseTo(cruise, 1);
      expect(Math.max(...tilts)).toBeCloseTo(down, 0);
      expect(Math.min(...tilts)).toBeCloseTo(up, 0);
      const level = flightAt(37, rider, 'oneOut');
      expect(Math.abs(Math.max(...level.motorShares) * 100 - busiest)).toBeLessThan(1.5);
      const shares = TIMES.map((time) => Math.max(...flightAt(time, rider, 'oneOut').motorShares));
      expect(Math.abs(Math.max(...shares) * 100 - peak)).toBeLessThan(1);
      expect(flightAt(13, rider, 'oneOut').powerW / 1000).toBeCloseTo(power, 0);
    });
  });

  it('stops motor 0 at 11 s, wobbles about 1.5 degrees and settles', () => {
    const before = flightAt(MOTOR_STOP_S - 0.05, 75, 'oneOut');
    expect(before.stopped).toBeNull();
    expect(before.motorThrustsN).toEqual(flightAt(MOTOR_STOP_S - 0.05, 75, 'all').motorThrustsN);
    const after = flightAt(MOTOR_STOP_S + 0.5, 75, 'oneOut');
    expect(after.stopped).toBe(STOPPED_MOTOR);
    expect(after.motorThrustsN[STOPPED_MOTOR]).toBe(0);
    expect(toKgf(after.maxThrustN)).toBeCloseTo(270, 6);
    const peak = Math.max(...TIMES.map((time) => Math.hypot(flightAt(time, 75, 'oneOut').roll, 0)));
    expect(toDegrees(peak) / Math.sin(Math.atan2(0.46, 1.1))).toBeCloseTo(1.5, 1);
    const wobbleTilt = flightAt(MOTOR_STOP_S + 0.2, 75, 'oneOut').tilt;
    expect(wobbleTilt).toBeGreaterThan(0);
    expect(flightAt(MOTOR_STOP_S + 0.2, 75, 'oneOut').roll).toBeGreaterThan(0);
    expect(Math.abs(toDegrees(flightAt(MOTOR_STOP_S + 2, 75, 'oneOut').roll))).toBeLessThan(0.01);
    expect(flightAt(MOTOR_STOP_S + 3, 75, 'oneOut').propRevPerSecond[STOPPED_MOTOR]).toBe(0);
  });

  it('reads the surface and the wake under the board', () => {
    expect(flightAt(2, 75, 'all').surface).toBe('pad');
    expect(flightAt(37, 75, 'all').surface).toBe('water');
    expect(flightAt(37, 75, 'all').surfaceGap).toBeCloseTo(2.82, 6);
    expect(flightAt(60, 75, 'all').surface).toBe('platform');
    expect(flightAt(0, 75, 'all').wakeOnSurface).toBe(0);
    expect(flightAt(5, 75, 'all').wakeOnSurface).toBeGreaterThan(
      flightAt(37, 75, 'all').wakeOnSurface,
    );
    expect(flightAt(2, 75, 'all').groundEffect).toBeCloseTo(1.136, 3);
  });
});
