import { describe, expect, it } from 'vitest';
import {
  BED_REGIONS,
  CUP_REGIONS,
  CAMERA_VIEW_IDS,
  CHAPTER_ACTION_IDS,
  MACHINE_IDS,
  MACHINE_NAME_PARTS,
  MACHINE_PARTS,
  PART_IDS,
  PART_MACHINE,
  PATH_STEP_IDS,
  PHASE_IDS,
  PRESET_IDS,
  REGION_IDS,
  VIEW_IDS,
} from './ids';

describe('ids', () => {
  it('lists every id once', () => {
    [
      CAMERA_VIEW_IDS,
      CHAPTER_ACTION_IDS,
      MACHINE_IDS,
      PART_IDS,
      PATH_STEP_IDS,
      PHASE_IDS,
      PRESET_IDS,
      REGION_IDS,
      VIEW_IDS,
    ].forEach((ids) => expect(new Set(ids).size).toBe(ids.length));
  });

  it('gives every part to exactly one machine', () => {
    const owned = MACHINE_IDS.flatMap((machine) => MACHINE_PARTS[machine]);
    expect([...owned].sort()).toEqual([...PART_IDS].sort());
    PART_IDS.forEach((part) => expect(MACHINE_PARTS[PART_MACHINE[part]]).toContain(part));
  });

  it('names each machine with one of its own parts, a bed region and a cup region', () => {
    MACHINE_IDS.forEach((machine) => {
      expect(PART_MACHINE[MACHINE_NAME_PARTS[machine]]).toBe(machine);
      expect(REGION_IDS).toContain(BED_REGIONS[machine]);
      expect(REGION_IDS).toContain(CUP_REGIONS[machine]);
      expect(REGION_IDS).toContain(machine);
    });
  });
});
