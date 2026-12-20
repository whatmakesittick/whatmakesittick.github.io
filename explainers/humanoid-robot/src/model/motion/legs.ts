import { Euler, Quaternion, Vector3 } from 'three';
import { clamp } from '@core/math';
import { solveTwoBone } from '@core/rig/ik';
import type { JointId, Point, RootTransform, Side } from '../../ids';
import {
  HIP_HALF_SPAN_M,
  SHIN_M,
  THIGH_M,
  X_AXIS,
  Z_AXIS,
  jointAngle,
  rootQuaternion,
} from './limbs';

export type JointAngles = Partial<Record<JointId, number>>;

const ORIGIN = new Vector3();
const pelvisTurn = new Quaternion();
const thighTurn = new Quaternion();
const footTurn = new Quaternion();
const turn = new Quaternion();
const target = new Vector3();
const knee = new Vector3();
const bendAxis = new Vector3();
const pole = new Vector3();
const shin = new Vector3();
const euler = new Euler();
const FOOT_ORDER = 'XZY';

function hipOffset(side: Side): number {
  return side === 'right' ? -HIP_HALF_SPAN_M : HIP_HALF_SPAN_M;
}

function ankleInPelvis(side: Side, root: RootTransform, ankle: Point): Vector3 {
  rootQuaternion(root, pelvisTurn);
  target.set(...ankle).sub(new Vector3(...root.position));
  target.applyQuaternion(turn.copy(pelvisTurn).invert());
  return target.setX(target.x - hipOffset(side));
}

export function legJoints(side: Side, root: RootTransform, ankle: Point): JointAngles {
  const reach = ankleInPelvis(side, root, ankle);
  const roll = Math.atan2(reach.x, -reach.y);
  bendAxis.set(Math.cos(roll), Math.sin(roll), 0);
  pole.crossVectors(reach, bendAxis);
  solveTwoBone(ORIGIN, reach, THIGH_M, SHIN_M, pole, knee);
  const pitch = -Math.asin(clamp(knee.z / knee.length(), -1, 1));
  thighTurn.setFromAxisAngle(Z_AXIS, roll).multiply(turn.setFromAxisAngle(X_AXIS, pitch));
  shin.subVectors(reach, knee).normalize().applyQuaternion(turn.copy(thighTurn).invert());
  const bend = Math.atan2(-shin.z, -shin.y);
  footTurn
    .copy(pelvisTurn)
    .multiply(thighTurn)
    .multiply(turn.setFromAxisAngle(X_AXIS, bend))
    .invert();
  euler.setFromQuaternion(footTurn, FOOT_ORDER);
  return {
    [`${side}HipYaw`]: 0,
    [`${side}HipRoll`]: jointAngle(`${side}HipRoll`, roll),
    [`${side}HipPitch`]: jointAngle(`${side}HipPitch`, pitch),
    [`${side}KneePitch`]: jointAngle(`${side}KneePitch`, bend),
    [`${side}AnklePitch`]: jointAngle(`${side}AnklePitch`, euler.x),
    [`${side}AnkleRoll`]: jointAngle(`${side}AnkleRoll`, euler.z),
    [`${side}ToePitch`]: 0,
  };
}
