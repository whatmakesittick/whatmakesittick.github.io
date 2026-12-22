import { Quaternion, Vector3 } from 'three';
import type { JointId, RootTransform } from '../../ids';
import { JOINT_SPECS, SEGMENTS, SEGMENT_ENDS } from '../skeleton';

const LEG_REACH_SHARE = 0.995;
const ROOT_ROLL_SIGN = -1;

export const THIGH_M = Math.abs(SEGMENT_ENDS.rightThigh[1]);
export const SHIN_M = Math.abs(SEGMENT_ENDS.rightShin[1]);
export const UPPER_ARM_M = Math.abs(SEGMENT_ENDS.rightUpperArm[1]);
export const FOREARM_M = Math.abs(SEGMENT_ENDS.rightForearm[1]);
export const LEG_REACH_M = (THIGH_M + SHIN_M) * LEG_REACH_SHARE;
export const ARM_REACH_M = UPPER_ARM_M + FOREARM_M;
export const HIP_HALF_SPAN_M = Math.abs(
  SEGMENTS.find(({ id }) => id === 'rightThigh')?.offset[0] ?? 0,
);

export const X_AXIS = new Vector3(1, 0, 0);
export const Y_AXIS = new Vector3(0, 1, 0);
export const Z_AXIS = new Vector3(0, 0, 1);

const turn = new Quaternion();

export function jointAngle(id: JointId, rotation: number): number {
  return rotation / JOINT_SPECS[id].sign;
}

export function jointRotation(id: JointId, angle: number): number {
  return angle * JOINT_SPECS[id].sign;
}

export function rootQuaternion({ yaw, pitch, roll }: RootTransform, out: Quaternion): Quaternion {
  out.setFromAxisAngle(Y_AXIS, yaw);
  out.multiply(turn.setFromAxisAngle(X_AXIS, pitch));
  return out.multiply(turn.setFromAxisAngle(Z_AXIS, ROOT_ROLL_SIGN * roll));
}

export function kneeSpan(kneeRad: number): number {
  return Math.sqrt(THIGH_M ** 2 + SHIN_M ** 2 + 2 * THIGH_M * SHIN_M * Math.cos(kneeRad));
}
