import { describe, expect, it } from 'vitest';
import { AREA_SHAPE_IDS } from '../ids';
import {
  FUSE_PATH,
  PATTERN,
  INNER,
  OUTER,
  SHEET,
  SHELL,
  SHELL_INSIDE,
  SHELL_ON_STAND,
  STAR_CUT_SCALE,
  TUBE,
  pairPlace,
  starPlace,
} from './geometry';

const WIDEST_BURST_REACH = 78;

describe('geometry', () => {
  it('packs every layer inside the case', () => {
    expect(OUTER.orbit + OUTER.size / 2).toBeLessThanOrEqual(SHELL_INSIDE);
    expect(INNER.orbit + INNER.size / 2).toBeLessThan(OUTER.orbit - OUTER.size / 2);
    expect(PATTERN.reach + PATTERN.size / 2).toBeLessThanOrEqual(SHEET.radius);
    expect(SHEET.radius).toBeLessThan(SHELL_INSIDE);
  });

  it('keeps the shell off the table and the tube walls', () => {
    expect(SHELL_ON_STAND[1] + FUSE_PATH.bottom).toBeGreaterThan(0);
    expect(TUBE.shellStart + FUSE_PATH.bottom).toBeGreaterThan(0);
    expect(TUBE.bore).toBeGreaterThan(2 * SHELL.radius);
  });

  it('hangs the shell and the star clear of the burst', () => {
    AREA_SHAPE_IDS.forEach((shape) => {
      const [shellX, shellY] = pairPlace(shape);
      const [starX, starY] = starPlace(shape);
      const starRadius = (OUTER.size / 2) * STAR_CUT_SCALE;
      expect(Math.hypot(shellX, shellY)).toBeGreaterThan(SHELL.radius + WIDEST_BURST_REACH);
      expect(Math.hypot(starX, starY)).toBeGreaterThan(starRadius + WIDEST_BURST_REACH);
    });
  });
});
