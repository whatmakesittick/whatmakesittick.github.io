import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep, toRadians, FULL_TURN } from '@core/math';
import { solveTwoBone } from '@core/rig/ik';
import type { Point, Quat, SkeletonTransforms } from '../../ids';
import { FIT_KEYS, HEEL_STRIKES, STEP_SECONDS } from '../phases';
import { fingerJoints } from './fingers';
import type { JointAngles } from './legs';
import { FOREARM_M, UPPER_ARM_M, X_AXIS, Y_AXIS, Z_AXIS, jointAngle, jointRotation } from './limbs';

export interface HandTarget {
  readonly position: Point;
  readonly quaternion: Quat;
  readonly pole: Point;
  readonly release?: number;
}

const ARM_SWING_SHARE = 0.35;
const CARRY_SWING_SHARE = ARM_SWING_SHARE / 3;
const WALK_ELBOW_RAD = toRadians(15);
const WALK_ELBOW_SWING_RAD = toRadians(8);
const CARRY_ELBOW_RAD = toRadians(20);
const CARRY_ROLL_RAD = toRadians(8);
const READY_ELBOW_RAD = toRadians(52);
const READY_PITCH_RAD = toRadians(4);
const READY_TILT_RAD = toRadians(28);
const LOWERED_PITCH_RAD = toRadians(12);
const LOWERED_ROLL_RAD = toRadians(8);
const LOWERED_ELBOW_RAD = toRadians(35);
const HANGING_ELBOW_RAD = toRadians(10);
const HANGING_ROLL_RAD = toRadians(5);
const STRIDE_SECONDS = 2 * STEP_SECONDS;
const LAST_STRIKE_SECONDS = HEEL_STRIKES[HEEL_STRIKES.length - 1].lands;
const STRAIGHT_ARM_RAD = 1e-3;
const WRIST_ORDER = 'YZX';
const HALF = 0.5;

const chestTurn = new Quaternion();
const upperTurn = new Quaternion();
const forearmTurn = new Quaternion();
const turn = new Quaternion();
const wanted = new Quaternion();
const shoulder = new Vector3();
const wrist = new Vector3();
const elbow = new Vector3();
const pole = new Vector3();
const upper = new Vector3();
const fore = new Vector3();
const euler = new Euler();

function walkShare(seconds: number): number {
  return 1 - smoothstep(seconds, LAST_STRIKE_SECONDS, FIT_KEYS.settleStart);
}

function readyShare(seconds: number): number {
  return smoothstep(seconds, FIT_KEYS.settleStart, FIT_KEYS.reachStart);
}

export function carryTurn(seconds: number): Quat {
  const half = -HALF * READY_TILT_RAD * readyShare(seconds);
  return [Math.sin(half), 0, 0, Math.cos(half)];
}

export function hangingArm(side: 'right' | 'left'): JointAngles {
  return {
    [`${side}ShoulderPitch`]: 0,
    [`${side}ShoulderRoll`]: HANGING_ROLL_RAD,
    [`${side}ShoulderYaw`]: 0,
    [`${side}ElbowPitch`]: HANGING_ELBOW_RAD,
    [`${side}WristRoll`]: 0,
    [`${side}WristPitch`]: 0,
    [`${side}WristYaw`]: 0,
  };
}

export function leftArm(seconds: number, leftHipSwing: number): JointAngles {
  const share = walkShare(seconds);
  const elbowSwing = Math.cos((FULL_TURN * seconds) / STRIDE_SECONDS);
  return {
    ...hangingArm('left'),
    leftShoulderPitch: -ARM_SWING_SHARE * leftHipSwing * share,
    leftElbowPitch:
      HANGING_ELBOW_RAD +
      (WALK_ELBOW_RAD - HANGING_ELBOW_RAD + WALK_ELBOW_SWING_RAD * elbowSwing) * share,
  };
}

export function carryingArm(seconds: number, rightHipSwing: number): JointAngles {
  const ready = readyShare(seconds);
  return {
    ...hangingArm('right'),
    rightShoulderPitch:
      -CARRY_SWING_SHARE * rightHipSwing * walkShare(seconds) + READY_PITCH_RAD * ready,
    rightShoulderRoll: CARRY_ROLL_RAD,
    rightElbowPitch: CARRY_ELBOW_RAD + (READY_ELBOW_RAD - CARRY_ELBOW_RAD) * ready,
  };
}

function upperArmAngles(): JointAngles {
  upper.subVectors(elbow, shoulder).normalize().applyQuaternion(turn.copy(chestTurn).invert());
  const roll = Math.asin(clamp(upper.x, -1, 1));
  const pitch = Math.atan2(-upper.z, -upper.y);
  upperTurn
    .copy(chestTurn)
    .multiply(turn.setFromAxisAngle(X_AXIS, pitch))
    .multiply(turn.setFromAxisAngle(Z_AXIS, roll));
  return {
    rightShoulderPitch: jointAngle('rightShoulderPitch', pitch),
    rightShoulderRoll: jointAngle('rightShoulderRoll', roll),
  };
}

function elbowAngles(): JointAngles {
  fore.subVectors(wrist, elbow).normalize().applyQuaternion(turn.copy(upperTurn).invert());
  const bend = Math.acos(clamp(-fore.y, -1, 1));
  const yaw = bend < STRAIGHT_ARM_RAD ? 0 : Math.atan2(fore.x, fore.z);
  forearmTurn
    .copy(upperTurn)
    .multiply(turn.setFromAxisAngle(Y_AXIS, yaw))
    .multiply(turn.setFromAxisAngle(X_AXIS, jointRotation('rightElbowPitch', bend)));
  return { rightShoulderYaw: jointAngle('rightShoulderYaw', yaw), rightElbowPitch: bend };
}

function wristAngles(hand: Quat, release = 0): JointAngles {
  turn
    .copy(forearmTurn)
    .invert()
    .multiply(wanted.set(...hand));
  euler.setFromQuaternion(turn, WRIST_ORDER);
  return {
    rightWristRoll: jointAngle('rightWristRoll', euler.y),
    rightWristPitch: jointAngle('rightWristPitch', euler.z) - release,
    rightWristYaw: jointAngle('rightWristYaw', euler.x),
  };
}

export function reachingArm(skeleton: SkeletonTransforms, target: HandTarget): JointAngles {
  chestTurn.set(...skeleton.chest.quaternion);
  shoulder.set(...skeleton.rightUpperArm.position);
  wrist.set(...target.position);
  solveTwoBone(shoulder, wrist, UPPER_ARM_M, FOREARM_M, pole.set(...target.pole), elbow);
  return {
    ...upperArmAngles(),
    ...elbowAngles(),
    ...wristAngles(target.quaternion, target.release),
  };
}

export function carriedWrist(seconds: number, skeleton: SkeletonTransforms): JointAngles {
  forearmTurn.set(...skeleton.rightForearm.quaternion);
  return wristAngles(carryTurn(seconds));
}

export function loweredArm(seconds: number): JointAngles {
  const share = smoothstep(seconds, FIT_KEYS.withdrawn, FIT_KEYS.risen);
  return {
    ...hangingArm('right'),
    rightShoulderPitch: lerp(LOWERED_PITCH_RAD, 0, share),
    rightShoulderRoll: lerp(LOWERED_ROLL_RAD, HANGING_ROLL_RAD, share),
    rightElbowPitch: lerp(LOWERED_ELBOW_RAD, HANGING_ELBOW_RAD, share),
  };
}

function leftHipSwing(legs: JointAngles): number {
  return HALF * ((legs.leftHipPitch ?? 0) - (legs.rightHipPitch ?? 0));
}

function rightArm(seconds: number, legs: JointAngles): JointAngles {
  if (seconds < FIT_KEYS.reachStart) return carryingArm(seconds, -leftHipSwing(legs));
  return seconds < FIT_KEYS.withdrawn ? hangingArm('right') : loweredArm(seconds);
}

export function walkingArms(seconds: number, legs: JointAngles): JointAngles {
  return {
    ...leftArm(seconds, leftHipSwing(legs)),
    ...rightArm(seconds, legs),
    ...fingerJoints(seconds),
  };
}
