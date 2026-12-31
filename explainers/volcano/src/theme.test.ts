import { describe, expect, it } from 'vitest';
import { SCHEMES } from '@core/theme';
import type { Scheme } from '@core/theme';
import { PHASE_IDS } from './ids';
import {
  CLOUD,
  DRAWING,
  LAVA,
  MAGMA,
  PIECE,
  ROCK,
  ROOM,
  SCHEME_COLORS,
  SKY,
  SUNLIGHT,
} from './theme';

const HEX = /^#[0-9a-f]{6}$/;
const LUMA = [0.2126, 0.7152, 0.0722];
const LEAST_CONTRAST = { panel: 6, light: 4.8 };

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
  const { phase, ...others } = SCHEME_COLORS[scheme];
  return [...PHASE_IDS.map((id) => phase[id]), ...Object.values(others)];
}

describe('theme', () => {
  it('gives every phase its own tone in both schemes', () => {
    Object.values(SCHEME_COLORS).forEach(({ phase }) => {
      expect(new Set(PHASE_IDS.map((id) => phase[id])).size).toBe(PHASE_IDS.length);
    });
  });

  it('keeps every tone readable on the panel and on the light page', () => {
    tonesOf('dark').forEach((tone) =>
      expect(contrast(tone, SCHEMES.dark.surface), tone).toBeGreaterThan(LEAST_CONTRAST.panel),
    );
    tonesOf('light').forEach((tone) =>
      expect(contrast(tone, SCHEMES.light.background), tone).toBeGreaterThan(LEAST_CONTRAST.light),
    );
  });

  it('writes every colour as a hex value', () => {
    [CLOUD, DRAWING, LAVA, MAGMA, PIECE, ROCK, ROOM, SKY, SUNLIGHT]
      .flatMap((group): string[] => Object.values(group))
      .concat(tonesOf('dark'), tonesOf('light'))
      .forEach((color) => expect(color).toMatch(HEX));
  });
});
