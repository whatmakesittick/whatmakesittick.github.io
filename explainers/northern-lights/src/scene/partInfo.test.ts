import { describe, expect, it } from 'vitest';
import { PART_IDS, PROBE_IDS } from '../ids';
import { PART_INFO, STILL_PARTS_FIRST, standsStill } from './partInfo';

describe('the order of the names', () => {
  it('has every part once', () => {
    expect(Object.keys(PART_INFO)).toEqual([...PART_IDS]);
    expect([...STILL_PARTS_FIRST].sort()).toEqual([...PART_IDS].sort());
  });

  it('places the pole at the edge of the globe before the oval below it', () => {
    expect(STILL_PARTS_FIRST.indexOf('pole')).toBeLessThan(STILL_PARTS_FIRST.indexOf('oval'));
  });

  it('gives what stands still its place before what comes and goes', () => {
    const lastStill = STILL_PARTS_FIRST.findLastIndex(standsStill);
    const firstMoving = STILL_PARTS_FIRST.findIndex((id) => !standsStill(id));
    expect(lastStill).toBeLessThan(firstMoving);
    [...PROBE_IDS, 'polaris', 'vega'].forEach((id) => expect(standsStill(id)).toBe(true));
    ['reconnection', 'jet', 'rays'].forEach((id) => expect(standsStill(id)).toBe(false));
  });
});
