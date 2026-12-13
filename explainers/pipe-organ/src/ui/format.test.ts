import { beforeAll, describe, expect, it } from 'vitest';
import {
  formatGrams,
  formatHzList,
  formatLength,
  formatMilliseconds,
  formatNote,
  formatPascals,
  formatRanks,
} from './format';
import { initTestLocale } from './testing';

describe('formats', () => {
  beforeAll(() => initTestLocale());

  it('writes a key as pitch and octave', () => {
    expect(formatNote(48)).toBe('C3');
    expect(formatNote(97 - 1)).toBe('C7');
  });

  it('rounds pascals to ten, grams to five and milliseconds to ten', () => {
    expect(formatPascals(686.5)).toBe('690 Pa');
    expect(formatGrams(73)).toBe('about 75 g');
    expect(formatMilliseconds(0.3822)).toBe('about 380 ms');
  });

  it('switches from centimetres to metres at one metre', () => {
    expect(formatLength(0.594)).toBe('59 cm');
    expect(formatLength(0.999)).toBe('1.0 m');
    expect(formatLength(1.231)).toBe('1.2 m');
  });

  it('lists pitches and mixture ranks', () => {
    expect(formatHzList([130.8, 261.6])).toBe('131 · 262 Hz');
    expect(formatHzList([784.9, 1046.5])).toBe('785 · 1,047 Hz');
    expect(formatRanks([4, 6, 8])).toBe('2′ + 1⅓′ + 1′');
  });
});
