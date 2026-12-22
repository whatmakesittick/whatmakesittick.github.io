import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import {
  HALF_TRAVEL_M,
  MAGNET,
  NEAR_MAGNET_ANGLES,
  WALL_RADIUS,
  cylinderPoint,
  ringPoint,
  sectionPoint,
  toroidalAngle,
} from './geometry';

describe('geometry', () => {
  it('runs phi from +Z towards +X', () => {
    const [x, y, z] = cylinderPoint(2, 1, toRadians(90));
    expect(x).toBeCloseTo(2);
    expect(y).toBe(1);
    expect(z).toBeCloseTo(0);
    expect(toroidalAngle([-1, 0, 0])).toBeCloseTo(toRadians(270));
  });

  it('puts nine magnets in a half and none on the split plane', () => {
    expect(NEAR_MAGNET_ANGLES).toHaveLength(9);
    NEAR_MAGNET_ANGLES.forEach((phi) => expect(Math.sin(phi)).toBeGreaterThan(0.1));
  });

  it('has the published plasma edge inside the wall', () => {
    expect(sectionPoint(1, 0).radius).toBeCloseTo(2.42);
    expect(sectionPoint(1, Math.PI).radius).toBeCloseTo(1.28);
    expect(sectionPoint(1, Math.PI / 2).y).toBeCloseTo(1.12, 2);
    expect(sectionPoint(1, 0).radius).toBeLessThan(WALL_RADIUS[1]);
    expect(sectionPoint(1, Math.PI).radius).toBeGreaterThan(WALL_RADIUS[0]);
  });

  it('clears the plasma ring by ten centimetres when a half is out', () => {
    const nearest = Math.hypot(HALF_TRAVEL_M, MAGNET.innerLeg[0]);
    expect(nearest - sectionPoint(1, 0).radius).toBeGreaterThan(0.1);
  });

  it('puts the outer midplane at theta 0', () => {
    expect(ringPoint(1, 0, 0)[2]).toBeCloseTo(2.42);
    expect(ringPoint(1, Math.PI / 2, 0)[1]).toBeGreaterThan(1);
  });
});
