import { describe, expect, it } from 'vitest';
import { counterclockwiseAt, kmhOf, msOf, planDistance, towardsBearing } from './scale';

describe('scale', () => {
  it('turns metres per second into kilometres per hour and back', () => {
    expect(kmhOf(62)).toBeCloseTo(223.2, 6);
    expect(msOf(kmhOf(17))).toBeCloseTo(17, 9);
  });

  it('has north away from the viewer and east on the right', () => {
    const [x, z] = towardsBearing(90);
    expect([x, z].map((value) => Math.round(value * 1e6) / 1e6 + 0)).toEqual([1, 0]);
    expect(towardsBearing(0)).toEqual([0, -1]);
    expect(planDistance([0, 0], [3, 4])).toBe(5);
  });

  it('turns counter-clockwise seen from above: east of the middle the air goes north', () => {
    const [, north] = counterclockwiseAt([10, 0], [0, 0]);
    const [west] = counterclockwiseAt([0, -10], [0, 0]);
    expect(north).toBe(-1);
    expect(west).toBe(-1);
  });
});
