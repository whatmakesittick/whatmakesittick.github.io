import { describe, expect, it } from 'vitest';
import { MOMENTS } from './phases';
import { momentAt, rate, realMillisecondsPerSecond } from './playback';

describe('fusion reactor playback', () => {
  it('plays one unit a second at full speed', () => {
    expect(rate(1)).toBe(1);
    expect(rate(0.25)).toBe(0.25);
  });

  it('says how much real time passes in a second on screen', () => {
    expect(realMillisecondsPerSecond(22, 'disruption', 0.5)).toBeCloseTo(500);
    expect(realMillisecondsPerSecond(31, 'disruption', 0.5)).toBeCloseTo(2.5);
    expect(realMillisecondsPerSecond(33.5, 'disruption', 0.5)).toBeCloseTo(0.5);
    expect(realMillisecondsPerSecond(35, 'disruption', 1)).toBeCloseTo(2);
    expect(realMillisecondsPerSecond(32, 'clean', 1)).toBeCloseTo(4000 / 3);
  });

  it('names a moment within a scrubber step, and a collapse only in a disruption', () => {
    expect(momentAt(MOMENTS.linesWound + 0.05, 'clean')).toBe('linesWound');
    expect(momentAt(MOMENTS.linesWound + 0.1, 'clean')).toBeUndefined();
    expect(momentAt(MOMENTS.wallTouch, 'disruption')).toBe('wallTouch');
    expect(momentAt(MOMENTS.wallTouch, 'clean')).toBeUndefined();
  });
});
