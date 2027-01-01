import { describe, expect, it } from 'vitest';
import * as ids from './ids';

const LISTS = Object.entries<readonly string[]>(ids).filter(([, list]) => Array.isArray(list));

describe('ids', () => {
  it('names nothing twice', () => {
    LISTS.forEach(([name, list]) => expect(new Set(list).size, name).toBe(list.length));
  });

  it('keeps every id short and in lower camel case', () => {
    LISTS.flatMap(([, list]) => list).forEach((id) => expect(id).toMatch(/^[a-z][a-zA-Z0-9]*$/));
  });

  it('ranks every label and puts only real parts on the left', () => {
    expect(ids.LABEL_PRIORITY.toSorted()).toEqual(ids.PART_IDS.toSorted());
    ids.LEFT_LABEL_PARTS.forEach((part) => expect(ids.PART_IDS).toContain(part));
  });

  it('gives a region to every view and a button only to real moments and stands', () => {
    expect(ids.REGION_IDS).toBe(ids.CAMERA_VIEW_IDS);
    ids.SHOWN_MOMENT_IDS.forEach((id) => expect(ids.MOMENT_IDS).toContain(id));
    ids.CHOSEN_STAND_IDS.forEach((id) => expect(ids.STAND_IDS).toContain(id));
  });
});
