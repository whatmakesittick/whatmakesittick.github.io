import { clamp, toRadians } from '@core/math';
import { SIDE_IDS } from '../../ids';
import type { GaitId, Pose, RootTransform } from '../../ids';
import { ANKLE_HEIGHT } from '../layout';
import { JOINT_SPECS, restPose } from '../skeleton';
import { walkingArms } from './arms';
import type { JointAngles } from './legs';
import { legJoints } from './legs';
import { SHIN_M, THIGH_M } from './limbs';
import { rootAt, stationZ } from './root';
import { footAt } from './steps';

const WALK_NECK_PITCH_RAD = toRadians(8);
const MAX_SHIN_TILT_RAD = toRadians(28);
const TRUNK_LEVER_M = 0.35;
const MAX_BEND_LEAN_RAD = toRadians(40);
const HIP_MARGIN_RAD = toRadians(2);
const HALF = 0.5;

export interface Body {
  readonly root: RootTransform;
  readonly legs: JointAngles;
}

function walkingBody(seconds: number, gait: GaitId): Body {
  const root = rootAt(seconds, gait);
  const legs = SIDE_IDS.reduce<JointAngles>(
    (joints, side) => ({ ...joints, ...legJoints(side, root, footAt(side, seconds, gait, root)) }),
    {},
  );
  return { root, legs };
}

function bentLeg(side: 'right' | 'left', kneeRad: number, shinTilt: number, lean: number) {
  return {
    [`${side}HipYaw`]: 0,
    [`${side}HipRoll`]: 0,
    [`${side}HipPitch`]: kneeRad - shinTilt + lean,
    [`${side}KneePitch`]: kneeRad,
    [`${side}AnklePitch`]: shinTilt,
    [`${side}AnkleRoll`]: 0,
    [`${side}ToePitch`]: 0,
  };
}

function bentBody(seconds: number, kneeRad: number): Body {
  const shinTilt = Math.min(kneeRad * HALF, MAX_SHIN_TILT_RAD);
  const thighTilt = kneeRad - shinTilt;
  const height = SHIN_M * Math.cos(shinTilt) + THIGH_M * Math.cos(thighTilt);
  const behind = SHIN_M * Math.sin(shinTilt) - THIGH_M * Math.sin(thighTilt);
  const hipRoom = JOINT_SPECS.rightHipPitch.max - thighTilt - HIP_MARGIN_RAD;
  const lean = clamp(
    Math.asin(clamp(-behind / TRUNK_LEVER_M, 0, 1)),
    0,
    Math.min(MAX_BEND_LEAN_RAD, hipRoom),
  );
  return {
    root: {
      position: [0, ANKLE_HEIGHT + height, stationZ(seconds) + behind],
      yaw: 0,
      pitch: lean,
      roll: 0,
    },
    legs: SIDE_IDS.reduce<JointAngles>(
      (joints, side) => ({ ...joints, ...bentLeg(side, kneeRad, shinTilt, lean) }),
      {},
    ),
  };
}

export function bodyAt(seconds: number, gait: GaitId, kneeBend: number | null): Body {
  return kneeBend === null ? walkingBody(seconds, gait) : bentBody(seconds, kneeBend);
}

export function basePose(seconds: number, gait: GaitId, kneeBend: number | null): Pose {
  const { root, legs } = bodyAt(seconds, gait, kneeBend);
  return {
    root,
    joints: {
      ...restPose().joints,
      ...legs,
      ...walkingArms(seconds, legs),
      torsoYaw: -root.yaw,
      torsoRoll: -root.roll,
      neckPitch: WALK_NECK_PITCH_RAD,
    },
  };
}
