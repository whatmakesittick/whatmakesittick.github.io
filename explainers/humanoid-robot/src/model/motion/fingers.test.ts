import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import type { JointId } from '../../ids';
import { FIT_KEYS } from '../phases';
import { JOINT_SPECS } from '../skeleton';
import { fingerJoints, gripShare } from './fingers';

const DIGIT_JOINTS = 16;

describe('fingers', () => {
  it('grips the part until the press and opens by the time the fingers let go', () => {
    expect(gripShare(0)).toBe(1);
    expect(gripShare(FIT_KEYS.pressed)).toBe(1);
    expect(gripShare(FIT_KEYS.fingersOpen)).toBe(0);
  });

  it('curls the right fingers round the part and leaves the left hand relaxed', () => {
    const held = fingerJoints(FIT_KEYS.reachStart);
    const open = fingerJoints(FIT_KEYS.stood);
    expect(Object.keys(held)).toHaveLength(2 * DIGIT_JOINTS);
    expect(held.rightIndexBase).toBeGreaterThan(open.rightIndexBase ?? 0);
    expect(held.leftIndexBase).toBe(open.leftIndexBase);
    expect(held.leftThumbBase).toBeCloseTo(toRadians(45), 9);
    Object.entries(held).forEach(([id, angle]) => {
      expect(angle).toBeGreaterThanOrEqual(JOINT_SPECS[id as JointId].min);
      expect(angle).toBeLessThanOrEqual(JOINT_SPECS[id as JointId].max);
    });
  });
});
