import { describe, expect, it } from 'vitest';
import { seededRandom } from './random';

const DRAWS = 2000;

function draws(seed: number, count: number): number[] {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => random());
}

describe('seeded random numbers', () => {
  it('repeats the same sequence for a seed and changes it with the seed', () => {
    expect(draws(7, 5)).toEqual(draws(7, 5));
    expect(draws(7, 5)).not.toEqual(draws(8, 5));
  });

  it('keeps the sequence that the scenes are built on', () => {
    expect(draws(1, 3)).toEqual([0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
  });

  it('spreads evenly between 0 and 1', () => {
    const values = draws(42, DRAWS);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    expect(values.reduce((sum, value) => sum + value, 0) / DRAWS).toBeCloseTo(0.5, 1);
  });
});
