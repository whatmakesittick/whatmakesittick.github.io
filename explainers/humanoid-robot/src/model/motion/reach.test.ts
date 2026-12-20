import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { FIT_IDS } from '../../ids';
import type { FitId, Point } from '../../ids';
import { SEAT_KEYS, partPathAt } from '../partPath';
import { FIT_KEYS } from '../phases';
import { forwardKinematics } from '../skeleton';
import { handOnPart } from './hand';
import { ARM_REACH_M } from './limbs';
import { poseAt } from '.';

const SPARE_M = 0.03;
const MAX_LEAN_RAD = toRadians(15);
const SWING_SAMPLES = 8;

function wristTarget(seconds: number, fit: FitId): Point {
  const part = partPathAt(seconds, fit);
  if (!part) throw new Error(`no path at ${seconds}`);
  return handOnPart(part).position;
}

function shoulderAt(seconds: number, fit: FitId): Point {
  const pose = poseAt(seconds, { fit, gait: 'gen2', kneeBend: null });
  expect(pose.root.pitch).toBeLessThanOrEqual(MAX_LEAN_RAD);
  return forwardKinematics(pose).rightUpperArm.position;
}

function checkpoints(fit: FitId): number[] {
  const { upper, rod } = SEAT_KEYS[fit];
  const swing = Array.from(
    { length: SWING_SAMPLES + 1 },
    (_, i) => upper + ((rod - upper) * i) / SWING_SAMPLES,
  );
  const miss = fit === 'miss' ? [FIT_KEYS.bump, FIT_KEYS.backedOut] : [];
  return [FIT_KEYS.prePin, ...miss, ...swing, FIT_KEYS.pressed];
}

function smallestSlack(): number {
  return Math.min(
    ...FIT_IDS.flatMap((fit) =>
      checkpoints(fit).map((seconds) => {
        const [sx, sy, sz] = shoulderAt(seconds, fit);
        const [wx, wy, wz] = wristTarget(seconds, fit);
        return ARM_REACH_M - Math.hypot(wx - sx, wy - sy, wz - sz);
      }),
    ),
  );
}

describe('reach', () => {
  it('reaches the grip at the pre-pin pose, the upper pin and along the swing with 3 cm to spare', () => {
    expect(smallestSlack()).toBeGreaterThanOrEqual(SPARE_M);
  });
});
