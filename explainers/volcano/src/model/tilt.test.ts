import { describe, expect, it } from 'vitest';
import { MOMENTS, PAUSE_START, minutesAt, minutesOfDay } from './clock';
import { LEVEL_URAD, LOWEST_URAD, fillAt, tiltAt } from './tilt';

describe('tilt', () => {
  it('climbs back 31 microradians in the pause, with the real dip on day 17', () => {
    expect(tiltAt(PAUSE_START)).toBe(0);
    expect(tiltAt(minutesOfDay(5))).toBe(12);
    expect(tiltAt(minutesOfDay(17))).toBeLessThan(tiltAt(minutesOfDay(16)));
    expect(tiltAt(MOMENTS.start)).toBe(LEVEL_URAD);
  });

  it('loses 33.5 in the fountain and turns upward when it stops', () => {
    expect(tiltAt(MOMENTS.start) - tiltAt(MOMENTS.out)).toBeCloseTo(33.5, 6);
    expect(tiltAt(minutesAt(100))).toBeGreaterThan(tiltAt(MOMENTS.out));
  });

  it('only sinks while the lava flies', () => {
    for (let minute = 1; minute <= MOMENTS.out; minute += 1) {
      expect(tiltAt(minute)).toBeLessThanOrEqual(tiltAt(minute - 1));
    }
  });

  it('fills the reservoir from empty to full', () => {
    expect(fillAt(MOMENTS.out)).toBe(0);
    expect(fillAt(MOMENTS.start)).toBe(1);
    expect(LOWEST_URAD).toBe(-2.5);
  });
});
