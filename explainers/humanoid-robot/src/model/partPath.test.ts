import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { FIT_IDS } from '../ids';
import type { PartPose, Point } from '../ids';
import { PART_ROD_EYE, PART_UPPER_EYE } from './layout';
import {
  APPROACH_M,
  MISS_OFFSET_M,
  SEAT_KEYS,
  fittedPartPose,
  linkagePinWorld,
  partPathAt,
  upperPinWorld,
} from './partPath';
import { FITTED_KNEE_RAD } from './knee';
import { FIT_KEYS } from './phases';

const MILLIMETRE = 0.001;
const SAMPLE_SECONDS = 0.05;
const TIGHT = 9;

function local(part: PartPose, point: Point): Point {
  const { x, y, z } = new Vector3(...point)
    .applyQuaternion(new Quaternion(...part.quaternion))
    .add(new Vector3(...part.position));
  return [x, y, z];
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function pathAt(seconds: number, fit: (typeof FIT_IDS)[number]): PartPose {
  const part = partPathAt(seconds, fit);
  if (!part) throw new Error(`no path at ${seconds}`);
  return part;
}

function samples(from: number, to: number): number[] {
  const count = Math.round((to - from) / SAMPLE_SECONDS);
  return Array.from({ length: count + 1 }, (_, i) => from + i * SAMPLE_SECONDS);
}

describe('part path', () => {
  it('runs from the pre-pin pose to the press only', () => {
    FIT_IDS.forEach((fit) => {
      expect(partPathAt(FIT_KEYS.prePin - SAMPLE_SECONDS, fit)).toBeNull();
      expect(partPathAt(FIT_KEYS.pressed + SAMPLE_SECONDS, fit)).toBeNull();
      expect(partPathAt(FIT_KEYS.prePin, fit)).not.toBeNull();
    });
  });

  it('starts 3 cm short of the upper pin with the eye bores along the pin', () => {
    FIT_IDS.forEach((fit) => {
      const start = pathAt(FIT_KEYS.prePin, fit);
      expect(distance(local(start, PART_UPPER_EYE), upperPinWorld())).toBeCloseTo(
        APPROACH_M,
        TIGHT,
      );
      const bore = new Vector3(1, 0, 0).applyQuaternion(new Quaternion(...start.quaternion));
      expect(bore.x).toBeCloseTo(1, TIGHT);
      const axis = new Vector3(0, 1, 0).applyQuaternion(new Quaternion(...start.quaternion));
      expect(axis.y).toBeGreaterThan(Math.cos(toRadians(45)));
    });
  });

  it('keeps the eyes on their pins from the seated keys to the press', () => {
    FIT_IDS.forEach((fit) => {
      const keys = SEAT_KEYS[fit];
      samples(keys.upper, FIT_KEYS.pressed).forEach((seconds) => {
        const part = pathAt(seconds, fit);
        expect(distance(local(part, PART_UPPER_EYE), upperPinWorld())).toBeLessThan(MILLIMETRE);
      });
      samples(keys.rod, FIT_KEYS.pressed).forEach((seconds) => {
        const part = pathAt(seconds, fit);
        const rodPin = linkagePinWorld(FITTED_KNEE_RAD);
        expect(distance(local(part, PART_ROD_EYE), rodPin)).toBeLessThan(MILLIMETRE);
      });
    });
  });

  it('lands the miss 8 mm off the pin, backs out and seats later', () => {
    const bump = pathAt(FIT_KEYS.bump, 'miss');
    expect(distance(local(bump, PART_UPPER_EYE), upperPinWorld())).toBeCloseTo(
      MISS_OFFSET_M,
      TIGHT,
    );
    const backed = pathAt(FIT_KEYS.backedOut, 'miss');
    expect(distance(local(backed, PART_UPPER_EYE), upperPinWorld())).toBeGreaterThan(APPROACH_M);
    const clean = pathAt(FIT_KEYS.upperSeated, 'clean');
    const miss = pathAt(FIT_KEYS.upperSeated, 'miss');
    expect(distance(local(clean, PART_UPPER_EYE), upperPinWorld())).toBeLessThan(MILLIMETRE);
    expect(distance(local(miss, PART_UPPER_EYE), upperPinWorld())).toBeGreaterThan(MILLIMETRE);
  });

  it('swings the rod end out of the bay towards our robot before it seats', () => {
    FIT_IDS.forEach((fit) => {
      const out = local(pathAt(SEAT_KEYS[fit].upper, fit), PART_ROD_EYE);
      const seated = local(pathAt(SEAT_KEYS[fit].rod, fit), PART_ROD_EYE);
      expect(out[2]).toBeLessThan(seated[2]);
    });
  });

  it('follows the knee once fitted: housing on the upper pin, rod towards the linkage pin', () => {
    [FITTED_KNEE_RAD, toRadians(55), toRadians(100)].forEach((knee) => {
      const part = fittedPartPose(knee);
      const eye = local(part, PART_UPPER_EYE);
      expect(distance(eye, upperPinWorld())).toBeLessThan(MILLIMETRE);
      const rod = local(part, PART_ROD_EYE);
      const pin = linkagePinWorld(knee);
      const towards = new Vector3(...rod).sub(new Vector3(...eye)).normalize();
      const wanted = new Vector3(...pin).sub(new Vector3(...eye)).normalize();
      expect(towards.dot(wanted)).toBeCloseTo(1, TIGHT);
    });
  });
});
