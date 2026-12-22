import { describe, expect, it } from 'vitest';
import { CHAPTER_PRESET_IDS, PRESET_IDS } from '../ids';
import { PRESETS } from './presets';

describe('fusion reactor presets', () => {
  it('starts each chapter at its unit and speed', () => {
    expect(CHAPTER_PRESET_IDS.map((id) => [PRESETS[id].startAt, PRESETS[id].speed])).toEqual([
      [0, 1],
      [1, 0.25],
      [7, 0.75],
      [11, 0.5],
      [21, 0.25],
      [28, 0.5],
    ]);
  });

  it('keeps every labelled part bright and the label toggle untouched', () => {
    PRESET_IDS.forEach((id) => {
      const { labels, highlight, view } = PRESETS[id];
      expect(new Set(highlight).size).toBe(highlight.length);
      labels.forEach((part) => expect(highlight).toContain(part));
      expect(view).not.toHaveProperty('labels');
    });
  });
});
