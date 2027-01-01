import { describe, expect, it } from 'vitest';
import {
  AIR_MPA,
  FIRST_BUBBLES_M,
  FRAGMENTATION_M,
  frothAt,
  frothAtDepth,
  pressureAt,
  solubleWater,
} from './froth';
import { PIPE } from './pipe';

const FACTS = [
  [1.2, 27, 1970],
  [1, 50, 1350],
  [0.8, 67, 890],
  [0.7, 75, 710],
  [0.5, 85, 420],
  [0.3, 93, 190],
  [0.2, 96, 110],
  [0.1, 98, 52],
] as const;

describe('froth', () => {
  it('dissolves the water of the facts sheet', () => {
    expect(solubleWater(1)).toBeCloseTo(0.34, 9);
    expect(solubleWater(5)).toBeCloseTo(0.74, 9);
    expect(solubleWater(40)).toBeCloseTo(2.04, 9);
  });

  it.each(FACTS)('froths at %s MPa as the facts sheet says', (mpa, percent, density) => {
    const { share, densityKgM3 } = frothAt(mpa);
    expect(Math.abs(share * 100 - percent)).toBeLessThan(3);
    expect(Math.abs(densityKgM3 / density - 1)).toBeLessThan(0.12);
  });

  it('starts at the air above the vent and grows heavier all the way down', () => {
    expect(pressureAt(0)).toBe(AIR_MPA);
    for (let depth = 10; depth <= PIPE.endM; depth += 10) {
      expect(pressureAt(depth)).toBeGreaterThan(pressureAt(depth - 10));
      expect(frothAtDepth(depth).share).toBeLessThanOrEqual(frothAtDepth(depth - 10).share);
    }
    expect(pressureAt(PIPE.endM)).toBeCloseTo(31.8, 1);
    expect(pressureAt(1000)).toBeCloseTo(18.5, 1);
  });

  it('bubbles from about 350 metres and tears apart at about 295', () => {
    expect(FIRST_BUBBLES_M).toBeCloseTo(352, -1);
    expect(FRAGMENTATION_M).toBeCloseTo(295, -1);
    expect(pressureAt(FIRST_BUBBLES_M)).toBeGreaterThan(1.35);
    expect(pressureAt(FIRST_BUBBLES_M)).toBeLessThan(1.45);
    expect([FRAGMENTATION_M + 1, FRAGMENTATION_M].map((m) => frothAtDepth(m).torn)).toEqual([
      false,
      true,
    ]);
  });
});
