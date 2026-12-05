import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import {
  coveredFromAbove,
  hiddenFromAbove,
  seeThroughFade,
  submergedFade,
  submergedPathM,
} from './submergedFade';

describe('submergedFade', () => {
  it('is fully visible at the surface', () => {
    expect(submergedFade(0)).toBe(1);
  });

  it('fades with the path under water', () => {
    expect(submergedFade(2)).toBeGreaterThan(0.2);
    expect(submergedFade(2)).toBeLessThan(0.3);
    expect(submergedFade(5)).toBeLessThan(0.04);
  });

  it('lengthens the path for a slanted view and caps grazing rays', () => {
    expect(submergedPathM(1, 0.5)).toBe(2);
    expect(submergedPathM(1, 0.001)).toBeCloseTo(1 / 0.12);
  });

  it('hides a point from above once the body there has faded', () => {
    const above = new Vector3(0, 20, 0);
    expect(hiddenFromAbove(new Vector3(0, -1, 0), above)).toBe(false);
    expect(hiddenFromAbove(new Vector3(0, -4, 0), above)).toBe(true);
    expect(hiddenFromAbove(new Vector3(60, -1, 0), above)).toBe(true);
    expect(hiddenFromAbove(new Vector3(0, 0.5, 0), above)).toBe(false);
  });

  it('never hides a point seen from under the surface', () => {
    expect(hiddenFromAbove(new Vector3(0, -40, 0), new Vector3(0, -2, 0))).toBe(false);
  });

  it('lets the see-through views fade slower: clear at 1 to 2 m, dim at 5 m, gone by 10 m', () => {
    expect(seeThroughFade(1)).toBe(1);
    expect(seeThroughFade(2)).toBeGreaterThan(0.65);
    expect(seeThroughFade(5)).toBeGreaterThan(0.2);
    expect(seeThroughFade(5)).toBeLessThan(0.3);
    expect(seeThroughFade(10)).toBeLessThan(0.05);
  });

  it('hides a see-through point from above only after the longer fade', () => {
    const above = new Vector3(0, 20, 0);
    expect(hiddenFromAbove(new Vector3(0, -4, 0), above, seeThroughFade)).toBe(false);
    expect(hiddenFromAbove(new Vector3(0, -8, 0), above, seeThroughFade)).toBe(true);
  });

  it('covers a point in the air from above, where her skin is solid', () => {
    const above = new Vector3(0, 20, 0);
    expect(coveredFromAbove(new Vector3(0, 0.5, 0), above)).toBe(true);
    expect(coveredFromAbove(new Vector3(0, -0.5, 0), above)).toBe(false);
    expect(coveredFromAbove(new Vector3(0, 0.5, 0), new Vector3(0, -2, 0))).toBe(false);
  });
});
