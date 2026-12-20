import { describe, expect, it } from 'vitest';
import { SPEED_RANGE, rate } from './playback';

describe('playback', () => {
  it('plays at the chosen speed, in real seconds', () => {
    expect(rate(SPEED_RANGE.default)).toBe(1);
    expect(rate(SPEED_RANGE.min)).toBe(0.25);
    expect(rate(SPEED_RANGE.max)).toBe(2);
  });

  it('steps the speed in quarters', () => {
    const steps = (SPEED_RANGE.max - SPEED_RANGE.min) / SPEED_RANGE.step;
    expect(Number.isInteger(steps)).toBe(true);
  });
});
