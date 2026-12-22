import { describe, expect, it } from 'vitest';
import { STEPS_PER_LAP, followPair } from './pairPath';
import { TWIST_AT_FULL_POWER, TWIST_SLIDER, fieldTwist } from './twist';

const LIMIT_TWIST = 0.159;

describe('followPair', () => {
  it('loses the pair in a plain ring', () => {
    const { outcome, laps } = followPair(0);
    expect(outcome).toBe('lost');
    expect(laps).toBeCloseTo(1.6, 1);
  });

  it('parts the pair up and down before it moves outward as far', () => {
    const { centres } = followPair(0);
    const start = centres[0];
    const early = centres.slice(1, STEPS_PER_LAP);
    early.forEach(({ outward, up }) => {
      const apart = up - start.up;
      expect(apart).toBeGreaterThan(0);
      expect(apart).toBeGreaterThan(outward - start.outward);
    });
  });

  it('then pushes it outward to the wall', () => {
    const { centres } = followPair(0);
    const hit = centres[centres.length - 1];
    expect(hit.outward).toBeGreaterThan(hit.up);
    expect(Math.hypot(hit.outward, hit.up)).toBeGreaterThanOrEqual(1);
  });

  it('holds the pair at the twist of the full-power shot', () => {
    const { outcome, centres } = followPair(TWIST_AT_FULL_POWER);
    expect(outcome).toBe('held');
    centres.forEach(({ outward, up }) => expect(Math.hypot(outward, up)).toBeLessThan(0.75));
  });

  it('has one limit between lost and held', () => {
    expect(followPair(LIMIT_TWIST - 0.01).outcome).toBe('lost');
    expect(followPair(LIMIT_TWIST + 0.01).outcome).toBe('held');
  });

  it('buckles the ring at the top end of the slider', () => {
    const { outcome, laps } = followPair(fieldTwist(TWIST_SLIDER.max));
    expect(outcome).toBe('kink');
    expect(laps).toBeLessThan(3);
  });

  it('goes from lost to held to kink along the slider', () => {
    const outcomes = Array.from({ length: 101 }, (_, i) => followPair(fieldTwist(i / 100)));
    const runs = outcomes
      .map(({ outcome }) => outcome)
      .filter((outcome, i, all) => outcome !== all[i - 1]);
    expect(runs).toEqual(['lost', 'held', 'kink']);
    outcomes
      .filter(({ outcome }) => outcome === 'kink')
      .forEach(({ laps }) => expect(laps).toBeLessThan(3));
  });
});
