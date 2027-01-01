import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraGlide } from './cameraGlide';
import type { GlidePose } from './cameraGlide';

function pose(
  position: readonly number[],
  target: readonly number[] = [0, 0, 0],
  zoom = 1,
): GlidePose {
  return { position: new Vector3(...position), target: new Vector3(...target), zoom };
}

const HERE = pose([0, 10, 200], [0, 4, 0], 3);
const THERE = pose([-30, 0, 20]);

describe('the glide of the camera', () => {
  it('starts where the camera is and ends at the goal', () => {
    const glide = new CameraGlide(HERE, THERE, 1);
    const start = glide.towards(THERE, 0);
    expect(start.position.distanceTo(HERE.position)).toBeLessThan(1e-6);
    expect(start.target.distanceTo(HERE.target)).toBeLessThan(1e-6);
    expect(start.zoom).toBeCloseTo(HERE.zoom);
    expect(glide.arrived).toBe(false);
    expect(glide.towards(THERE, 1)).toBe(THERE);
    expect(glide.arrived).toBe(true);
  });

  it('meets a goal that moves on the way', () => {
    const glide = new CameraGlide(HERE, THERE, 1);
    glide.towards(THERE, 0.5);
    const moved = pose([-30, 40, 20], [0, 40, 0]);
    const almost = glide.towards(moved, 0.49);
    expect(almost.position.distanceTo(moved.position)).toBeLessThan(0.1);
    expect(glide.towards(moved, 0.02)).toBe(moved);
  });

  it('turns the head without moving the feet', () => {
    const from = pose([0, 7, 0], [0, 107, -20]);
    const to = pose([0, 7, 0], [100, 7, 0]);
    const glide = new CameraGlide(from, to, 1, 'position');
    for (let step = 1; step < 10; step += 1) {
      const { position, target } = glide.towards(to, 0.1);
      expect(position.distanceTo(from.position)).toBeLessThan(1e-9);
      expect(target.distanceTo(position)).toBeGreaterThan(99);
    }
  });
});
