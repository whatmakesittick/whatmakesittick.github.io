import { describe, expect, it } from 'vitest';
import { SCHEMES } from '@core/theme';
import type { Scheme } from '@core/theme';
import { PHASE_IDS, STAGE_IDS } from './ids';
import { AIR, CRAFT, DUSK, EARTH, MEDIA, MESSAGE, NET, SCHEME_COLORS, WAVES } from './theme';

const HEX = /^#[0-9a-f]{6}$/;
const LUMA = [0.2126, 0.7152, 0.0722];
const LEAST_CONTRAST = { panel: 6.1, room: 7.8, light: 4.8 };

function linear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const value = parseInt(hex.slice(1), 16);
  const channels = [value >> 16, (value >> 8) & 255, value & 255];
  return channels.reduce((sum, channel, index) => sum + LUMA[index] * linear(channel / 255), 0);
}

function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

function tonesOf(scheme: Scheme): string[] {
  const { phase, stage } = SCHEME_COLORS[scheme];
  return [...PHASE_IDS.map((id) => phase[id]), ...STAGE_IDS.map((id) => stage[id])];
}

describe('theme', () => {
  it('gives every phase and every stage its own tone in both schemes', () => {
    Object.values(SCHEME_COLORS).forEach(({ phase, stage, light }) => {
      expect(new Set(PHASE_IDS.map((id) => phase[id])).size).toBe(PHASE_IDS.length);
      expect(new Set(STAGE_IDS.map((id) => stage[id])).size).toBe(STAGE_IDS.length);
      [...Object.values(phase), ...Object.values(stage)].forEach((tone) =>
        expect(tone).toMatch(HEX),
      );
      expect(light).toBe(phase.up);
    });
  });

  it('lets the light travel in the colour of the question', () => {
    expect(SCHEME_COLORS.dark.light).toBe(MESSAGE.question);
    expect(SCHEME_COLORS.dark.phase.back).toBe(MESSAGE.answer);
    expect(SCHEME_COLORS.dark.phase.space).toBe(MEDIA.laser);
  });

  it('keeps every tone readable on the panel, the room and the light page', () => {
    tonesOf('dark').forEach((tone) => {
      expect(contrast(tone, SCHEMES.dark.surface)).toBeGreaterThan(LEAST_CONTRAST.panel);
      expect(contrast(tone, AIR.room)).toBeGreaterThan(LEAST_CONTRAST.room);
    });
    tonesOf('light').forEach((tone) =>
      expect(contrast(tone, SCHEMES.light.background)).toBeGreaterThan(LEAST_CONTRAST.light),
    );
  });

  it('writes every scene colour as a hex value', () => {
    [EARTH, AIR, DUSK, MEDIA, MESSAGE, CRAFT, NET, WAVES]
      .flatMap((group) => Object.values(group))
      .forEach((color) => expect(color).toMatch(HEX));
  });
});
