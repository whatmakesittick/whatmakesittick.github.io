import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RAIN_SCALE, SCHEME_COLORS, WIND_SCALE } from '../theme';
import type { ScaleStop } from '../theme';

const STYLE = readFileSync(resolve(import.meta.dirname, '../style.css'), 'utf8');

function shades(name: string): readonly string[] {
  return [...STYLE.matchAll(new RegExp(`--tornado-${name}: (#[0-9a-f]{6})`, 'g'))].map(
    ([, shade]) => shade,
  );
}

function shadeAt(scale: readonly ScaleStop[], value: number): string | undefined {
  return scale.find(([at]) => at === value)?.[1];
}

describe('the style of the page', () => {
  it.each([
    ['wind', 'windCurve'],
    ['funnel', 'widthCurve'],
    ['air', 'cool'],
  ] as const)('has the tone %s of the chart', (name, color) => {
    const { dark, light } = SCHEME_COLORS;
    expect(shades(name)).toEqual([dark[color], light[color]]);
  });

  it.each([
    ['light-rain', RAIN_SCALE, 18],
    ['heavy-rain', RAIN_SCALE, 48],
    ['hail', RAIN_SCALE, 64],
    ['towards', WIND_SCALE, -25],
    ['away', WIND_SCALE, 25],
  ] as const)('has the tone %s of the radar picture', (name, scale, value) => {
    expect(shades(name)).toEqual([shadeAt(scale, value)]);
  });
});
