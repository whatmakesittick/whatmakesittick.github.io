import { describe, expect, it } from 'vitest';
import { RIDE_TOTAL_S } from '../../model';
import { wetnessAt } from './droplets';

describe('wetnessAt', () => {
  it('wets the lens on the way through the wall and leaves it dry for the rest', () => {
    expect(wetnessAt(null)).toBe(0);
    expect(wetnessAt(2)).toBe(0);
    expect(wetnessAt(6.5)).toBe(1);
    expect(wetnessAt(RIDE_TOTAL_S)).toBe(0);
  });
});
