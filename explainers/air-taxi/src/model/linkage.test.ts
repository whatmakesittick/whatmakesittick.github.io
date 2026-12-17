import { describe, expect, it } from 'vitest';
import {
  CRUISE_HUB,
  HOVER_HUB,
  LINKAGE_ARMS,
  NACELLE_FRONT_FROM_JOINT_M,
  NACELLE_NOSE_RADIUS_M,
  linkagePose,
} from './linkage';

const STEP_DEG = 0.5;
const MAX_STEP_M = 0.02;
const PATENT_MID: readonly [number, number] = [0.62, 0.1];

describe('linkagePose', () => {
  it('starts flush in cruise, passes the patent mid pose and ends raised in hover', () => {
    const cruise = linkagePose(0).hub;
    const mid = linkagePose(45).hub;
    const hover = linkagePose(90).hub;
    expect(cruise[0]).toBeCloseTo(CRUISE_HUB[0], 2);
    expect(cruise[1]).toBeCloseTo(CRUISE_HUB[1], 2);
    expect(mid[0]).toBeCloseTo(PATENT_MID[0], 2);
    expect(mid[1]).toBeCloseTo(PATENT_MID[1], 2);
    expect(hover[0]).toBeCloseTo(HOVER_HUB[0], 2);
    expect(hover[1]).toBeCloseTo(HOVER_HUB[1], 2);
  });

  it('moves smoothly with both arms at their lengths at every half degree', () => {
    let previous = linkagePose(0).hub;
    for (let tilt = STEP_DEG; tilt <= 90; tilt += STEP_DEG) {
      const pose = linkagePose(tilt);
      expect(Math.hypot(pose.hub[0] - previous[0], pose.hub[1] - previous[1])).toBeLessThan(
        MAX_STEP_M,
      );
      LINKAGE_ARMS.forEach((arm, i) => {
        const length = Math.hypot(pose.pins[i][0] - arm.ground[0], pose.pins[i][1] - arm.ground[1]);
        expect(length).toBeCloseTo(arm.length, 6);
      });
      previous = pose.hub;
    }
  });

  it('moves the disc forward first, as in the patent', () => {
    expect(linkagePose(60).hub[0]).toBeGreaterThan(linkagePose(0).hub[0] + 0.2);
  });

  it('keeps both ground pivots and the cruise pins inside the nacelle nose', () => {
    const cruise = linkagePose(0);
    LINKAGE_ARMS.forEach((arm, i) => {
      expect(arm.ground[0]).toBeLessThanOrEqual(NACELLE_FRONT_FROM_JOINT_M);
      expect(Math.abs(arm.ground[1])).toBeLessThan(NACELLE_NOSE_RADIUS_M);
      expect(cruise.pins[i][0]).toBeLessThan(NACELLE_FRONT_FROM_JOINT_M);
      expect(Math.abs(cruise.pins[i][1])).toBeLessThan(NACELLE_NOSE_RADIUS_M);
    });
  });
});
