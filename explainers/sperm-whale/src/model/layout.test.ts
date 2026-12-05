import { describe, expect, it } from 'vitest';
import { BODY_IDS, PART_IDS, REGION_IDS } from '../ids';
import { BODY_ANCHORS, REGION_SPECS, anchorPosition, partShown } from './layout';
import { BODY_LENGTH_M, FLUKE_SPAN_M, SNOUT_X, TAIL_X, bodyX } from './scale';

describe('layout and scale', () => {
  it('is a 12 m whale with its snout forward and its flukes behind', () => {
    expect(BODY_LENGTH_M).toBe(12);
    expect(SNOUT_X).toBe(6);
    expect(TAIL_X).toBe(-6);
    expect(bodyX(0.5)).toBe(0);
  });

  it('puts the blowhole on the left front of the head', () => {
    const [x, y, z] = anchorPosition('blowhole');
    expect(x).toBeGreaterThan(bodyX(0.1));
    expect(y).toBeGreaterThan(0);
    expect(z).toBeLessThan(0);
  });

  it('keeps the lower jaw below the head and the flukes spanning about 3 m', () => {
    expect(anchorPosition('lowerJaw')[1]).toBeLessThan(0);
    expect(FLUKE_SPAN_M).toBeGreaterThan(3);
    expect(FLUKE_SPAN_M).toBeLessThan(3.5);
  });

  it('puts the lungs behind the head and the junk under the organ', () => {
    expect(anchorPosition('lungs')[0]).toBeLessThan(anchorPosition('airSacs')[0]);
    expect(anchorPosition('junk')[1]).toBeLessThan(anchorPosition('spermacetiOrgan')[1]);
    expect(anchorPosition('phonicLips')[0]).toBeGreaterThan(anchorPosition('airSacs')[0]);
  });

  it('shows every part in at least one body view and the nose only inside', () => {
    PART_IDS.forEach((id) => {
      expect(BODY_IDS.some((body) => partShown(id, body))).toBe(true);
    });
    expect(partShown('phonicLips', 'skin')).toBe(false);
    expect(partShown('phonicLips', 'organs')).toBe(true);
    expect(partShown('skull', 'bones')).toBe(true);
    expect(partShown('skull', 'skin')).toBe(false);
    expect(partShown('ribcage', 'organs')).toBe(true);
    expect(partShown('calf', 'bones')).toBe(true);
    expect(Object.keys(BODY_ANCHORS)).toHaveLength(PART_IDS.length - 3);
  });

  it('has a region for every id', () => {
    REGION_IDS.forEach((id) => expect(REGION_SPECS[id]).toBeDefined());
  });
});
