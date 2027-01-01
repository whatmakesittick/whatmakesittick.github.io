import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { looksDown } from './ground';

function looking(at: readonly [number, number, number]): PerspectiveCamera {
  const camera = new PerspectiveCamera(60, 1.5);
  camera.lookAt(...at);
  camera.updateMatrixWorld();
  return camera;
}

describe('looksDown', () => {
  it('sees the grass when the lower edge of the picture meets the ground', () => {
    expect(looksDown(looking([10, 0, 0]))).toBe(true);
    expect(looksDown(looking([10, 4, 0]))).toBe(true);
  });

  it('sees no grass when it looks up the inside of the tornado', () => {
    expect(looksDown(looking([1, 10, 0]))).toBe(false);
  });
});
