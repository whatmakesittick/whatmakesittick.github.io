import type { MotionChoices, Pose } from '../../ids';
import { FIT_KEYS } from '../phases';
import { forwardKinematics } from '../skeleton';
import { carriedWrist, reachingArm } from './arms';
import { rightHandTargetAt } from './hand';
import { headJoints } from './head';
import type { JointAngles } from './legs';
import { torsoJoints } from './torso';

export function upperBody(seconds: number, { fit, gait }: MotionChoices, base: Pose): JointAngles {
  const torso = torsoJoints(seconds, base.joints);
  const skeleton = forwardKinematics({ root: base.root, joints: { ...base.joints, ...torso } });
  const hand = rightHandTargetAt(seconds, fit, gait);
  const arm = hand ? reachingArm(skeleton, hand) : {};
  const carry = seconds < FIT_KEYS.reachStart ? carriedWrist(seconds, skeleton) : {};
  return { ...torso, ...arm, ...carry, ...headJoints(seconds, fit, gait, skeleton) };
}
