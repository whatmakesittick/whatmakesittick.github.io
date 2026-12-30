import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCHEME_COLORS } from '../theme';

const STYLE = readFileSync(resolve(import.meta.dirname, '../style.css'), 'utf8');

describe('the style of the page', () => {
  it.each(['sun', 'corona', 'pin'] as const)('has the tone of the scene for %s', (name) => {
    const shades = [...STYLE.matchAll(new RegExp(`--eclipse-${name}: (#[0-9a-f]{6})`, 'g'))];
    const { dark, light } = SCHEME_COLORS;
    expect(shades.map(([, shade]) => shade)).toEqual([dark[name], light[name]]);
  });
});
