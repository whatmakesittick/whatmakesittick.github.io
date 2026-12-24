import { describe, expect, it } from 'vitest';
import { CHAPTER_PRESET_IDS, FRAMING_IDS, PART_IDS, PRESET_IDS } from '../ids';
import { repairAt } from '../model/repair';
import { FRAMING_PRESETS, PRESETS, isChipPreset } from './presets';

describe('space station presets', () => {
  it('starts each chapter at its unit and speed', () => {
    expect(CHAPTER_PRESET_IDS.map((id) => [PRESETS[id].startAt, PRESETS[id].speed])).toEqual([
      [0, 1],
      [21, 0.25],
      [17, 0.25],
      [1, 0.5],
      [46.5, 0.5],
      [75.5, 0.4],
    ]);
  });

  it('opens the swap with both spacewalkers fully there', () => {
    expect(repairAt(PRESETS.swap.startAt ?? 0).walkers).toBe(1);
  });

  it('keeps every labelled part bright and the label toggle untouched', () => {
    PRESET_IDS.forEach((id) => {
      const { labels, highlight, view } = PRESETS[id];
      expect(new Set(highlight).size).toBe(highlight.length);
      labels.forEach((part) => expect(highlight).toContain(part));
      expect(view).not.toHaveProperty('labels');
    });
  });

  it('dims nothing where the station should look like a photograph', () => {
    (['flask', 'shine', 'swap', 'stationView', 'siteView'] as const).forEach((id) =>
      expect(PRESETS[id].highlight).toHaveLength(PART_IDS.length),
    );
  });

  it('gives each camera chip a preset of its own that starts nothing', () => {
    expect(new Set(FRAMING_IDS.map((id) => PRESETS[FRAMING_PRESETS[id]].camera)).size).toBe(
      FRAMING_IDS.length,
    );
    FRAMING_IDS.forEach((id) => {
      expect(isChipPreset(FRAMING_PRESETS[id])).toBe(true);
      expect(PRESETS[FRAMING_PRESETS[id]].startAt).toBeUndefined();
      expect(PRESETS[FRAMING_PRESETS[id]].speed).toBeUndefined();
    });
  });
});
