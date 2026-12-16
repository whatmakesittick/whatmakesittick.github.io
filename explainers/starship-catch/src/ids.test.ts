import { describe, expect, it } from 'vitest';
import {
  BOOSTER_PART_IDS,
  CAMERA_VIEW_IDS,
  LABEL_PRIORITY,
  MOMENT_IDS,
  PART_IDS,
  PHASE_IDS,
  PRESET_IDS,
  SHIP_PART_IDS,
} from './ids';

function unique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

describe('ids', () => {
  it('names every part, phase, moment, preset and view once', () => {
    [PART_IDS, PHASE_IDS, MOMENT_IDS, PRESET_IDS, CAMERA_VIEW_IDS].forEach((ids) =>
      expect(unique(ids)).toBe(true),
    );
  });

  it('ranks every part for labels exactly once', () => {
    expect([...LABEL_PRIORITY].sort()).toEqual([...PART_IDS].sort());
  });

  it('keeps the vehicle parts apart', () => {
    const shared = BOOSTER_PART_IDS.filter((id) =>
      (SHIP_PART_IDS as readonly string[]).includes(id),
    );
    expect(shared).toEqual([]);
  });
});
