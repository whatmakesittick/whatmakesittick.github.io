import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { solveTwoBone } from '@core/rig/ik';
import type { JointId, Point, RootTransform, Side } from '../../ids';
import {
  HIP_HALF_SPAN_M,
  SHIN_M,
  THIGH_M,
  X_AXIS,
  jointAngle,
  rootQuaternion,
} from './limbs';

export type JointAngles = Partial<Record<JointId, number>>;

export interface FootPose {
  readonly ankle: Point;
  readonly pitch: number;
  readonly toe: number;
}

const MIN_CROSS = 1e-8;
const HIP_ORDER = 'YZX';
const FOOT_ORDER = 'XZY';

const pelvisTurn = new Quaternion();
const thighTurn = new Quaternion();
const shinTurn = new Quaternion();
const footTurn = new Quaternion();
const local = new Quaternion();
const basis = new Matrix4();
const hip = new Vector3();
const ankle = new Vector3();
const knee = new Vector3();
const hinge = new Vector3();
const up = new Vector3();
const ahead = new Vector3();
const toKnee = new Vector3();
const toAnkle = new Vector3();
const thighUp = new Vector3();
const euler = new Euler();

export function hipSide(side: Side): number {
  return side === 'right' ? -HIP_HALF_SPAN_M : HIP_HALF_SPAN_M;
}

export function hipInWorld(side: Side, root: RootTransform, out: Vector3): Vector3 {
  rootQuaternion(root, pelvisTurn);
  return out
    .set(hipSide(side), 0, 0)
    .applyQuaternion(pelvisTurn)
    .add(ahead.set(...root.position));
}

function frameAlong(from: Vector3, to: Vector3, out: Quaternion): Quaternion {
  up.subVectors(from, to).normalize();
  ahead.crossVectors(hinge, up);
  basis.makeBasis(hinge, up, ahead);
  return out.setFromRotationMatrix(basis);
}

function kneeHinge(): Vector3 {
  toKnee.subVectors(knee, hip);
  toAnkle.subVectors(ankle, hip);
  hinge.crossVectors(toKnee, toAnkle);
  if (hinge.lengthSq() < MIN_CROSS) hinge.copy(X_AXIS).applyQuaternion(pelvisTurn);
  return hinge.normalize();
}

function kneeBend(): number {
  thighUp.subVectors(hip, knee).normalize();
  up.subVectors(knee, ankle).normalize();
  return Math.atan2(ahead.crossVectors(thighUp, up).dot(hinge), thighUp.dot(up));
}

function footAhead(pitch: number): Vector3 {
  return ahead.set(0, Math.sin(pitch), Math.cos(pitch));
}

export function legJoints(side: Side, root: RootTransform, foot: FootPose): JointAngles {
  hipInWorld(side, root, hip);
  ankle.set(...foot.ankle);
  solveTwoBone(hip, ankle, THIGH_M, SHIN_M, footAhead(foot.pitch), knee);
  kneeHinge();
  const bend = kneeBend();
  frameAlong(hip, knee, thighTurn);
  frameAlong(knee, ankle, shinTurn);
  euler.setFromQuaternion(local.copy(pelvisTurn).invert().multiply(thighTurn), HIP_ORDER);
  const hipAngles = { yaw: euler.y, roll: euler.z, pitch: euler.x };
  footTurn.setFromAxisAngle(X_AXIS, -foot.pitch);
  euler.setFromQuaternion(local.copy(shinTurn).invert().multiply(footTurn), FOOT_ORDER);
  return {
    [`${side}HipYaw`]: jointAngle(`${side}HipYaw`, hipAngles.yaw),
    [`${side}HipRoll`]: jointAngle(`${side}HipRoll`, hipAngles.roll),
    [`${side}HipPitch`]: jointAngle(`${side}HipPitch`, hipAngles.pitch),
    [`${side}KneePitch`]: jointAngle(`${side}KneePitch`, bend),
    [`${side}AnklePitch`]: jointAngle(`${side}AnklePitch`, euler.x),
    [`${side}AnkleRoll`]: jointAngle(`${side}AnkleRoll`, euler.z),
    [`${side}ToePitch`]: foot.toe,
  };
}
