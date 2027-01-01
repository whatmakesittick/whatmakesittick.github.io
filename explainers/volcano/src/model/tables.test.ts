import { describe, expect, it } from 'vitest';
import { areaUnder, inverse, valueAt } from './tables';
import type { Knots } from './tables';

const ROAD: Knots = [
  [0, 10],
  [10, 30],
  [20, 30],
  [40, 0],
];

describe('tables', () => {
  it('reads straight lines and holds both ends', () => {
    expect([-5, 0, 5, 15, 30, 99].map((x) => valueAt(ROAD, x))).toEqual([10, 10, 20, 30, 15, 0]);
  });

  it('turns a rising table round', () => {
    const rising = ROAD.slice(0, 2);
    expect(valueAt(inverse(rising), valueAt(rising, 3))).toBeCloseTo(3, 9);
  });

  it('adds up the area to any place', () => {
    expect(areaUnder(ROAD, -1)).toBe(0);
    expect(areaUnder(ROAD, 5)).toBe(75);
    expect(areaUnder(ROAD, 15)).toBe(350);
    expect(areaUnder(ROAD, 100)).toBe(800);
  });
});
