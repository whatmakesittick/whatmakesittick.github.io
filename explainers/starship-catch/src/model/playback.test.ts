import { describe, expect, it } from 'vitest';
import { ORBIT, ORBIT_END_S } from './phases';
import { SPEED_RANGE, rate } from './playback';

describe('playback', () => {
  it('plays real time at the default speed and slows to a tenth', () => {
    expect(rate(SPEED_RANGE.default)).toBe(1);
    expect(SPEED_RANGE.min).toBe(0.1);
  });

  it('never slows the hours in orbit below the default speed', () => {
    expect(rate(0.25, ORBIT.start)).toBe(1);
    expect(rate(2, ORBIT.start)).toBe(2);
    expect(rate(0.25, ORBIT_END_S)).toBe(0.25);
  });
});
