import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { SIDE_IDS } from '../../ids';
import type { Point, RootTransform } from '../../ids';
import { forwardKinematics, restPose } from '../skeleton';
import { legJoints } from './legs';

const MICRON = 1e-6;
const MAX_TOE_TURN_RAD = toRadians(1);
const CASES: readonly { root: RootTransform; ankles: Record<'right' | 'left', Point> }[] = [
  {
    root: { position: [0, 0.86, 0], yaw: 0, pitch: 0, roll: 0 },
    ankles: { right: [-0.12, 0.125, 0.15], left: [0.12, 0.125, -0.2] },
  },
  {
    root: { position: [0.02, 0.84, -0.04], yaw: 0, pitch: toRadians(12), roll: 0 },
    ankles: { right: [-0.12, 0.125, 0], left: [0.12, 0.175, 0.05] },
  },
];

describe('leg solver', () => {
  it('puts each ankle on its target with the sole flat', () => {
    CASES.forEach(({ root, ankles }) => {
      const joints = SIDE_IDS.reduce(
        (all, side) => ({ ...all, ...legJoints(side, root, ankles[side]) }),
        restPose().joints,
      );
      const skeleton = forwardKinematics({ root, joints });
      SIDE_IDS.forEach((side) => {
        const foot = skeleton[`${side}Foot`];
        foot.position.forEach((value, i) =>
          expect(Math.abs(value - ankles[side][i])).toBeLessThan(MICRON),
        );
        const turn = new Quaternion(...foot.quaternion);
        const up = new Vector3(0, 1, 0).applyQuaternion(turn);
        expect(up.angleTo(new Vector3(0, 1, 0))).toBeLessThan(MICRON);
        expect(turn.angleTo(new Quaternion())).toBeLessThan(MAX_TOE_TURN_RAD);
        expect(joints[`${side}KneePitch`]).toBeGreaterThan(0);
      });
    });
  });
});
