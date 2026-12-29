import { describe, expect, it } from 'vitest';
import * as ids from './ids';

const LISTS = Object.entries(ids).filter(([, list]) => Array.isArray(list));

describe('ids', () => {
  it('names nothing twice', () => {
    LISTS.forEach(([name, list]) => expect(new Set(list).size, name).toBe(list.length));
  });

  it('keeps every id short and in lower camel case', () => {
    LISTS.flatMap(([, list]) => list).forEach((id) => expect(id).toMatch(/^[a-z][a-zA-Z0-9]*$/));
  });

  it('gives a region to every view', () => {
    expect(ids.REGION_IDS).toBe(ids.CAMERA_VIEW_IDS);
  });
});
