import { Quaternion, Vector3 } from 'three';
import { clamp, smoothstep, toRadians } from '@core/math';
import type { FitId, GaitId, Point, SkeletonTransforms } from '../../ids';
import { FIT_KEYS } from '../phases';
import { JOINT_SPECS, forwardKinematics } from '../skeleton';
import { unfinishedPoseAt } from '../unfinished';
import { carryTurn } from './arms';
import { graspPoint, rightHandTargetAt } from './hand';
import { blendNumber } from './keys';
import type { JointAngles } from './legs';

export const HEAD_LAG_SECONDS = 0.15;
export const WALK_LOOK_DOWN_RAD = toRadians(8);

const VISOR_ABOVE_PIVOT_M = 0.08;
const AHEAD = new Vector3(0, -Math.sin(WALK_LOOK_DOWN_RAD), Math.cos(WALK_LOOK_DOWN_RAD));

interface Aim {
  readonly yaw: number;
  readonly pitch: number;
}

const look = new Vector3();
const chestTurn = new Quaternion();

let unfinishedVisor: Point | null = null;

export function visorOfUnfinished(): Point {
  if (!unfinishedVisor) {
    const [x, y, z] = forwardKinematics(unfinishedPoseAt(0, false)).head.position;
    unfinishedVisor = [x, y + VISOR_ABOVE_PIVOT_M, z];
  }
  return unfinishedVisor;
}

function aimAlong(skeleton: SkeletonTransforms, direction: Vector3): Aim {
  chestTurn.set(...skeleton.chest.quaternion).invert();
  look.copy(direction).applyQuaternion(chestTurn);
  return {
    yaw: clamp(Math.atan2(look.x, look.z), JOINT_SPECS.neckYaw.min, JOINT_SPECS.neckYaw.max),
    pitch: clamp(
      Math.atan2(-look.y, Math.hypot(look.x, look.z)),
      JOINT_SPECS.neckPitch.min,
      JOINT_SPECS.neckPitch.max,
    ),
  };
}

function aimAt(skeleton: SkeletonTransforms, target: Point): Aim {
  const [x, y, z] = skeleton.head.position;
  return aimAlong(skeleton, new Vector3(target[0] - x, target[1] - y, target[2] - z));
}

function handPoint(seconds: number, fit: FitId, gait: GaitId, skeleton: SkeletonTransforms) {
  const lagged = Math.max(seconds - HEAD_LAG_SECONDS, FIT_KEYS.reachStart);
  const target = seconds >= FIT_KEYS.reachStart ? rightHandTargetAt(lagged, fit, gait) : null;
  if (target) return graspPoint(target);
  const quaternion =
    seconds < FIT_KEYS.reachStart ? carryTurn(seconds) : skeleton.rightHand.quaternion;
  return graspPoint({ position: skeleton.rightHand.position, quaternion });
}

function blend(from: Aim, to: Aim, share: number): Aim {
  return {
    yaw: blendNumber(from.yaw, to.yaw, share),
    pitch: blendNumber(from.pitch, to.pitch, share),
  };
}

function neck({ yaw, pitch }: Aim): JointAngles {
  return { neckYaw: yaw, neckPitch: pitch };
}

export function headJoints(
  seconds: number,
  fit: FitId,
  gait: GaitId,
  skeleton: SkeletonTransforms,
): JointAngles {
  const ahead = aimAlong(skeleton, AHEAD);
  if (seconds < FIT_KEYS.settleStart) return neck(ahead);
  const hand = aimAt(skeleton, handPoint(seconds, fit, gait, skeleton));
  if (seconds < FIT_KEYS.reachStart)
    return neck(blend(ahead, hand, smoothstep(seconds, FIT_KEYS.settleStart, FIT_KEYS.reachStart)));
  const visor = aimAt(skeleton, visorOfUnfinished());
  return neck(blend(hand, visor, smoothstep(seconds, FIT_KEYS.withdrawn, FIT_KEYS.risen)));
}
