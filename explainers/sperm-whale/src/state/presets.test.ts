import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS, PART_IDS, PRESET_IDS } from '../ids';
import { PRESETS } from './presets';

describe('presets', () => {
  it('covers every chapter with a known camera, parts and a seek', () => {
    expect(Object.keys(PRESETS)).toEqual([...PRESET_IDS]);
    PRESET_IDS.forEach((id) => {
      const preset = PRESETS[id];
      expect(CAMERA_VIEW_IDS).toContain(preset.camera);
      [...preset.labels, ...preset.highlight].forEach((part) => expect(PART_IDS).toContain(part));
      expect(preset.startAt).toBeGreaterThanOrEqual(0);
      expect(preset.startAt).toBeLessThan(1000);
    });
  });

  it('turns the pulses on only for the nose and the hunt', () => {
    const on = PRESET_IDS.filter((id) => PRESETS[id].view.pulses);
    expect(on).toEqual(['nose', 'hunt']);
  });
});
