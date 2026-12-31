import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CameraPose } from '@core/scene/frameBox';
import { CameraGlide } from './cameraGlide';

function pose(position: readonly number[], target: readonly number[] = [0, 0, 0]): CameraPose {
  return { position: new Vector3(...position), target: new Vector3(...target) };
}

const HERE = pose([0, 10, 200], [0, 4, 0]);
const THERE = pose([-30, 0, 20]);

describe('the glide of the camera', () => {
  it('starts where the camera is and ends at the goal', () => {
    const glide = new CameraGlide(HERE, THERE, 1);
    const start = glide.towards(THERE, 0);
    expect(start.position.distanceTo(HERE.position)).toBeLessThan(1e-6);
    expect(start.target.distanceTo(HERE.target)).toBeLessThan(1e-6);
    expect(glide.arrived).toBe(false);
    expect(glide.towards(THERE, 1)).toBe(THERE);
    expect(glide.arrived).toBe(true);
  });

  it('comes closer with every step', () => {
    const glide = new CameraGlide(HERE, THERE, 1);
    let last = Infinity;
    for (let step = 0; step < 10; step += 1) {
      const { position, target } = glide.towards(THERE, 0.09);
      const distance = position.distanceTo(target);
      expect(distance).toBeLessThan(last);
      last = distance;
    }
  });

  it('meets a goal that moves on the way', () => {
    const glide = new CameraGlide(HERE, THERE, 1);
    glide.towards(THERE, 0.5);
    const moved = pose([-30, 40, 20], [0, 40, 0]);
    const almost = glide.towards(moved, 0.49);
    expect(almost.position.distanceTo(moved.position)).toBeLessThan(0.1);
    expect(glide.towards(moved, 0.02)).toBe(moved);
  });

  it('turns the short way round', () => {
    const glide = new CameraGlide(pose([-1, 0, -10]), pose([1, 0, -10]), 1);
    const { position } = glide.towards(pose([1, 0, -10]), 0.5);
    expect(position.z).toBeLessThan(-9);
  });
});
