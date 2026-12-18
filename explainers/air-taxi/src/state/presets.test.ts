import { describe, expect, it } from 'vitest';
import { PART_IDS, PRESET_IDS } from '../ids';
import { PRESETS } from './presets';

const FEWEST_TAGS = 4;
const MOST_TAGS = 8;
const INSIDE_ONLY = ['pilotSeat', 'seats'];

describe('chapter tags', () => {
  it('names four to eight known parts at once in every view', () => {
    PRESET_IDS.forEach((id) => {
      const { labels } = PRESETS[id];
      const outside = labels.filter((part) => !INSIDE_ONLY.includes(part));
      expect(outside.length).toBeGreaterThanOrEqual(FEWEST_TAGS);
      expect(outside.length).toBeLessThanOrEqual(MOST_TAGS);
      expect(new Set(labels).size).toBe(labels.length);
      labels.forEach((part) => expect(PART_IDS).toContain(part));
    });
  });

  it('keeps every tagged part bright', () => {
    PRESET_IDS.forEach((id) => {
      const { labels, highlight } = PRESETS[id];
      labels.forEach((part) => expect(highlight).toContain(part));
    });
  });
});
