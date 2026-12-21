import { Quaternion } from 'three';
import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import type { Point, Pose } from '../../ids';
import { forwardKinematics, restPose } from '../skeleton';
import { carryingArm, hangingArm, leftArm, loweredArm, reachingArm } from './arms';
import { FIT_KEYS } from '../phases';

const MICRON = 1e-6;
const CROUCH: Pose = {
  root: { position: [0, 0.865, -0.04], yaw: 0, pitch: toRadians(12), roll: 0 },
  joints: restPose().joints,
};
const REACHING = {
  rightShoulderPitch: toRadians(30),
  rightShoulderRoll: toRadians(10),
  rightShoulderYaw: toRadians(15),
  rightElbowPitch: toRadians(60),
  rightWristRoll: toRadians(-10),
  rightWristPitch: toRadians(12),
  rightWristYaw: toRadians(20),
};
const WALK_SECONDS = 2;
const HIP_PITCH = toRadians(20);
const AFTER_WALK_SECONDS = 10;
const ARM_SWING_SHARE = 0.35;
const CARRY_SWING_SHARE = ARM_SWING_SHARE / 3;

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

describe('arms', () => {
  it('solves the right arm back onto a hand pose it can reach', () => {
    const wanted = forwardKinematics({ ...CROUCH, joints: { ...CROUCH.joints, ...REACHING } });
    const shoulder = wanted.rightUpperArm.position;
    const elbow = wanted.rightForearm.position;
    const pole: Point = [elbow[0] - shoulder[0], elbow[1] - shoulder[1], elbow[2] - shoulder[2]];
    const joints = reachingArm(forwardKinematics(CROUCH), { ...wanted.rightHand, pole });
    Object.entries(REACHING).forEach(([id, angle]) =>
      expect(joints[id as keyof typeof REACHING]).toBeCloseTo(angle, 6),
    );
    const solved = forwardKinematics({ ...CROUCH, joints: { ...CROUCH.joints, ...joints } });
    expect(distance(solved.rightHand.position, wanted.rightHand.position)).toBeLessThan(MICRON);
    const turn = new Quaternion(...solved.rightHand.quaternion);
    expect(turn.angleTo(new Quaternion(...wanted.rightHand.quaternion))).toBeLessThan(MICRON);
  });

  it('swings the left arm against the left leg and carries with the right elbow at 20 degrees', () => {
    expect(leftArm(WALK_SECONDS, HIP_PITCH).leftShoulderPitch).toBeCloseTo(
      -ARM_SWING_SHARE * HIP_PITCH,
      9,
    );
    const carry = carryingArm(WALK_SECONDS, HIP_PITCH);
    expect(carry.rightElbowPitch).toBeCloseTo(toRadians(20), 9);
    expect(carry.rightShoulderPitch).toBeCloseTo(-CARRY_SWING_SHARE * HIP_PITCH, 9);
  });

  it('lets both arms hang after the walk', () => {
    const left = leftArm(AFTER_WALK_SECONDS, HIP_PITCH);
    Object.entries(hangingArm('left')).forEach(([id, angle]) =>
      expect(left[id as keyof typeof left]).toBeCloseTo(angle ?? 0, 9),
    );
    const right = loweredArm(FIT_KEYS.risen);
    Object.entries(hangingArm('right')).forEach(([id, angle]) =>
      expect(right[id as keyof typeof right]).toBeCloseTo(angle ?? 0, 9),
    );
  });

  it('brings the part up ready while it settles', () => {
    const walking = carryingArm(FIT_KEYS.settleStart, 0);
    const ready = carryingArm(FIT_KEYS.reachStart, 0);
    expect(ready.rightElbowPitch ?? 0).toBeGreaterThan(
      (walking.rightElbowPitch ?? 0) + toRadians(20),
    );
  });
});
