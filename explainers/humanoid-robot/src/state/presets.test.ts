import { describe, expect, it } from 'vitest';
import { CHAPTER_PRESET_IDS, FRAMING_IDS, PART_IDS, PRESET_IDS } from '../ids';
import { FRAMING_PRESETS, PRESETS, isChipPreset } from './presets';

const FEWEST_TAGS = 2;
const MOST_TAGS = 4;

describe('humanoid robot presets', () => {
  it('names two to four known parts at once in every view', () => {
    PRESET_IDS.forEach((id) => {
      const { labels } = PRESETS[id];
      expect(labels.length).toBeGreaterThanOrEqual(FEWEST_TAGS);
      expect(labels.length).toBeLessThanOrEqual(MOST_TAGS);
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

  it('reveals the actuators only in the first chapter, which ends with the shell off', () => {
    const revealing = PRESET_IDS.filter((id) => PRESETS[id].reveal);
    expect(revealing).toEqual(['body']);
    expect(PRESETS.body.view?.shell).toBe(false);
  });

  it('starts each chapter at its scrubber second and speed', () => {
    const starts = CHAPTER_PRESET_IDS.map((id) => [PRESETS[id].startAt, PRESETS[id].speed]);
    expect(starts).toEqual([
      [0, 1],
      [1.4, 0.25],
      [2.1, 0.25],
      [11.2, 0.5],
      [13.2, 0.5],
      [20, 1],
    ]);
  });

  it('frames with chips that keep the phase and the speed', () => {
    FRAMING_IDS.forEach((framing) => {
      const id = FRAMING_PRESETS[framing];
      expect(isChipPreset(id)).toBe(true);
      expect(PRESETS[id].startAt).toBeUndefined();
      expect(PRESETS[id].speed).toBeUndefined();
    });
    CHAPTER_PRESET_IDS.forEach((id) => expect(isChipPreset(id)).toBe(false));
  });
});
