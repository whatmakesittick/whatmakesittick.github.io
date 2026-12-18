import { describe, expect, it } from 'vitest';
import {
  ANCHOR_IDS,
  CAMERA_VIEW_IDS,
  CHAPTER_PRESET_IDS,
  LABEL_PRIORITY,
  LEFT_LABEL_PARTS,
  MOMENT_IDS,
  PART_IDS,
  PHASE_IDS,
  PRESET_IDS,
  REGION_IDS,
} from './ids';

function unique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

describe('ids', () => {
  it('names every part, phase, moment, preset, view, region and anchor once', () => {
    [PART_IDS, PHASE_IDS, MOMENT_IDS, PRESET_IDS, CAMERA_VIEW_IDS, REGION_IDS, ANCHOR_IDS].forEach(
      (ids) => expect(unique(ids)).toBe(true),
    );
  });

  it('ranks every part for labels exactly once', () => {
    expect([...LABEL_PRIORITY].sort()).toEqual([...PART_IDS].sort());
  });

  it('puts only known parts on the left', () => {
    LEFT_LABEL_PARTS.forEach((id) => expect(PART_IDS).toContain(id));
  });

  it('has six chapters first among the presets', () => {
    expect(PRESET_IDS.slice(0, CHAPTER_PRESET_IDS.length)).toEqual([...CHAPTER_PRESET_IDS]);
  });
});
