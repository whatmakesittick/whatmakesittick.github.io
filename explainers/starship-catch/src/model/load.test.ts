import { describe, expect, it } from 'vitest';
import { loadAt, loadPerPointMn, loadPerPointT, whales } from './load';

describe('load', () => {
  it('stays at zero until the arms take the weight', () => {
    expect(loadAt(57.9).share).toBe(0);
    expect(loadAt(57.9).highT).toBe(0);
  });

  it('shows the static estimate once each vehicle hangs', () => {
    expect(loadAt(60)).toEqual({ lowT: 100, highT: 175, share: 1 });
    expect(loadAt(105)).toEqual({ lowT: 43, highT: 66, share: 1 });
  });

  it('splits a booster mass over two catch points', () => {
    expect(loadPerPointT(270)).toBe(135);
    expect(loadPerPointMn(270)).toBeCloseTo(1.32, 2);
    expect(whales(300)).toBe(1);
  });
});
