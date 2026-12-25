import { describe, expect, it } from 'vitest';
import { LEVEL_CM_PER_LAYER_METRE, NORMAL_TRADE_MS, TRADE_RANGE, tiltForWind } from './wind';

const SHEET: readonly (readonly [speed: number, tiltM: number, levelM: number])[] = [
  [0, 0, 0],
  [1.5, 8, 0.03],
  [3, 32, 0.12],
  [4, 57, 0.22],
  [5, 89, 0.34],
  [6, 127, 0.49],
  [7, 173, 0.67],
];

describe('wind', () => {
  it('tilts the boundary and the sea level as in the facts sheet', () => {
    SHEET.forEach(([speed, tiltM, levelM]) => {
      const tilt = tiltForWind(speed);
      expect(Math.abs(tilt - tiltM)).toBeLessThan(1);
      expect(Math.abs((tilt * LEVEL_CM_PER_LAYER_METRE) / 100 - levelM)).toBeLessThan(0.01);
    });
  });

  it('covers the normal wind with the slider', () => {
    expect(NORMAL_TRADE_MS).toBeGreaterThan(TRADE_RANGE.min);
    expect(NORMAL_TRADE_MS).toBeLessThan(TRADE_RANGE.max);
  });
});
