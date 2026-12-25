import { describe, expect, it } from 'vitest';
import { PHASE_IDS } from './ids';
import { BOUNDARY_C, DEEP_C } from './model/water';
import { AIR, LAND, MARKERS, SCHEME_COLORS, SEA, TEMPERATURE_STOPS, phaseTone } from './theme';

const HEX = /^#[0-9a-f]{6}$/;

describe('theme', () => {
  it('gives every phase its own tone in both schemes', () => {
    Object.values(SCHEME_COLORS).forEach((colors) => {
      const tones = PHASE_IDS.map((id) => phaseTone(id, colors));
      tones.forEach((tone) => expect(tone).toMatch(HEX));
      expect(new Set(tones).size).toBe(PHASE_IDS.length);
      expect(colors.surface).not.toBe(colors.layer);
    });
  });

  it('colours the water from the deep cold to the warmest surface in rising steps', () => {
    const degrees = TEMPERATURE_STOPS.map(([celsius]) => celsius);
    expect(degrees).toEqual([...degrees].sort((a, b) => a - b));
    expect(degrees[0]).toBe(DEEP_C);
    expect(degrees).toContain(BOUNDARY_C);
    TEMPERATURE_STOPS.forEach(([, color]) => expect(color).toMatch(HEX));
  });

  it('writes every scene colour as a hex value', () => {
    [SEA, LAND, AIR, MARKERS]
      .flatMap((group) => Object.values(group))
      .forEach((color) => expect(color).toMatch(HEX));
  });
});
