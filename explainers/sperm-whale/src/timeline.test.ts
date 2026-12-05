import { beforeAll, describe, expect, it } from 'vitest';
import { initTestLocale } from './ui/testing';
import { describePhase, describeSpeed, formatPhase, formatSpeed, WHALE_TIMELINE } from './timeline';

describe('timeline', () => {
  beforeAll(() => initTestLocale());

  it('shows the real cycle clock', () => {
    expect(formatPhase(0)).toBe('0:00');
    expect(formatPhase(500)).not.toBe(formatPhase(100));
    expect(describePhase(200)).toContain('Going down');
  });

  it('scales the speed and the whole-dive time', () => {
    expect(formatSpeed(3)).toBe('1x');
    expect(formatSpeed(1)).toBe('0.25x');
    expect(describeSpeed(3)).toContain('2.5');
  });

  it('runs a whole cycle in 150 s at the default speed', () => {
    expect(WHALE_TIMELINE.rate(3) * 150).toBeCloseTo(1000);
  });
});
