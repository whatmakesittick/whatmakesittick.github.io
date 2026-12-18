import { describe, expect, it } from 'vitest';
import { INBOARD_NACELLE, TIP_POD, WING } from '../../../model/layout';
import { CRUISE_HUB, NACELLE_FRONT_FROM_JOINT_M } from '../../../model/linkage';
import { TIP_SHAPE } from './constants';
import { cowlBack, mouthFront, nacelleRadius, podProfile, podRadius } from './profiles';

describe('pod and nacelle outlines', () => {
  it('keeps the slim tip pod inside its model radius and close against the wing tip', () => {
    podProfile(TIP_POD, TIP_SHAPE, 60).forEach(([, radius]) =>
      expect(radius).toBeLessThanOrEqual(TIP_POD.radius + 1e-9),
    );
    const gap = TIP_POD.hinge[2] - podRadius(0, TIP_POD, TIP_SHAPE) - WING.tipZ;
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(0.05);
  });

  it('closes the tip pod into a tail point', () => {
    expect(podRadius(-TIP_POD.tailBehind, TIP_POD, TIP_SHAPE)).toBe(0);
  });

  it('opens the nacelle mouth deepest underneath and meets the cowl with a gap', () => {
    expect(mouthFront(0)).toBeCloseTo(NACELLE_FRONT_FROM_JOINT_M);
    expect(mouthFront(Math.PI)).toBeLessThan(mouthFront(Math.PI / 2));
    expect(nacelleRadius(NACELLE_FRONT_FROM_JOINT_M)).toBeCloseTo(INBOARD_NACELLE.noseRadius);
    [0, 1, 2, 3].forEach((around) =>
      expect(cowlBack(around) + CRUISE_HUB[0]).toBeGreaterThan(mouthFront(around)),
    );
  });
});
