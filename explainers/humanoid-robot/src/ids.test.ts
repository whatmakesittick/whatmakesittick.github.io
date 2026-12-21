import { describe, expect, it } from 'vitest';
import {
  ACTUATOR_DESIGN_IDS,
  ANCHOR_IDS,
  CAMERA_VIEW_IDS,
  CHAPTER_PRESET_IDS,
  JOINT_IDS,
  LABEL_PRIORITY,
  LEFT_LABEL_PARTS,
  MOMENT_IDS,
  PART_IDS,
  PHASE_IDS,
  PRESET_IDS,
  REGION_IDS,
  SEGMENT_IDS,
} from './ids';

const PART_COUNT = 27;
const JOINT_COUNT = 64;
const SEGMENT_COUNT = 48;
const CAMERA_VIEW_COUNT = 9;

function unique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

describe('ids', () => {
  it('names every id once', () => {
    [
      PART_IDS,
      PHASE_IDS,
      MOMENT_IDS,
      PRESET_IDS,
      CAMERA_VIEW_IDS,
      REGION_IDS,
      ANCHOR_IDS,
      JOINT_IDS,
      SEGMENT_IDS,
      ACTUATOR_DESIGN_IDS,
    ].forEach((ids) => expect(unique(ids)).toBe(true));
  });

  it('has the counts of the spec', () => {
    expect(PART_IDS).toHaveLength(PART_COUNT);
    expect(JOINT_IDS).toHaveLength(JOINT_COUNT);
    expect(SEGMENT_IDS).toHaveLength(SEGMENT_COUNT);
    expect(CAMERA_VIEW_IDS).toHaveLength(CAMERA_VIEW_COUNT);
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
