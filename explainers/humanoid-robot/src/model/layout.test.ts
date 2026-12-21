import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Point } from '../ids';
import {
  ANKLE_HEIGHT,
  BAY,
  FIXTURE,
  FOOTFALLS,
  PART,
  PART_IN_HAND,
  PART_ROD_EYE,
  PART_UPPER_EYE,
  STANCE_HALF_WIDTH,
  UNFINISHED_LIFT_M,
  UNFINISHED_ROOT,
} from './layout';
import { STEP_COUNT, STEP_LENGTH_M, STEP_SECONDS } from './phases';
import {
  FOOT,
  GRASP_POINT,
  SEGMENT_ENDS,
  forwardKinematics,
  localToWorld,
  restPose,
} from './skeleton';

const WALK_FOOTFALLS = STEP_COUNT + 1;
const SHOULDER_TO_HIP_MAX_X = 0.2;
const HIP_HOUSING_HALF_M = 0.167;

function inHand(local: Point): Point {
  const rotation = new Quaternion(...PART_IN_HAND.quaternion);
  const { x, y, z } = new Vector3(...local)
    .applyQuaternion(rotation)
    .add(new Vector3(...PART_IN_HAND.offset));
  return [x, y, z];
}

describe('layout', () => {
  it('plants every foot 0.12 m off the centre line at ankle height', () => {
    FOOTFALLS.forEach(({ side, ankle: [x, y] }) => {
      expect(x).toBe(side === 'right' ? -STANCE_HALF_WIDTH : STANCE_HALF_WIDTH);
      expect(y).toBe(ANKLE_HEIGHT);
    });
  });

  it('walks in footfalls 0.4 m and 0.7 s apart, sides alternating, to z 0', () => {
    const walk = FOOTFALLS.slice(0, WALK_FOOTFALLS);
    expect(walk[0]).toEqual({
      side: 'left',
      lands: -STEP_SECONDS,
      ankle: [STANCE_HALF_WIDTH, ANKLE_HEIGHT, -5.6],
    });
    expect(walk[1]).toEqual({
      side: 'right',
      lands: 0,
      ankle: [-STANCE_HALF_WIDTH, ANKLE_HEIGHT, -5.2],
    });
    walk.slice(1).forEach((step, i) => {
      const before = walk[i];
      expect(step.ankle[2] - before.ankle[2]).toBeCloseTo(STEP_LENGTH_M, 9);
      expect(step.lands - before.lands).toBeCloseTo(STEP_SECONDS, 9);
      expect(step.side).not.toBe(before.side);
    });
    expect(walk[walk.length - 1]).toEqual({
      side: 'left',
      lands: 9.1,
      ankle: [STANCE_HALF_WIDTH, ANKLE_HEIGHT, 0],
    });
  });

  it('closes the right foot at 9.7 s and steps both back 0.3 m', () => {
    expect(FOOTFALLS.slice(WALK_FOOTFALLS)).toEqual([
      { side: 'right', lands: 9.7, ankle: [-STANCE_HALF_WIDTH, ANKLE_HEIGHT, 0] },
      { side: 'right', lands: 19, ankle: [-STANCE_HALF_WIDTH, ANKLE_HEIGHT, -0.3] },
      { side: 'left', lands: 19.7, ankle: [STANCE_HALF_WIDTH, ANKLE_HEIGHT, -0.3] },
    ]);
  });

  it('hangs the unfinished robot with its right hip in front of our right shoulder', () => {
    const ours = forwardKinematics(restPose());
    const unfinished = forwardKinematics({ ...restPose(), root: UNFINISHED_ROOT });
    const shoulder = ours.rightUpperArm.position;
    const hip = unfinished.rightThigh.position;
    expect(Math.abs(hip[0] - shoulder[0])).toBeLessThan(SHOULDER_TO_HIP_MAX_X);
    expect(hip[2]).toBeGreaterThan(shoulder[2]);
    const sole = localToWorld(unfinished.rightFoot, [0, FOOT.soleY, 0]);
    expect(sole[1]).toBeCloseTo(UNFINISHED_LIFT_M, 9);
  });

  it('puts the bay pin behind the unfinished thigh and in front of us', () => {
    const unfinished = forwardKinematics({ ...restPose(), root: UNFINISHED_ROOT });
    const pin = localToWorld(unfinished.rightThigh, BAY.upperPin);
    expect(pin[2]).toBeLessThan(unfinished.rightThigh.position[2]);
    expect(pin[2]).toBeGreaterThan(0);
    expect(BAY.pinAxis).toEqual([1, 0, 0]);
  });

  it('keeps the fixture clear of the hanging robot', () => {
    const unfinished = forwardKinematics({ ...restPose(), root: UNFINISHED_ROOT });
    const headTop = localToWorld(unfinished.head, SEGMENT_ENDS.head)[1];
    expect(FIXTURE.hoistCentre[1] - FIXTURE.hoistSize[1] / 2).toBeGreaterThan(headTop);
    expect(FIXTURE.postX - FIXTURE.postWidth / 2).toBeGreaterThan(HIP_HOUSING_HALF_M);
    expect(FIXTURE.postZ).toBe(UNFINISHED_ROOT.position[2]);
  });

  it('holds the part by its middle along the knuckle line, upper eye on the thumb side', () => {
    expect(inHand([0, 0, 0])).toEqual(GRASP_POINT.right);
    const upper = inHand(PART_UPPER_EYE);
    const rod = inHand(PART_ROD_EYE);
    expect(upper[2]).toBeCloseTo(PART.housingLength / 2, 9);
    expect(upper[0]).toBeCloseTo(GRASP_POINT.right[0], 9);
    expect(upper[1]).toBeCloseTo(GRASP_POINT.right[1], 9);
    expect(upper[2] - rod[2]).toBeCloseTo(PART.eyeToEye, 9);
  });
});
