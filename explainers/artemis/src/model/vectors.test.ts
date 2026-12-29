import { describe, expect, it } from 'vitest';
import { cross, dot, normalised, scaled, slerp, sum } from './vectors';

describe('vectors', () => {
  it('multiplies, adds and scales', () => {
    expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
    expect(cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
    expect(sum([1, 0, 0], [0, 2, 0], [0, 0, 3])).toEqual([1, 2, 3]);
    expect(scaled([1, -2, 3], 2)).toEqual([2, -4, 6]);
    expect(Math.hypot(...normalised([3, 4, 12]))).toBeCloseTo(1, 12);
  });

  it('turns from one direction to another at an even pace', () => {
    const half = slerp([1, 0, 0], [0, 1, 0], 0.5);
    expect(half[0]).toBeCloseTo(Math.SQRT1_2, 9);
    expect(half[1]).toBeCloseTo(Math.SQRT1_2, 9);
    expect(slerp([1, 0, 0], [1, 0, 0], 0.3)).toEqual([1, 0, 0]);
  });
});
