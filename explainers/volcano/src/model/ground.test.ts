import { describe, expect, it } from 'vitest';
import { liftCm, liftUnits, rimLiftCm } from './ground';
import { LIFT_SOURCE, UEKAHUNA } from './layout';
import { LEVEL_URAD } from './tilt';

const RIM = [
  [-1.5, -4],
  [9, -12.5],
  [23.5, -3],
  [10, 5],
] as const;

describe('ground', () => {
  it('tilts by the measured amount at Uekahuna', () => {
    const [x, , z] = UEKAHUNA;
    const away = Math.hypot(x - LIFT_SOURCE[0], z - LIFT_SOURCE[2]);
    const step = 0.01;
    const [dx, dz] = [(x - LIFT_SOURCE[0]) / away, (z - LIFT_SOURCE[2]) / away].map(
      (share) => share * step,
    );
    const drop = liftCm(x - dx, z - dz, LEVEL_URAD) - liftCm(x + dx, z + dz, LEVEL_URAD);
    expect(((drop / 100) * 1e6) / (2 * step * 100)).toBeCloseTo(LEVEL_URAD, 2);
  });

  it('raises the rim by the few centimetres that satellites measure', () => {
    RIM.forEach(([x, z]) => {
      expect(liftCm(x, z, LEVEL_URAD)).toBeGreaterThan(3.3);
      expect(liftCm(x, z, LEVEL_URAD)).toBeLessThan(5.6);
    });
    expect(rimLiftCm(LEVEL_URAD)).toBeCloseTo(4.5, 1);
    expect(rimLiftCm(0)).toBe(0);
  });

  it('draws a centimetre as a tenth of a unit', () => {
    expect(liftUnits(0, 0, LEVEL_URAD)).toBeCloseTo(rimLiftCm(LEVEL_URAD) / 10, 9);
  });
});
