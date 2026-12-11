import { describe, expect, it } from 'vitest';
import { PART_IDS } from '../ids';
import { LABEL_PRIORITY, PART_INFO } from './partInfo';

describe('part info', () => {
  it('covers all 34 parts with a parts label key', () => {
    expect(PART_IDS).toHaveLength(34);
    PART_IDS.forEach((id) => expect(PART_INFO[id].labelKey).toBe(`parts.${id}`));
  });

  it('lists every part once in the label priority', () => {
    expect(LABEL_PRIORITY).toHaveLength(PART_IDS.length);
    expect(new Set(LABEL_PRIORITY)).toEqual(new Set(PART_IDS));
  });
});
