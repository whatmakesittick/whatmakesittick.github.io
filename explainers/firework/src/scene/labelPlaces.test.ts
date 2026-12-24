import { describe, expect, it } from 'vitest';
import { PACKING_IDS } from '../ids';
import { FUSE_PATH, PATTERN, SHEET } from '../model/geometry';
import { isFlat, starList } from '../model/packing';
import { cutStarPlace, sheetPlace, skyStar } from './labelPlaces';

const LABEL_RISE_MM = 8;

describe('firework label places', () => {
  it('points at the outline of the smiley, not at its eye', () => {
    [skyStar('smiley').place, cutStarPlace('smiley', false)].forEach(([x, y]) =>
      expect(Math.hypot(x, y)).toBeCloseTo(PATTERN.reach, 0),
    );
  });

  it.each(PACKING_IDS)('points at bare paper beside the stars of the %s', (packing) => {
    const place = sheetPlace(packing);
    expect(place !== null).toBe(isFlat(packing));
    if (!place) return;
    const [x, y] = place;
    expect(Math.hypot(x, y)).toBeLessThan(SHEET.radius);
    expect(Math.abs(x)).toBeGreaterThan(FUSE_PATH.width / 2);
    starList(packing).forEach(({ place: [a, b], size }) =>
      expect(Math.hypot(a - x, b - y)).toBeGreaterThan(size / 2),
    );
  });

  it.each(PACKING_IDS.filter(isFlat))('covers no star of the %s with the label', (packing) => {
    const [x, y] = sheetPlace(packing) ?? [Number.NaN, Number.NaN];
    const covered = starList(packing).filter(
      ({ place: [a, b], size }) => a > x && b + size / 2 > y && b - size / 2 < y + LABEL_RISE_MM,
    );
    expect(x).toBeGreaterThan(0);
    expect(covered).toEqual([]);
  });
});
