import { describe, expect, it } from 'vitest';
import { PHASE_IDS } from './ids';
import { SCHEME_COLORS, phaseTone } from './theme';

const HEX = /^#[0-9a-f]{6}$/;

describe('theme', () => {
  it('gives every phase its own tone in both schemes', () => {
    Object.values(SCHEME_COLORS).forEach((colors) => {
      const tones = PHASE_IDS.map((id) => phaseTone(id, colors));
      tones.forEach((tone) => expect(tone).toMatch(HEX));
      expect(new Set(tones).size).toBe(PHASE_IDS.length);
    });
  });
});
