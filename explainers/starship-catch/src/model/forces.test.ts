import { describe, expect, it } from 'vitest';
import { G } from './constants';
import { forcesAt } from './forces';
import { SHIP_CATCH_S } from './phases';
import { SHIP_SIDE_STEP, shipDecelAt } from './ship';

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

  it('counts only the part of the weight along the slanted path of the ship', () => {
    const time = (SHIP_SIDE_STEP.start + SHIP_SIDE_STEP.end) / 2;
    const { air, engines } = forcesAt(SHIP_CATCH_S + time);
    const alongPath = (shipDecelAt(time) + G * Math.cos(SHIP_SIDE_STEP.max)) / G;
    expect(air + engines).toBeCloseTo(alongPath, 9);
  });

  it('balances the belly flop on the air', () => {
    expect(forcesAt(75).air).toBeCloseTo(1, 9);
  });
});
