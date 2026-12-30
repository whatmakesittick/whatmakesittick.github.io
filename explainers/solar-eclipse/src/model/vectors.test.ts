import { describe, expect, it } from 'vitest';
import { cross, dot, minus, normalised, scaled, sum } from './vectors';

describe('vectors', () => {
  it('add, subtract and stretch', () => {
    expect(sum([1, 2, 3], [4, 5, 6], [1, 0, 0])).toEqual([6, 7, 9]);
    expect(minus([4, 5, 6], [1, 2, 3])).toEqual([3, 3, 3]);
    expect(scaled([1, -2, 3], 2)).toEqual([2, -4, 6]);
  });

  it('turn right-handed', () => {
    expect(cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
    expect(dot([1, 2, 3], [3, 2, 1])).toBe(10);
    expect(normalised([0, 3, 4])).toEqual([0, 0.6000000000000001, 0.8]);
  });
});
