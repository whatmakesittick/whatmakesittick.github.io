import { Quaternion } from 'three';
import { describe, expect, it } from 'vitest';
import { JOINT_IDS } from '../../ids';
import { forwardKinematics, restPose } from '../skeleton';
import {
  ARM_REACH_M,
  HIP_HALF_SPAN_M,
  LEG_REACH_M,
  THIGH_M,
  SHIN_M,
  jointAngle,
  jointRotation,
  rootQuaternion,
} from './limbs';

const ROOT = { position: [0.1, 0.8, -1] as const, yaw: 0.3, pitch: 0.2, roll: -0.1 };
const ANGLE = 0.4;

describe('limbs', () => {
  it('turns the root the way the skeleton does', () => {
    const pelvis = forwardKinematics({ ...restPose(), root: ROOT }).pelvis.quaternion;
    const turned = rootQuaternion(ROOT, new Quaternion());
    expect(turned.angleTo(new Quaternion(...pelvis))).toBeCloseTo(0, 6);
  });

  it('converts joint angles to rotations and back for every joint', () => {
    JOINT_IDS.forEach((id) => expect(jointAngle(id, jointRotation(id, ANGLE))).toBe(ANGLE));
  });

  it('reads the limb lengths from the skeleton', () => {
    expect(THIGH_M + SHIN_M).toBeCloseTo(0.789, 9);
    expect(LEG_REACH_M).toBeLessThan(THIGH_M + SHIN_M);
    expect(ARM_REACH_M).toBeCloseTo(0.531, 9);
    expect(HIP_HALF_SPAN_M).toBeCloseTo(0.09, 9);
  });
});
