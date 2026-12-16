import { describe, expect, it } from 'vitest';
import { PHASE_IDS } from './ids';
import { PHASE_TONES, SCHEME_COLORS, SUN_POSITIONS, sunDirection } from './theme';

const HEX = /^#[0-9a-f]{6}$/;

describe('theme', () => {
  it('gives both schemes the same colours as hex values', () => {
    expect(Object.keys(SCHEME_COLORS.light)).toEqual(Object.keys(SCHEME_COLORS.dark));
    Object.values(SCHEME_COLORS).forEach((colors) =>
      Object.values(colors).forEach((color) => expect(color).toMatch(HEX)),
    );
  });

  it('tones every phase', () => {
    PHASE_IDS.forEach((id) => expect(PHASE_TONES[id]).toMatch(HEX));
  });

  it('puts a low golden sun on the dark scheme and a high one on the light', () => {
    expect(SUN_POSITIONS.dark.elevationDeg).toBeLessThan(SUN_POSITIONS.light.elevationDeg);
    const [x, y, z] = sunDirection(SUN_POSITIONS.dark);
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 9);
    expect(z).toBeGreaterThan(0);
  });
});
