import { describe, expect, it } from 'vitest';
import {
  COOLING_SHARE,
  DEEPENING_SHARE,
  GAUGE_E,
  NORMAL_DEPTH_M,
  NORMAL_SURFACE_C,
  SHOALING_SHARE,
  WARMING_SHARE,
  boxMean,
  meanOf,
} from './profiles';
import { SAMPLE_COUNT, sampleAt } from './scale';

const LAST = SAMPLE_COUNT - 1;

describe('profiles', () => {
  it('tilts the normal boundary from about 150 m in the west to under 50 m near the coast', () => {
    expect(NORMAL_DEPTH_M[0]).toBeGreaterThan(145);
    expect(NORMAL_DEPTH_M[0]).toBeLessThan(160);
    expect(sampleAt(NORMAL_DEPTH_M, GAUGE_E)).toBeCloseTo(58);
    expect(sampleAt(NORMAL_DEPTH_M, 265)).toBeLessThan(50);
    expect(sampleAt(NORMAL_DEPTH_M, 275)).toBeGreaterThan(28);
    NORMAL_DEPTH_M.slice(1).forEach((depth, index) => {
      expect(depth).toBeLessThanOrEqual(NORMAL_DEPTH_M[index]);
    });
  });

  it('keeps the west eight degrees warmer than the east in the mean', () => {
    expect(NORMAL_SURFACE_C[0] - NORMAL_SURFACE_C[LAST]).toBeCloseTo(8, 0);
    expect(boxMean(NORMAL_SURFACE_C)).toBeCloseTo(27.1, 0);
  });

  it('scales the changes to the gauge and to the thermometer box', () => {
    expect(sampleAt(DEEPENING_SHARE, GAUGE_E)).toBeCloseTo(1);
    expect(sampleAt(SHOALING_SHARE, GAUGE_E)).toBeCloseTo(1);
    expect(boxMean(WARMING_SHARE)).toBeCloseTo(1);
    expect(boxMean(COOLING_SHARE)).toBeCloseTo(1);
  });

  it('averages a list', () => {
    expect(meanOf([1, 2, 6])).toBe(3);
  });
});
