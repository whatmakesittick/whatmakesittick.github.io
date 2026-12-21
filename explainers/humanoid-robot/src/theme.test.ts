import { describe, expect, it } from 'vitest';
import { ACTUATOR_DESIGN_IDS, PHASE_IDS } from './ids';
import { SCHEME_COLORS, designTone, phaseTone } from './theme';

const HEX = /^#[0-9a-f]{6}$/;

function leaves(tree: unknown, path = ''): [string, unknown][] {
  if (typeof tree !== 'object' || tree === null) return [[path, tree]];
  return Object.entries(tree).flatMap(([key, value]) => leaves(value, `${path}.${key}`));
}

describe('theme', () => {
  it('gives both schemes the same keys, all hex colours', () => {
    const dark = leaves(SCHEME_COLORS.dark);
    const light = leaves(SCHEME_COLORS.light);
    expect(light.map(([key]) => key).sort()).toEqual(dark.map(([key]) => key).sort());
    [...dark, ...light].forEach(([, value]) => expect(value).toMatch(HEX));
  });

  it('has a tone for every phase', () => {
    Object.values(SCHEME_COLORS).forEach((colors) =>
      PHASE_IDS.forEach((id) => expect(phaseTone(id, colors)).toMatch(HEX)),
    );
  });

  it('keeps the six design colours apart in both schemes', () => {
    Object.values(SCHEME_COLORS).forEach((colors) => {
      const tones = ACTUATOR_DESIGN_IDS.map((id) => designTone(id, colors));
      expect(new Set(tones).size).toBe(ACTUATOR_DESIGN_IDS.length);
    });
  });
});
