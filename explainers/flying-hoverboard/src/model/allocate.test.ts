import { describe, expect, it } from 'vitest';
import type { PlanOffset } from '../ids';
import { G, MOTOR_MAX_KGF, STOPPED_MOTOR } from './constants';
import { allocate } from './allocate';
import { MOTORS, SPIN_SIGNS } from './layout';

const TOLERANCE_N = 1e-6;

function expectBalanced(thrusts: readonly number[], total: number, com: PlanOffset): void {
  const sum = (weight: (index: number) => number): number =>
    thrusts.reduce((acc, thrust, index) => acc + thrust * weight(index), 0);
  expect(Math.abs(sum(() => 1) - total)).toBeLessThan(TOLERANCE_N);
  expect(Math.abs(sum((index) => MOTORS[index].x - com[0]))).toBeLessThan(TOLERANCE_N);
  expect(Math.abs(sum((index) => MOTORS[index].z - com[1]))).toBeLessThan(TOLERANCE_N);
  expect(Math.abs(sum((index) => SPIN_SIGNS[index]))).toBeLessThan(TOLERANCE_N);
}

const OFFSETS: readonly PlanOffset[] = [
  [0, 0],
  [0.03, 0],
  [0, 0.03],
  [-0.02, -0.03],
  [0.02, 0.03],
];

describe('allocate', () => {
  it('splits a level hover evenly with all ten', () => {
    allocate(130 * G, [0, 0], null).forEach((thrust) => expect(thrust / G).toBeCloseTo(13, 9));
  });

  it('balances force, pitch, roll and yaw for every mass, choice and shift', () => {
    [115, 130, 155].forEach((mass) =>
      [null, STOPPED_MOTOR].forEach((stopped) =>
        OFFSETS.forEach((com) => {
          const total = mass * G * 1.04;
          const thrusts = allocate(total, com, stopped);
          expectBalanced(thrusts, total, com);
          thrusts.forEach((thrust, index) => {
            expect(thrust).toBeGreaterThan(index === stopped ? -TOLERANCE_N : 0);
            expect(thrust / G).toBeLessThan(MOTOR_MAX_KGF);
          });
          if (stopped !== null) expect(thrusts[stopped]).toBe(0);
        }),
      ),
    );
  });

  it('shares 130 kg over nine motors as the spec table says', () => {
    const expected = [0, 16.6, 10.0, 11.1, 17.5, 16.4, 18.5, 9.1, 19.0, 11.7];
    allocate(130 * G, [0, 0], STOPPED_MOTOR).forEach((thrust, index) =>
      expect(thrust / G).toBeCloseTo(expected[index], 1),
    );
  });

  it('speeds up the toe side by about 0.9 kgf for a 5 cm rider shift', () => {
    const thrusts = allocate(130 * G, [0, (75 / 130) * 0.05], null).map((thrust) => thrust / G);
    const side = (sign: number): number =>
      thrusts.reduce(
        (sum, thrust, index) => sum + (Math.sign(MOTORS[index].z) === sign ? thrust : 0),
        0,
      );
    expect(thrusts[4]).toBeCloseTo(13.9, 1);
    expect(thrusts[5]).toBeCloseTo(12.1, 1);
    expect(side(1) - side(-1)).toBeCloseTo(5.7, 1);
  });
});
