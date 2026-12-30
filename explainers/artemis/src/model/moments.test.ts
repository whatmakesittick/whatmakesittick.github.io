import { describe, expect, it } from 'vitest';
import { MOMENT_IDS } from '../ids';
import { DAY, HOUR, MINUTE, MOMENTS, PUSH_MIDDLE } from './moments';

describe('moments', () => {
  it('come in the order of their ids', () => {
    const times = MOMENT_IDS.map((id) => MOMENTS[id]);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
  });

  it('match the flown times', () => {
    expect(MOMENTS.push).toBe(DAY + HOUR + 14 * MINUTE);
    expect(MOMENTS.splash).toBe(9 * DAY + HOUR + 32 * MINUTE + 15);
    expect(MOMENTS.mains - MOMENTS.air).toBe(687);
    expect(PUSH_MIDDLE).toBe(91_015);
  });
});
