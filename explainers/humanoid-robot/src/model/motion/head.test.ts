import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import type { Point } from '../../ids';
import { FIT_KEYS } from '../phases';
import { forwardKinematics } from '../skeleton';
import { unfinishedPoseAt } from '../unfinished';
import { graspPoint, rightHandTargetAt } from './hand';
import { HEAD_LAG_SECONDS } from './head';
import { poseAt } from '.';

const AIM_TOLERANCE_RAD = toRadians(1);
const VISOR_ABOVE_PIVOT_M = 0.08;
const AFTER_STANDING_SECONDS = 25;

function aimError(seconds: number, target: Point): number {
  const head = forwardKinematics(
    poseAt(seconds, { fit: 'clean', gait: 'gen2', kneeBend: null }),
  ).head;
  const forward = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...head.quaternion));
  const wanted = new Vector3(...target).sub(new Vector3(...head.position));
  return forward.angleTo(wanted);
}

describe('head', () => {
  it('looks at the right hand while it seats the part', () => {
    const hand = rightHandTargetAt(FIT_KEYS.upperSeated - HEAD_LAG_SECONDS, 'clean');
    expect(hand).not.toBeNull();
    if (hand)
      expect(aimError(FIT_KEYS.upperSeated, graspPoint(hand))).toBeLessThan(AIM_TOLERANCE_RAD);
  });

  it('turns to the unfinished robot once it stands', () => {
    const pivot = forwardKinematics(unfinishedPoseAt(0, false)).head.position;
    const visor: Point = [pivot[0], pivot[1] + VISOR_ABOVE_PIVOT_M, pivot[2]];
    expect(aimError(AFTER_STANDING_SECONDS, visor)).toBeLessThan(AIM_TOLERANCE_RAD);
  });
});
