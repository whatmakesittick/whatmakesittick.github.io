import { describe, expect, it } from 'vitest';
import { dripFlowGps, fullPotSeconds } from './dripPower';

describe('dripPower', () => {
  it('pumps 3.18 g/s and fills the pot in 392 s at 1000 W', () => {
    expect(dripFlowGps(1000)).toBeCloseTo(3.185, 2);
    expect(Math.round(fullPotSeconds(1000))).toBe(392);
  });

  it('is faster at 1475 W', () => {
    expect(dripFlowGps(1475)).toBeCloseTo(4.7, 1);
    expect(Math.round(fullPotSeconds(1475))).toBe(266);
  });

  it('gives 2.9 g/s at 900 W', () => {
    expect(dripFlowGps(900)).toBeCloseTo(2.9, 1);
  });
});
