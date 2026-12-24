import { describe, expect, it } from 'vitest';
import { REPAIR_KNOTS } from '../../../model/repair';
import { BETWEEN_WALKS, WHEN, during, turnOf } from './when';

describe('the times of the plans', () => {
  it('come from the knots of the repair', () => {
    expect(WHEN.old.slide).toEqual([REPAIR_KNOTS.oldSlide[0][0], REPAIR_KNOTS.oldSlide[1][0]]);
    expect(WHEN.bolts.on).toEqual([REPAIR_KNOTS.boltsOn[2][0], REPAIR_KNOTS.boltsOn[3][0]]);
  });

  it('have the swap of the modules while nobody is outside', () => {
    expect(BETWEEN_WALKS).toBeGreaterThan(WHEN.firstWalk.leave[1]);
    expect(BETWEEN_WALKS).toBeLessThan(WHEN.secondWalk.come[0]);
  });

  it('share a span into equal turns without a gap', () => {
    const whole = [10, 18] as const;
    expect(during(whole, 0.25)).toBe(12);
    expect(turnOf(whole, 0, 4)).toEqual([10, 12]);
    expect(turnOf(whole, 3, 4)[1]).toBe(18);
  });
});
