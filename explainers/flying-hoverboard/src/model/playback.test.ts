import { describe, expect, it } from 'vitest';
import { SPEED_RANGE, rate } from './playback';

describe('playback', () => {
  it('plays real seconds at 1x', () => {
    expect(rate(SPEED_RANGE.default)).toBe(1);
    expect(rate(SPEED_RANGE.max)).toBe(2);
    expect(SPEED_RANGE.min).toBe(0.25);
  });
});
