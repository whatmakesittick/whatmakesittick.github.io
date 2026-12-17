import { describe, expect, it } from 'vitest';
import { MAX_THRUST_MN } from './constants';
import { thrustAt } from './thrust';

describe('thrust', () => {
  it('adds face, friction and cutting at the deepest point', () => {
    const thrust = thrustAt(1013.4, 6000, 40, true, 1);
    expect(thrust.faceMn).toBeCloseTo(188.8, 1);
    expect(thrust.frictionMn).toBeCloseTo(27.3, 1);
    expect(thrust.totalMn).toBeCloseTo(222.0, 1);
    expect(thrust.totalMn).toBeLessThan(MAX_THRUST_MN);
  });

  it('holds only the face while the machine stands', () => {
    expect(thrustAt(1013.4, 5998, 0, false, 1).totalMn).toBeCloseTo(188.8, 1);
  });
});
