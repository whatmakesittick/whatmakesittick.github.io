import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import { CROUCH_KNEE_DEG, FIT_KEYS } from '../phases';
import { basePose } from './body';
import { LEAN_RAD, rootAt } from './root';

const BALANCE_DEG = 2;
const TENTH = 0.1;
const MAX_LEAN_DEG = 15;
const BACK_Z = -0.3;
const STAND_REACH_M = 0.04;

function crouchSeconds(): number[] {
  const count = Math.round((FIT_KEYS.withdrawn - FIT_KEYS.crouched) / TENTH);
  return Array.from({ length: count + 1 }, (_, i) => FIT_KEYS.crouched + i * TENTH);
}

describe('root', () => {
  it('crouches to 40 degree knees and holds them within the balance moves', () => {
    crouchSeconds().forEach((at) => {
      const { joints } = basePose(at, 'gen2', null);
      [joints.rightKneePitch, joints.leftKneePitch].forEach((knee) =>
        expect(Math.abs(toDegrees(knee) - CROUCH_KNEE_DEG)).toBeLessThan(BALANCE_DEG),
      );
    });
  });

  it('leans the trunk at most 15 degrees and stands upright again', () => {
    expect(toDegrees(LEAN_RAD)).toBeLessThanOrEqual(MAX_LEAN_DEG);
    expect(rootAt(FIT_KEYS.crouched, 'gen2').pitch).toBeCloseTo(LEAN_RAD, 6);
    expect(rootAt(FIT_KEYS.stood, 'gen2').pitch).toBeCloseTo(0, 6);
  });

  it('ends standing over the feet 0.3 m behind the station', () => {
    ['gen2', 'flat'].forEach((gait) => {
      const { position } = rootAt(FIT_KEYS.stood, gait as 'gen2');
      expect(Math.abs(position[0])).toBeLessThan(1e-6);
      expect(Math.abs(position[2] - BACK_Z)).toBeLessThan(STAND_REACH_M);
    });
  });
});
