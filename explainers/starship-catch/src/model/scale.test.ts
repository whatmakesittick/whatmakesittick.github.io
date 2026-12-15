import { describe, expect, it } from 'vitest';
import {
  MAX_POLAR_ANGLE,
  MIN_CAMERA_HEIGHT_M,
  cameraPolarLimit,
  fromKmh,
  metres,
  toKmh,
} from './scale';

function cameraHeight(targetHeight: number, distance: number): number {
  return targetHeight + distance * Math.cos(cameraPolarLimit(targetHeight, distance));
}

describe('scale', () => {
  it('draws one world unit as one metre', () => {
    expect(metres(72.3)).toBe(72.3);
  });

  it('converts speeds both ways', () => {
    expect(toKmh(fromKmh(4368))).toBeCloseTo(4368, 9);
  });

  it('lets the camera orbit under a vehicle high above the ground', () => {
    expect(cameraPolarLimit(1700, 300)).toBe(MAX_POLAR_ANGLE);
  });

  it('never puts the camera below the ground near the site', () => {
    [
      [76, 300],
      [90, 2500],
      [2, 40],
      [500, 3000],
    ].forEach(([target, distance]) =>
      expect(cameraHeight(target, distance)).toBeGreaterThanOrEqual(MIN_CAMERA_HEIGHT_M - 1e-9),
    );
  });
});
