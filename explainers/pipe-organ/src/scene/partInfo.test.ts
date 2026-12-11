import { describe, expect, it } from 'vitest';
import { PART_IDS } from '../ids';
import { LABEL_PRIORITY, PART_INFO } from './partInfo';

describe('part info', () => {
  it('gives all 35 parts a label key and a side', () => {
    expect(PART_IDS).toHaveLength(35);
    PART_IDS.forEach((id) => expect(PART_INFO[id].labelKey).toBe(`parts.${id}`));
    expect(PART_INFO.openPipe.side).toBe('left');
    expect(PART_INFO.jet.side).toBe('right');
  });

  it('lists every part once in the label priority', () => {
    expect(LABEL_PRIORITY).toHaveLength(PART_IDS.length);
    expect(new Set(LABEL_PRIORITY)).toEqual(new Set(PART_IDS));
  });
});
