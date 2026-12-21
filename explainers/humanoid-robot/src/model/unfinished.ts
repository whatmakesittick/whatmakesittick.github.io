import { smoothstep, toRadians } from '@core/math';
import { SIDE_IDS } from '../ids';
import type { JointId, Pose } from '../ids';
import { FITTED_KNEE_RAD } from './knee';
import { UNFINISHED_ROOT } from './layout';
import { FIT_KEYS } from './phases';
import { restPose } from './skeleton';

const BOWED_NECK_RAD = toRadians(35);
const LIFTED_NECK_RAD = toRadians(-5);
const HANGING_ELBOW_RAD = toRadians(10);
const HANGING_ANKLE_RAD = toRadians(-10);
const RELAXED_THUMB_RAD = toRadians(45);
const FLEXED_KNEE_RAD = toRadians(55);

function flexShare(seconds: number): number {
  if (seconds <= FIT_KEYS.flexPeak)
    return smoothstep(seconds, FIT_KEYS.flexStart, FIT_KEYS.flexPeak);
  return 1 - smoothstep(seconds, FIT_KEYS.flexPeak, FIT_KEYS.flexEnd);
}

function liftShare(seconds: number): number {
  return smoothstep(seconds, FIT_KEYS.headLiftStart, FIT_KEYS.headUp);
}

function blend(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

function hangingJoints(): Partial<Record<JointId, number>> {
  return Object.fromEntries(
    SIDE_IDS.flatMap((side) => [
      [`${side}ElbowPitch`, HANGING_ELBOW_RAD],
      [`${side}KneePitch`, FITTED_KNEE_RAD],
      [`${side}AnklePitch`, HANGING_ANKLE_RAD],
      [`${side}ThumbBase`, RELAXED_THUMB_RAD],
    ]),
  );
}

export function unfinishedPoseAt(seconds: number, fitted: boolean): Pose {
  const flex = fitted ? flexShare(seconds) : 0;
  const lift = fitted ? liftShare(seconds) : 0;
  return {
    root: { ...UNFINISHED_ROOT },
    joints: {
      ...restPose().joints,
      ...hangingJoints(),
      neckPitch: blend(BOWED_NECK_RAD, LIFTED_NECK_RAD, lift),
      rightKneePitch: blend(FITTED_KNEE_RAD, FLEXED_KNEE_RAD, flex),
    },
  };
}

export function visorLightAt(seconds: number, fitted: boolean): number {
  return fitted ? smoothstep(seconds, FIT_KEYS.headUp, FIT_KEYS.lightOn) : 0;
}
