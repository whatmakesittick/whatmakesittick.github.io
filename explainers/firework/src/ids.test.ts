import { describe, expect, it } from 'vitest';
import * as ids from './ids';

const PART_COUNT = 15;

describe('ids', () => {
  it('names every id once', () => {
    [
      ids.PART_IDS,
      ids.PHASE_IDS,
      ids.BEAT_IDS,
      ids.MOMENT_IDS,
      ids.PRESET_IDS,
      ids.PACKING_IDS,
      ids.CAMERA_VIEW_IDS,
      ids.REGION_IDS,
      ids.ANCHOR_IDS,
      ids.VIEW_IDS,
    ].forEach((list) => expect(new Set<string>(list).size).toBe(list.length));
  });

  it('ranks every part label once', () => {
    expect(ids.PART_IDS).toHaveLength(PART_COUNT);
    expect([...ids.LABEL_PRIORITY].sort()).toEqual([...ids.PART_IDS].sort());
    ids.LEFT_LABEL_PARTS.forEach((id) => expect(ids.PART_IDS).toContain(id));
  });
});
