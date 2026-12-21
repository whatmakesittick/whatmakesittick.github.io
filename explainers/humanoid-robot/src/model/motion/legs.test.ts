import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { SIDE_IDS } from '../../ids';
import type { Point, RootTransform } from '../../ids';
import { forwardKinematics, localToWorld, restPose } from '../skeleton';
import { legJoints } from './legs';

const MILLIMETRE = 1e-3;
const ROOT: RootTransform = {
  position: [0.02, 0.88, 0],
  yaw: toRadians(4),
  pitch: toRadians(3),
  roll: toRadians(-3),
};
const TARGETS: readonly [Point, number][] = [
  [[0.12, 0.14, 0.2], toRadians(10)],
  [[0.12, 0.17, -0.25], toRadians(-30)],
];

describe('leg solver', () => {
  it('puts each ankle on its target with the foot at the wanted pitch', () => {
    SIDE_IDS.forEach((side) =>
      TARGETS.forEach(([[x, y, z], pitch]) => {
        const ankle: Point = [side === 'right' ? -x : x, y, z];
        const joints = legJoints(side, ROOT, { ankle, pitch, toe: 0 });
        const skeleton = forwardKinematics({
          root: ROOT,
          joints: { ...restPose().joints, ...joints },
        });
        const foot = skeleton[`${side}Foot`];
        const placed = foot.position;
        expect(Math.hypot(...placed.map((v, i) => v - ankle[i]))).toBeLessThan(MILLIMETRE);
        const ahead = localToWorld(foot, [0, 0, 1]).map((v, i) => v - placed[i]);
        expect(Math.abs(ahead[0])).toBeLessThan(MILLIMETRE);
        expect(Math.atan2(ahead[1], ahead[2])).toBeCloseTo(pitch, 3);
      }),
    );
  });
});
