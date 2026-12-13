import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS, PART_IDS, PRESET_IDS } from '../ids';
import { CHAPTER_CONTROL_DEFAULTS, DEFAULT_VIEW, PRESETS } from './presets';

describe('presets', () => {
  it('has one preset per id, each with its own camera', () => {
    expect(Object.keys(PRESETS)).toEqual([...PRESET_IDS]);
    expect(Object.values(PRESETS).map((preset) => preset.camera)).toEqual([...CAMERA_VIEW_IDS]);
  });

  it('uses known labels and highlights', () => {
    Object.values(PRESETS).forEach((preset) =>
      [...preset.labels, ...preset.highlight].forEach((part) => expect(PART_IDS).toContain(part)),
    );
  });

  it('never touches the sound', () => {
    Object.values(PRESETS).forEach((preset) => {
      expect(preset.view).toEqual({ wind: true, cutaway: true, labels: true });
    });
    expect(DEFAULT_VIEW.sound).toBe(false);
  });

  it('pauses on a held key where the chapter studies the sound', () => {
    expect(['wind', 'length', 'stops'].map((id) => PRESETS[id as 'wind'].pauseAt)).toEqual([
      700, 700, 700,
    ]);
    expect([PRESETS.instrument.startAt, PRESETS.action.startAt, PRESETS.pipe.startAt]).toEqual([
      0, 0, 260,
    ]);
  });

  it('starts from the principal, the blower on and 70 mm of wind', () => {
    expect(CHAPTER_CONTROL_DEFAULTS).toEqual({
      stops: ['principal8'],
      blower: true,
      windMm: 70,
    });
  });
});
