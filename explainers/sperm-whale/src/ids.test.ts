import { describe, expect, it } from 'vitest';
import {
  ANCHOR_IDS,
  BODY_IDS,
  CAMERA_VIEW_IDS,
  CHAPTER_ACTION_IDS,
  MOMENT_IDS,
  NOSE_STEP_IDS,
  OXYGEN_SUBJECT_IDS,
  PART_IDS,
  PHASE_IDS,
  PRESET_IDS,
  REGION_IDS,
  SOUND_IDS,
  VIEW_IDS,
} from './ids';

describe('ids', () => {
  it('lists every id once', () => {
    [
      ANCHOR_IDS,
      BODY_IDS,
      CAMERA_VIEW_IDS,
      CHAPTER_ACTION_IDS,
      MOMENT_IDS,
      NOSE_STEP_IDS,
      OXYGEN_SUBJECT_IDS,
      PART_IDS,
      PHASE_IDS,
      PRESET_IDS,
      REGION_IDS,
      SOUND_IDS,
      VIEW_IDS,
    ].forEach((ids) => expect(new Set(ids).size).toBe(ids.length));
  });

  it('gives each chapter its own camera view', () => {
    expect(PRESET_IDS).toHaveLength(6);
    expect(CAMERA_VIEW_IDS).toHaveLength(PRESET_IDS.length);
  });
});
