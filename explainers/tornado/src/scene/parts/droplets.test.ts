import { describe, expect, it } from 'vitest';
import { RIDE_TOTAL_S } from '../../model';
import { mistAt, wetnessAt } from './droplets';

describe('wetnessAt', () => {
  it('wets the lens on the way through the wall and leaves it dry for the rest', () => {
    expect(wetnessAt(null)).toBe(0);
    expect(wetnessAt(2)).toBe(0);
    expect(wetnessAt(6.5)).toBe(1);
    expect(wetnessAt(RIDE_TOTAL_S)).toBe(0);
  });
});

describe('mistAt', () => {
  it('veils the way through the wall and the way out at the top, and nothing else', () => {
    const shares = [null, 3, 6.2, 7.5, 9.5, 11].map((ride) => mistAt(ride).share);
    expect(shares).toEqual([0, 0, 1, 0, 1, 0]);
  });
});
