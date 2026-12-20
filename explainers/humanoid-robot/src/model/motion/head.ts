import { Quaternion, Vector3 } from 'three';
import { smoothstep } from '@core/math';
import type { FitId, Point, SkeletonTransforms } from '../../ids';
import { FIT_KEYS } from '../phases';
import { forwardKinematics } from '../skeleton';
import { unfinishedPoseAt } from '../unfinished';
import { blendNumber } from './keys';
import type { JointAngles } from './legs';
import { graspPoint, rightHandTargetAt } from './hand';
import { jointAngle } from './limbs';

export const HEAD_LAG_SECONDS = 0.15;

const VISOR_ABOVE_PIVOT_M = 0.08;

const look = new Vector3();
const chestTurn = new Quaternion();

let unfinishedVisor: Point | null = null;

function visorOfUnfinished(): Point {
  if (!unfinishedVisor) {
    const [x, y, z] = forwardKinematics(unfinishedPoseAt(0, false)).head.position;
    unfinishedVisor = [x, y + VISOR_ABOVE_PIVOT_M, z];
  }
  return unfinishedVisor;
}

function handTargetPoint(seconds: number, fit: FitId): Point | null {
  const hand = rightHandTargetAt(Math.max(seconds - HEAD_LAG_SECONDS, FIT_KEYS.reachStart), fit);
  return hand ? graspPoint(hand) : null;
}

function aimAt(skeleton: SkeletonTransforms, target: Point): { yaw: number; pitch: number } {
  chestTurn.set(...skeleton.chest.quaternion).invert();
  const pivot = skeleton.head.position;
  look
    .set(target[0] - pivot[0], target[1] - pivot[1], target[2] - pivot[2])
    .applyQuaternion(chestTurn);
  return {
    yaw: Math.atan2(look.x, look.z),
    pitch: Math.atan2(-look.y, Math.hypot(look.x, look.z)),
  };
}

function fitShare(seconds: number): number {
  const into = smoothstep(seconds, FIT_KEYS.reachStart, FIT_KEYS.prePin);
  return into * (1 - smoothstep(seconds, FIT_KEYS.fingersOpen, FIT_KEYS.withdrawn));
}

function towards(skeleton: SkeletonTransforms, target: Point, share: number, rest: JointAngles) {
  const { yaw, pitch } = aimAt(skeleton, target);
  return {
    neckYaw: blendNumber(rest.neckYaw ?? 0, jointAngle('neckYaw', yaw), share),
    neckPitch: blendNumber(rest.neckPitch ?? 0, jointAngle('neckPitch', pitch), share),
  };
}

export function headJoints(
  seconds: number,
  fit: FitId,
  skeleton: SkeletonTransforms,
  rest: JointAngles,
): JointAngles {
  const hand = handTargetPoint(seconds, fit);
  if (hand && seconds < FIT_KEYS.withdrawn) return towards(skeleton, hand, fitShare(seconds), rest);
  const share = smoothstep(seconds, FIT_KEYS.risen, FIT_KEYS.stood);
  return towards(skeleton, visorOfUnfinished(), share, rest);
}
