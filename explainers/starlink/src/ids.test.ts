import { describe, expect, it } from 'vitest';
import * as ids from './ids';

const PART_COUNT = 23;
const CHAPTER_COUNT = 6;
const VIEW_COUNT = 10;
const WHERE_COUNT = 8;

describe('ids', () => {
  it('names every id once', () => {
    Object.values(ids).forEach((list) => {
      expect(new Set<string>(list).size).toBe(list.length);
    });
  });

  it('has the parts, chapters, views and places the page counts on', () => {
    expect(ids.PART_IDS).toHaveLength(PART_COUNT);
    expect(ids.PRESET_IDS).toHaveLength(CHAPTER_COUNT);
    expect(ids.CAMERA_VIEW_IDS).toHaveLength(VIEW_COUNT);
    expect(ids.WHERE_IDS).toHaveLength(WHERE_COUNT);
  });

  it('keeps the phases of a message apart from the stages of a life', () => {
    const phases = new Set<string>(ids.PHASE_IDS);
    ids.STAGE_IDS.forEach((stage) => expect(phases.has(stage)).toBe(false));
  });
});
