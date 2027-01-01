import { describe, expect, it } from 'vitest';
import { airAt, thinnerAt } from './air';

const LOWEST_KM = 75;
const HIGHEST_KM = 500;

describe('the air above Churchill', () => {
  it.each([
    [100, 5.5e-7],
    [150, 1.4e-9],
    [250, 2.7e-11],
    [400, 5.2e-13],
  ])('weighs at %s km what the facts sheet says', (km, kilograms) => {
    const ratio = (airAt(km).gramsPerCm3 * 1000) / kilograms;
    expect(Math.abs(ratio - 1)).toBeLessThan(0.1);
  });

  it('gets thinner all the way up', () => {
    for (let km = LOWEST_KM; km < HIGHEST_KM; km += 1) {
      expect(thinnerAt(km + 1)).toBeGreaterThan(thinnerAt(km));
    }
    expect(thinnerAt(100) / 2.2e6).toBeCloseTo(1, 1);
  });

  it('turns from nitrogen to single oxygen atoms on the way up', () => {
    const [low, high] = [airAt(110), airAt(300)];
    expect(low.nitrogen).toBeGreaterThan(low.oxygen);
    expect(high.oxygen).toBeGreaterThan(high.nitrogen);
  });
});
