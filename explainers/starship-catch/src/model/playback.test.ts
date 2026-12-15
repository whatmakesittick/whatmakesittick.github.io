import { describe, expect, it } from 'vitest';
import { SPEED_RANGE, rate } from './playback';

describe('playback', () => {
  it('plays real time at the default speed and slows to a tenth', () => {
    expect(rate(SPEED_RANGE.default)).toBe(1);
    expect(SPEED_RANGE.min).toBe(0.1);
  });
});
