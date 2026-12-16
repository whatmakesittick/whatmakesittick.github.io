import { describe, expect, it } from 'vitest';
import { cliffFace, heelShift } from './cliff';
import { G } from './constants';
import { WATER_Y, riverCentreZ, terrainHeightAt } from './layout';
import { MIN_CAMERA_CLEARANCE_M, cameraFloor, toKgf, toKmh } from './scale';

describe('scale', () => {
  it('converts units', () => {
    expect(toKmh(8)).toBeCloseTo(28.8, 9);
    expect(toKgf(30 * G)).toBeCloseTo(30, 9);
  });

  it('keeps the camera above the water and rides up over the cliff', () => {
    expect(cameraFloor(100, 0)).toBeCloseTo(WATER_Y + MIN_CAMERA_CLEARANCE_M, 9);
    expect(cameraFloor(100, -70)).toBeGreaterThan(140);
  });

  it('never folds the cliff face over itself', () => {
    for (let x = -60; x <= 320; x += 3) {
      for (let offset = -75; offset < -30; offset += 0.5) {
        const here = offset + heelShift(x) * cliffFace(offset);
        const next = offset + 0.5 + heelShift(x) * cliffFace(offset + 0.5);
        expect(next).toBeGreaterThan(here);
      }
    }
  });

  it('follows the buttresses of the cliff face', () => {
    for (let x = -60; x <= 320; x += 7) {
      for (let offset = -62; offset <= -41; offset += 3) {
        const centre = riverCentreZ(x) + offset;
        const faceZ = centre + heelShift(x) * cliffFace(offset);
        const rock = terrainHeightAt(x, centre);
        expect(cameraFloor(x, faceZ)).toBeGreaterThan(rock);
      }
    }
  });
});
