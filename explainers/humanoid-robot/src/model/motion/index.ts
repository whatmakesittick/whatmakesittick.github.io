import { clamp } from '@core/math';
import type { MotionChoices, Pose } from '../../ids';
import { CYCLE_SECONDS } from '../phases';
import { clampToLimits } from '../skeleton';
import { basePose } from './body';
import { upperBody } from './upper';

export function poseAt(seconds: number, choices: MotionChoices): Pose {
  const at = clamp(seconds, 0, CYCLE_SECONDS);
  const base = basePose(at, choices.gait, choices.kneeBend);
  return clampToLimits({
    root: base.root,
    joints: { ...base.joints, ...upperBody(at, choices, base) },
  });
}
