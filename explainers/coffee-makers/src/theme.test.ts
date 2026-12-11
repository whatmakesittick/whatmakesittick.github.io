import { describe, expect, it } from 'vitest';
import { SCHEME_NAMES } from '@core/scheme';
import { THEME as CORE_THEME } from '@core/theme';
import { MACHINE_IDS, PHASE_IDS } from './ids';
import { MACHINE_TONES, PHASE_TONES, SCHEME_COLORS, THEME } from './theme';

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

describe('theme', () => {
  it('keeps the core tokens', () => {
    expect(THEME).toMatchObject(CORE_THEME);
  });

  it('writes every colour of both schemes as hex', () => {
    SCHEME_NAMES.forEach((scheme) =>
      Object.values(SCHEME_COLORS[scheme]).forEach((colour) => expect(colour).toMatch(HEX_COLOUR)),
    );
  });

  it('gives each phase and each machine its own tone', () => {
    expect(Object.keys(PHASE_TONES)).toEqual([...PHASE_IDS]);
    expect(new Set(Object.values(PHASE_TONES)).size).toBe(PHASE_IDS.length);
    expect(Object.keys(MACHINE_TONES)).toEqual([...MACHINE_IDS]);
    expect(new Set(Object.values(MACHINE_TONES)).size).toBe(MACHINE_IDS.length);
  });

  it('keeps the same colour names in both schemes', () => {
    expect(Object.keys(SCHEME_COLORS.light)).toEqual(Object.keys(SCHEME_COLORS.dark));
  });
});
