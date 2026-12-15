import { describe, expect, it } from 'vitest';
import { PHASE_IDS } from './ids';
import { PHASE_TONES, SCHEME_COLORS, SUN_POSITIONS, sunDirection } from './theme';

const HEX = /^#[0-9a-f]{6}$/;

describe('theme', () => {
  it('gives every colour in both schemes as a hex value', () => {
    Object.values(SCHEME_COLORS).forEach((colors) =>
      Object.values(colors).forEach((color) => expect(color).toMatch(HEX)),
    );
    expect(Object.keys(SCHEME_COLORS.dark).sort()).toEqual(Object.keys(SCHEME_COLORS.light).sort());
  });

  it('tones every phase', () => {
    PHASE_IDS.forEach((id) => expect(PHASE_TONES[id]).toMatch(HEX));
  });

  it('points the sun above the horizon with a unit vector', () => {
    Object.values(SUN_POSITIONS).forEach((position) => {
      const [x, y, z] = sunDirection(position);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 9);
      expect(y).toBeGreaterThan(0);
    });
  });
});
