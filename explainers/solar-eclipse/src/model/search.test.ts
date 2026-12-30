import { describe, expect, it } from 'vitest';
import { halve } from './search';

describe('halve', () => {
  it('finds where a condition stops to hold, from either side', () => {
    expect(halve((value) => value < 3.7, 0, 10)).toBeCloseTo(3.7, 6);
    expect(halve((value) => value > 3.7, 10, 0)).toBeCloseTo(3.7, 6);
  });
});
