import { describe, expect, it } from 'vitest';
import { LAST_MINUTE, MOMENTS } from './clock';
import { STORM_BOX } from './layout';
import { DAY_BASE_M, stormAt, stormKindOf } from './storm';
import { DAY_SHEAR_MS, SHEAR_RANGE } from './wind';

describe('storm', () => {
  it('is a leaning supercell about 13 km tall on that day', () => {
    const storm = stormAt(MOMENTS.cone, DAY_SHEAR_MS);
    expect(storm).toMatchObject({ form: 1, baseM: DAY_BASE_M, rain: 1, clearing: 0 });
    expect(Math.round(storm.topM / 1000)).toBe(13);
    expect(storm.lean).toBeCloseTo(0.24, 9);
    expect(stormKindOf(DAY_SHEAR_MS)).toBe('supercell');
  });

  it('is an upright ordinary storm with little wind aloft', () => {
    const storm = stormAt(MOMENTS.cone, SHEAR_RANGE.min);
    expect(storm.form).toBe(0);
    expect(storm.lean).toBeLessThan(0.05);
    expect([14, 15, 19, 20].map(stormKindOf)).toEqual([
      'ordinary',
      'between',
      'between',
      'supercell',
    ]);
  });

  it('changes without a jump along the slider and the clock, and stays in its box', () => {
    for (let shear = SHEAR_RANGE.min; shear < SHEAR_RANGE.max; shear += 0.1) {
      const [now, next] = [stormAt(30, shear), stormAt(30, shear + 0.1)];
      expect(Math.abs(next.form - now.form)).toBeLessThan(0.02);
      expect(Math.abs(next.topM - now.topM)).toBeLessThan(40);
    }
    for (let minutes = 0; minutes <= LAST_MINUTE; minutes += 1)
      expect(stormAt(minutes, SHEAR_RANGE.max).topM).toBeLessThan(STORM_BOX.y[1] - 2000);
  });
});
