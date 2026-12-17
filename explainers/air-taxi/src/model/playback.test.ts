import { describe, expect, it } from 'vitest';
import { clockAt } from './motion';
import { SPEED_RANGE, clockParts, rate } from './playback';

describe('playback', () => {
  it('plays at the chosen speed', () => {
    expect(rate(SPEED_RANGE.default)).toBe(1);
    expect(rate(SPEED_RANGE.max)).toBe(2);
  });

  it('reads 10:00 at touchdown and 0:00 at lift-off', () => {
    expect(clockParts(clockAt(164))).toEqual({ minutes: 10, seconds: 0 });
    expect(clockParts(clockAt(6))).toEqual({ minutes: 0, seconds: 0 });
    expect(clockParts(clockAt(60))).toEqual({ minutes: 0, seconds: 54 });
  });
});
