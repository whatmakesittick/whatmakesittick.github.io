import { describe, expect, it } from 'vitest';
import {
  ANCHOR_IDS,
  CAMERA_VIEW_IDS,
  LABEL_PRIORITY,
  LEFT_LABEL_PART_IDS,
  MOMENT_IDS,
  MOTOR_IDS,
  PART_IDS,
  PHASE_IDS,
  PRESET_IDS,
  REGION_IDS,
} from './ids';

function unique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

describe('ids', () => {
  it('names every part, motor, phase, moment, preset, view, region and anchor once', () => {
    [
      PART_IDS,
      MOTOR_IDS,
      PHASE_IDS,
      MOMENT_IDS,
      PRESET_IDS,
      CAMERA_VIEW_IDS,
      REGION_IDS,
      ANCHOR_IDS,
    ].forEach((ids) => expect(unique(ids)).toBe(true));
  });

  it('ranks every part for labels exactly once', () => {
    expect([...LABEL_PRIORITY].sort()).toEqual([...PART_IDS].sort());
  });

  it('keeps one chapter per preset and a camera view for each', () => {
    expect(PRESET_IDS).toHaveLength(CAMERA_VIEW_IDS.length);
    expect(LEFT_LABEL_PART_IDS.every((id) => PART_IDS.includes(id))).toBe(true);
  });
});
