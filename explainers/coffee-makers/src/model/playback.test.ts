import { describe, expect, it } from 'vitest';
import {
  CYCLE_UNITS,
  SPEED_RANGE,
  displayCycleSeconds,
  effectSeconds,
  speedFactor,
  unitsPerSecond,
  wrapUnits,
} from './playback';

describe('playback', () => {
  it('plays one brew in 40 seconds at the default speed', () => {
    expect(speedFactor(SPEED_RANGE.default)).toBe(1);
    expect(displayCycleSeconds(SPEED_RANGE.default)).toBe(40);
    expect(unitsPerSecond(SPEED_RANGE.default)).toBe(25);
  });

  it('halves or doubles the pace per speed step', () => {
    expect(displayCycleSeconds(SPEED_RANGE.min)).toBe(160);
    expect(displayCycleSeconds(SPEED_RANGE.max)).toBe(20);
  });

  it('wraps units into the cycle', () => {
    expect(wrapUnits(CYCLE_UNITS + 5)).toBe(5);
    expect(wrapUnits(-5)).toBe(CYCLE_UNITS - 5);
  });

  it('runs the effect clock 40 seconds per loop', () => {
    expect(effectSeconds(500)).toBeCloseTo(20);
    expect(effectSeconds(CYCLE_UNITS)).toBe(0);
  });
});
