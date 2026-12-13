import { describe, expect, it } from 'vitest';
import {
  CAMERA_VIEW_IDS,
  CHAPTER_ACTION_IDS,
  PART_IDS,
  PHASE_IDS,
  PIPE_STOP_IDS,
  PITCH_NAMES,
  PRESET_IDS,
  REGISTRATION_IDS,
  STOP_ACTION_IDS,
  STOP_IDS,
  VIEW_IDS,
} from './ids';

describe('ids', () => {
  it('lists every id once', () => {
    [
      CAMERA_VIEW_IDS,
      CHAPTER_ACTION_IDS,
      PART_IDS,
      PHASE_IDS,
      PITCH_NAMES,
      PRESET_IDS,
      REGISTRATION_IDS,
      STOP_IDS,
      VIEW_IDS,
    ].forEach((ids) => expect(new Set<string>(ids).size).toBe(ids.length));
  });

  it('gives every stop a part and a chapter action', () => {
    STOP_IDS.forEach((stop) => {
      expect(PART_IDS).toContain(stop);
      expect(CHAPTER_ACTION_IDS).toContain(STOP_ACTION_IDS[stop]);
    });
    PIPE_STOP_IDS.forEach((stop) => expect(STOP_IDS).toContain(stop));
  });

  it('names twelve pitches', () => {
    expect(PITCH_NAMES).toHaveLength(12);
  });
});
