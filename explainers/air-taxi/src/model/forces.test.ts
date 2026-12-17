import { describe, expect, it } from 'vitest';
import { CRUISE_DRAG_SHARE, WING_FULL_KT, propellerPush, wingShareAt } from './forces';

describe('air taxi forces', () => {
  it('grows the wing share with the square of the speed up to the whole weight', () => {
    expect(wingShareAt(0)).toBe(0);
    expect(wingShareAt(WING_FULL_KT / 2)).toBeCloseTo(0.25, 5);
    expect(wingShareAt(WING_FULL_KT * 1.5)).toBe(1);
  });

  it('pushes nothing forward in hover with the pods straight up', () => {
    expect(propellerPush(1, 90).forward).toBeCloseTo(0, 5);
  });

  it('pushes only against drag once the wing carries the weight', () => {
    expect(propellerPush(0, 0)).toEqual({
      up: 0,
      forward: CRUISE_DRAG_SHARE,
      total: CRUISE_DRAG_SHARE,
    });
  });

  it('pushes up and forward equally at 45 degrees', () => {
    const push = propellerPush(0.6, 45);
    expect(push.forward).toBeCloseTo(push.up, 5);
  });
});
