import { describe, expect, it } from 'vitest';
import { PRESET_IDS } from '../ids';
import { beatAt } from '../model/phases';
import { viewFor } from '../model/shots';
import { PRESETS } from './presets';

describe('firework presets', () => {
  it('starts each chapter at its unit and speed', () => {
    expect(PRESET_IDS.map((id) => [PRESETS[id].startAt, PRESETS[id].speed])).toEqual([
      [0, 0.75],
      [6, 0.75],
      [8.5, 0.75],
      [18.4, 0.75],
      [20.5, 0.5],
      [20.5, 0.75],
    ]);
  });

  it('names the view its shot plan opens with', () => {
    PRESET_IDS.forEach((id) => {
      const { camera, startAt, setup } = PRESETS[id];
      expect(camera).toBe(viewFor(id, beatAt(startAt), setup.air));
    });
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
