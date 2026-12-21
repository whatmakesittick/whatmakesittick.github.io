import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FIT_IDS } from '../ids';
import type { FitId, GripId, PartPose, Point } from '../ids';
import { fitAt, partInHand, partPathAt } from './fit';
import { PART, PART_IN_HAND, PART_UPPER_EYE } from './layout';
import { poseAt } from './motion';
import { SEAT_KEYS, upperPinWorld } from './partPath';
import { FIT_KEYS } from './phases';
import { GRAVITY } from './scale';
import { forwardKinematics, localToWorld } from './skeleton';
import { unfinishedPoseAt } from './unfinished';

const MILLIMETRE = 0.001;
const TIGHT = 9;
const STEP = 0.05;
const HALF = 0.5;

function readingAt(seconds: number, fit: FitId, grip: GripId) {
  const skeleton = forwardKinematics(poseAt(seconds, { fit, gait: 'gen2', kneeBend: null }));
  return { skeleton, reading: fitAt(seconds, { fit, grip }, skeleton) };
}

function upperEye(part: PartPose): Point {
  const { x, y, z } = new Vector3(...PART_UPPER_EYE)
    .applyQuaternion(new Quaternion(...part.quaternion))
    .add(new Vector3(...part.position));
  return [x, y, z];
}

function axisOf(part: PartPose): Vector3 {
  return new Vector3(0, 1, 0).applyQuaternion(new Quaternion(...part.quaternion));
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

describe('fit', () => {
  it('holds the part in the right hand until the pre-pin pose', () => {
    const { skeleton, reading } = readingAt(FIT_KEYS.reachStart, 'clean', 'right');
    expect(reading.place).toBe('hand');
    expect(reading.part).toEqual(partInHand(skeleton.rightHand));
    reading.part.position.forEach((value, i) =>
      expect(value).toBeCloseTo(localToWorld(skeleton.rightHand, PART_IN_HAND.offset)[i], TIGHT),
    );
    expect(reading.fitted).toBe(false);
  });

  it('puts the part on its path while seating and in the bay after the press', () => {
    FIT_IDS.forEach((fit) => {
      const seating = readingAt(FIT_KEYS.upperSeated, fit, 'right').reading;
      expect(seating.place).toBe('path');
      expect(seating.part).toEqual(partPathAt(FIT_KEYS.upperSeated, fit));
      const after = readingAt(FIT_KEYS.pressed + STEP, fit, 'right').reading;
      expect(after.place).toBe('fitted');
      expect(distance(upperEye(after.part), upperPinWorld())).toBeLessThan(MILLIMETRE);
    });
  });

  it('reports the pins and the fit from the seated keys of each try', () => {
    FIT_IDS.forEach((fit) => {
      const keys = SEAT_KEYS[fit];
      const before = readingAt(keys.upper - STEP, fit, 'right').reading;
      expect(before.upperOnPin).toBe(false);
      const upper = readingAt(keys.upper, fit, 'right').reading;
      expect(upper.upperOnPin).toBe(true);
      expect(upper.rodOnPin).toBe(false);
      expect(readingAt(keys.rod - STEP, fit, 'right').reading.fitted).toBe(false);
      const rod = readingAt(keys.rod, fit, 'right').reading;
      expect(rod.rodOnPin).toBe(true);
      expect(rod.fitted).toBe(true);
    });
    expect(SEAT_KEYS.miss.rod).toBeGreaterThan(SEAT_KEYS.clean.rod);
  });

  it('turns the fitted part with the new knee as it flexes', () => {
    const flexed = readingAt(FIT_KEYS.flexPeak, 'clean', 'right').reading;
    const still = readingAt(FIT_KEYS.flexStart, 'clean', 'right').reading;
    expect(distance(upperEye(flexed.part), upperPinWorld())).toBeLessThan(MILLIMETRE);
    expect(axisOf(flexed.part).angleTo(axisOf(still.part))).toBeGreaterThan(0);
    expect(
      unfinishedPoseAt(FIT_KEYS.flexPeak, flexed.fitted).joints.rightKneePitch,
    ).toBeGreaterThan(unfinishedPoseAt(FIT_KEYS.flexStart, true).joints.rightKneePitch);
  });

  it('drops the part from a light grip at the lift, free fall to the floor', () => {
    const slip = readingAt(FIT_KEYS.liftSlip, 'clean', 'light').reading;
    expect(slip.place).toBe('falling');
    const start = slip.part.position;
    const falling = readingAt(FIT_KEYS.liftSlip + STEP, 'clean', 'light').reading;
    expect(falling.place).toBe('falling');
    expect(falling.part.position[1]).toBeCloseTo(start[1] - HALF * GRAVITY * STEP * STEP, TIGHT);
    expect(falling.part.position[0]).toBeCloseTo(start[0], TIGHT);
    const floor = readingAt(FIT_KEYS.prePin, 'clean', 'light').reading;
    expect(floor.place).toBe('floor');
    expect(floor.part.position[1]).toBeCloseTo(PART.housingDiameter / 2, TIGHT);
    expect(axisOf(floor.part).y).toBeCloseTo(0, TIGHT);
  });

  it('never fits a dropped part', () => {
    FIT_IDS.forEach((fit) => {
      [FIT_KEYS.rodSeated, FIT_KEYS.missRodSeated, FIT_KEYS.flexPeak, FIT_KEYS.lightOn].forEach(
        (seconds) => {
          const { reading } = readingAt(seconds, fit, 'light');
          expect(reading.place).toBe('floor');
          expect(reading.fitted).toBe(false);
          expect(reading.upperOnPin).toBe(false);
        },
      );
    });
  });

  it('keeps a light grip until the lift', () => {
    const { reading } = readingAt(FIT_KEYS.liftSlip - STEP, 'miss', 'light');
    expect(reading.place).toBe('hand');
  });
});
