import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCHEME_COLORS } from '../theme';

const STYLE = readFileSync(resolve(import.meta.dirname, '../style.css'), 'utf8');

function shades(name: string): readonly string[] {
  return [...STYLE.matchAll(new RegExp(`--volcano-${name}: (#[0-9a-f]{6})`, 'g'))].map(
    ([, shade]) => shade,
  );
}

describe('the style of the page', () => {
  it.each(['measured', 'line', 'window'] as const)('has the tone of the chart for %s', (name) => {
    const { dark, light } = SCHEME_COLORS;
    expect(shades(name)).toEqual([dark[name], light[name]]);
  });

  it('has the tone of the fountain', () => {
    const { dark, light } = SCHEME_COLORS;
    expect(shades('fountain')).toEqual([dark.phase.fountain, light.phase.fountain]);
  });
});
