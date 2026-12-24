import { describe, expect, it } from 'vitest';
import { MOMENT_IDS } from '../ids';
import { MOMENTS, timingOf } from './phases';
import { momentAt, rate, realMillisecondsPerSecond } from './playback';

const TIMING = timingOf({ fuse: 5.5, packing: 'ball' });

describe('firework playback', () => {
  it('plays one unit a second at the normal speed', () => {
    expect(rate(1)).toBe(1);
    expect(rate(0.75)).toBe(0.75);
  });

  it('says how much real time passes in a second on screen', () => {
    expect(realMillisecondsPerSecond(3, TIMING, 1)).toBeNull();
    expect(realMillisecondsPerSecond(8, TIMING, 1)).toBeCloseTo(4.375);
    expect(realMillisecondsPerSecond(8, TIMING, 0.75)).toBeCloseTo(3.28);
    expect(realMillisecondsPerSecond(15, TIMING, 1)).toBeCloseTo(782.1, 0);
    expect(realMillisecondsPerSecond(20, TIMING, 1)).toBeCloseTo(4);
    expect(realMillisecondsPerSecond(23, TIMING, 1)).toBeCloseTo(217, 0);
  });

  it('names a moment within one scrubber step', () => {
    MOMENT_IDS.forEach((id) => expect(momentAt(MOMENTS[id])).toBe(id));
    expect(momentAt(MOMENTS.ballOpen + 0.05)).toBe('ballOpen');
    expect(momentAt(MOMENTS.ballOpen + 0.1)).toBeUndefined();
  });
});
