import { describe, expect, it } from 'vitest';
import { BOOSTER_ENGINE_SETS, boosterThrottlesAt, litCount, shipThrottlesAt } from './engines';

describe('engines', () => {
  it('lights 13, then 5, then 3 booster engines', () => {
    expect([-40, -23, -17, -5, 1].map((time) => litCount(boosterThrottlesAt(time)))).toEqual([
      0, 13, 5, 3, 0,
    ]);
  });

  it('keeps the centre three and two opposite middle engines for the five', () => {
    expect(BOOSTER_ENGINE_SETS.five).toEqual([0, 1, 2, 3, 8]);
    const throttles = boosterThrottlesAt(-17);
    BOOSTER_ENGINE_SETS.five.forEach((index) => expect(throttles[index]).toBe(1));
  });

  it('flips the ship on three, moves in on two and hovers on one', () => {
    expect([-25, -12, -5, -0.5, 1].map((time) => litCount(shipThrottlesAt(time)))).toEqual([
      0, 3, 2, 1, 0,
    ]);
  });

  it('ramps each engine instead of switching it', () => {
    const rising = boosterThrottlesAt(-25.9)[0];
    expect(rising).toBeGreaterThan(0);
    expect(rising).toBeLessThan(1);
  });
});
