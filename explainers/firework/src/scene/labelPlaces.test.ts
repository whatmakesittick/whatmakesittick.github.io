import { describe, expect, it } from 'vitest';
import { PACKING_IDS } from '../ids';
import { FUSE_PATH, SHEET } from '../model/geometry';
import { isFlat, starList } from '../model/packing';
import { sheetPlace } from './labelPlaces';

describe('firework label places', () => {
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
});
