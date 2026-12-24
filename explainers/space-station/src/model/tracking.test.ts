import { Euler, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { ScenePoint } from './frame';
import { wingAngles } from './tracking';

const SUNS: readonly ScenePoint[] = [
  [0, 1, 0],
  [0.68, 0.29, -0.68],
  [-0.5, -0.2, 0.7],
  [1, 0, 0],
];

describe('wing tracking', () => {
  it.each(SUNS)('faces the wing toward the Sun at %s %s %s', (...sun) => {
    const { alpha, beta } = wingAngles(sun);
    const normal = new Vector3(0, 1, 0)
      .applyEuler(new Euler(beta, 0, 0))
      .applyEuler(new Euler(0, 0, alpha));
    expect(normal.distanceTo(new Vector3(...sun).normalize())).toBeLessThan(1e-6);
  });
});
