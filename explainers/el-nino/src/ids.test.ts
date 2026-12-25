import { describe, expect, it } from 'vitest';
import * as ids from './ids';

const PART_COUNT = 20;
const CHAPTER_COUNT = 6;

describe('ids', () => {
  it('names every id once', () => {
    Object.values(ids).forEach((list) => {
      expect(new Set<string>(list).size).toBe(list.length);
    });
  });

  it('ranks every part label once', () => {
    expect(ids.PART_IDS).toHaveLength(PART_COUNT);
    expect([...ids.LABEL_PRIORITY].sort()).toEqual([...ids.PART_IDS].sort());
    ids.LEFT_LABEL_PARTS.forEach((id) => expect(ids.PART_IDS).toContain(id));
  });

  it('has one preset for each chapter', () => {
    expect(ids.PRESET_IDS).toHaveLength(CHAPTER_COUNT);
  });
});
