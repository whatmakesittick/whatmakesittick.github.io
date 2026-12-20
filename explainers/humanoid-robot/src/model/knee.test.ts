import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import type { Point } from '../ids';
import { BAY, PART } from './layout';
import { BODY_WEIGHT_N } from './scale';
import {
  FITTED_KNEE_RAD,
  KNEE_AXIS,
  KNEE_RATING_N,
  KNEE_STROKE_RAD,
  SCREW_EFFICIENCY,
  SCREW_LEAD_M,
  kneeLinkage,
  kneePush,
  plainLever,
  screwPush,
} from './knee';

const DEGREE_STEP = 1;
const LOW_DEG = 10;
const HIGH_DEG = 110;
const FLAT_SPREAD = 1.3;
const LEVER_GROWTH = 3;
const SHORTEST_ROD_OUT_M = 0.03;
const LONGEST_ACTUATOR_M = 0.38;
const LONGEST_STROKE_M = 0.09;
const LINK_REACH_M = 0.17;
const MICRON = 6;
const HALF_LOAD = BODY_WEIGHT_N / 2;

function degrees(from: number, to: number): number[] {
  return Array.from({ length: (to - from) / DEGREE_STEP + 1 }, (_, i) => from + i * DEGREE_STEP);
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function pushes(mode: 'linkage' | 'lever'): number[] {
  return degrees(LOW_DEG, HIGH_DEG).map((deg) => kneePush(toRadians(deg), HALF_LOAD, mode));
}

describe('knee', () => {
  it('fits the 0.30 m part eye to eye at a knee bend of 8 degrees', () => {
    const fitted = kneeLinkage(FITTED_KNEE_RAD);
    expect(fitted.actuatorLength).toBeCloseTo(PART.eyeToEye, MICRON);
    expect(distance(fitted.rodPin, BAY.upperPin)).toBeCloseTo(PART.eyeToEye, MICRON);
    expect(fitted.screwTurns).toBeCloseTo(0, 3);
    expect(fitted.rodExtension).toBeCloseTo(PART.eyeToEye - PART.housingLength, MICRON);
  });

  it('strokes monotonically from straight to 120 degrees within plausible lengths', () => {
    const lengths = degrees(0, 120).map((deg) => kneeLinkage(toRadians(deg)).actuatorLength);
    lengths.slice(1).forEach((value, i) => expect(value).toBeLessThan(lengths[i]));
    expect(Math.min(...lengths) - PART.housingLength).toBeGreaterThan(SHORTEST_ROD_OUT_M);
    expect(Math.max(...lengths)).toBeLessThan(LONGEST_ACTUATOR_M);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(LONGEST_STROKE_M);
  });

  it('counts screw turns from the fitted length over the 5 mm lead', () => {
    const bent = kneeLinkage(toRadians(60));
    expect(bent.screwTurns).toBeCloseTo((bent.actuatorLength - PART.eyeToEye) / SCREW_LEAD_M, 9);
    expect(bent.screwTurns).toBeLessThan(0);
  });

  it('keeps the linkage push within 30 % from 10 to 110 degrees for the same load', () => {
    const linkage = pushes('linkage');
    expect(Math.max(...linkage) / Math.min(...linkage)).toBeLessThan(FLAT_SPREAD);
  });

  it('needs more than three times the push on a plain lever at 110 than at 10 degrees', () => {
    const lever = pushes('lever');
    expect(lever[lever.length - 1] / lever[0]).toBeGreaterThan(LEVER_GROWTH);
    lever.slice(1).forEach((value, i) => expect(value).toBeGreaterThan(lever[i]));
  });

  it('stays under the 8,000 N rating with the whole weight on one bent knee', () => {
    degrees(0, HIGH_DEG).forEach((deg) =>
      expect(kneePush(toRadians(deg), BODY_WEIGHT_N, 'linkage')).toBeLessThan(KNEE_RATING_N),
    );
    expect(kneePush(0, BODY_WEIGHT_N, 'linkage')).toBe(0);
  });

  it('keeps the linkage pins at the back of the knee', () => {
    degrees(0, 120).forEach((deg) => {
      const geometry = kneeLinkage(toRadians(deg));
      [geometry.rockerPivot, geometry.couplerPin, geometry.shinPin, geometry.rodPin].forEach(
        (pin) => {
          expect(pin[0]).toBe(0);
          expect(pin[2]).toBeLessThan(0);
          expect(distance(pin, KNEE_AXIS)).toBeLessThan(LINK_REACH_M);
        },
      );
    });
  });

  it('holds the stroke ends outside 0 to 120 degrees', () => {
    expect(kneeLinkage(-0.2).angle).toBe(0);
    expect(kneeLinkage(Math.PI).angle).toBe(KNEE_STROKE_RAD);
    expect(plainLever(Math.PI).actuatorLength).toBe(plainLever(KNEE_STROKE_RAD).actuatorLength);
  });

  it('turns motor torque into push through the screw', () => {
    expect(screwPush(1)).toBeCloseTo((2 * Math.PI * SCREW_EFFICIENCY) / SCREW_LEAD_M, 9);
    expect(Math.round(screwPush(1))).toBe(1005);
  });
});
