import { describe, expect, it } from 'vitest';
import { DESIGN_POINT, TEMPERATURE_SLIDER, fusionPowerAt } from './fusionPower';

const TOLERANCE = 0.03;
const CALCULATED: readonly (readonly [temperature: number, megawatts: number])[] = [
  [15, 0.00563],
  [20, 0.02822],
  [30, 0.21541],
  [50, 1.98145],
  [75, 9.05091],
  [100, 23.33691],
  [125, 44.92009],
  [150, 72.63238],
  [200, 140],
];

describe('fusionPowerAt', () => {
  it.each(CALCULATED)('agrees with the full calculation at %s million degrees', (at, megawatts) => {
    expect(Math.abs(fusionPowerAt(at) / megawatts - 1)).toBeLessThan(TOLERANCE);
  });

  it('gives the design power at the design temperature and nothing when cold', () => {
    expect(fusionPowerAt(DESIGN_POINT.temperature)).toBe(DESIGN_POINT.fusion);
    expect(fusionPowerAt(0)).toBe(0);
    expect(fusionPowerAt(1)).toBeLessThan(1e-9);
  });

  it('rises with every step of the slider', () => {
    const { min, max, step } = TEMPERATURE_SLIDER;
    for (let at = min; at < max; at += step) {
      expect(fusionPowerAt(at + step)).toBeGreaterThan(fusionPowerAt(at));
    }
  });
});
