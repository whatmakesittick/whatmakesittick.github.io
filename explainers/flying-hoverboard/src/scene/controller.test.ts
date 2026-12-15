import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cameraFloor } from '../model';
import { liftAboveFloor } from './controller';

describe('camera guard', () => {
  it('lifts a camera that dips into the cliff and leaves one above it', () => {
    const inCliff = new Vector3(100, 5, -60);
    expect(liftAboveFloor(inCliff)).toBe(true);
    expect(inCliff.y).toBeCloseTo(cameraFloor(100, -60), 5);
    const above = new Vector3(100, 20, 0);
    expect(liftAboveFloor(above)).toBe(false);
    expect(above.y).toBe(20);
  });
});
