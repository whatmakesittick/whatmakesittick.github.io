import { describe, expect, it } from 'vitest';
import { PHASE_IDS } from './ids';
import { SCHEME_COLORS, SUN_POSITIONS, phaseTone, sunDirection } from './theme';

const HEX = /^#[0-9a-f]{6}$/;

describe('theme', () => {
  it('gives both schemes the same keys, all hex colours', () => {
    const dark = Object.keys(SCHEME_COLORS.dark).sort();
    expect(Object.keys(SCHEME_COLORS.light).sort()).toEqual(dark);
    Object.values(SCHEME_COLORS).forEach((colors) =>
      Object.values(colors).forEach((value) => expect(value).toMatch(HEX)),
    );
  });

  it('has a tone for every phase', () => {
    PHASE_IDS.forEach((id) => expect(phaseTone(id, SCHEME_COLORS.dark)).toMatch(HEX));
  });

  it('keeps the propeller and wing lift colours apart in both schemes', () => {
    Object.values(SCHEME_COLORS).forEach((colors) =>
      expect(colors.propLift).not.toBe(colors.wingLift),
    );
  });

  it('points the sun above the horizon with a unit vector', () => {
    Object.values(SUN_POSITIONS).forEach((position) => {
      const [x, y, z] = sunDirection(position);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 9);
      expect(y).toBeGreaterThan(0);
    });
  });
});
