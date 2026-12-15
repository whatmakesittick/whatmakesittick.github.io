import { describe, expect, it } from 'vitest';
import { thrustMn, thrustToWeight } from './thrust';

describe('thrust', () => {
  it('adds up sea-level Raptors', () => {
    expect(thrustMn(13)).toBeCloseTo(31.9, 1);
    expect(thrustMn(3)).toBeCloseTo(7.35, 2);
  });

  it('shows that even three engines push more than twice the weight', () => {
    const { low, high } = thrustToWeight(3);
    expect(low).toBeCloseTo(2.18, 2);
    expect(high).toBeCloseTo(3.75, 2);
  });
});
