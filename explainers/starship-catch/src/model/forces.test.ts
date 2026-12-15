import { describe, expect, it } from 'vitest';
import { forcesAt } from './forces';

describe('forces', () => {
  it('lets the air alone brake the falling booster', () => {
    const falling = forcesAt(15);
    expect(falling.engines).toBe(0);
    expect(falling.air).toBeGreaterThan(2);
  });

  it('puts most of the braking on the engines in the burn', () => {
    const burning = forcesAt(36);
    expect(burning.engines).toBeGreaterThan(burning.air);
  });

  it('shares the hanging weight between the two arms', () => {
    [60, 105].forEach((phase) => expect(forcesAt(phase).arms * 2).toBe(forcesAt(phase).weight));
  });

  it('balances the belly flop on the air', () => {
    expect(forcesAt(75).air).toBeCloseTo(1, 9);
  });
});
