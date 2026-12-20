import { clamp } from '@core/math';
import type { MotionChoices, Pose } from '../../ids';
import { CYCLE_SECONDS } from '../phases';
import { clampToLimits, forwardKinematics } from '../skeleton';
import { reachingArm } from './arms';
import { basePose } from './body';
import { rightHandTargetAt } from './hand';
import { headJoints } from './head';

export function poseAt(seconds: number, choices: MotionChoices): Pose {
  const at = clamp(seconds, 0, CYCLE_SECONDS);
  const base = basePose(at, choices.gait, choices.kneeBend);
  const skeleton = forwardKinematics(base);
  const hand = rightHandTargetAt(at, choices.fit);
  return clampToLimits({
    root: base.root,
    joints: {
      ...base.joints,
      ...(hand ? reachingArm(skeleton, hand) : {}),
      ...headJoints(at, choices.fit, skeleton, base.joints),
    },
  });
}
