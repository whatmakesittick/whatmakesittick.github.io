import { describe, expect, it } from 'vitest';
import { BODY_MASS_KG, BODY_WEIGHT_N, GRAVITY, STATURE_M, WORLD_PER_M } from './scale';

describe('scale', () => {
  it('draws the 1.73 m, 56.7 kg target robot at one world unit per metre', () => {
    expect(STATURE_M).toBe(1.73);
    expect(WORLD_PER_M).toBe(1);
    expect(BODY_MASS_KG).toBe(56.7);
  });

  it('weighs about 556 N', () => {
    expect(BODY_WEIGHT_N).toBeCloseTo(BODY_MASS_KG * GRAVITY, 9);
    expect(BODY_WEIGHT_N).toBeCloseTo(556.2, 1);
  });
});
