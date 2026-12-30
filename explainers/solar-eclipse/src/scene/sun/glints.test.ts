import { Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { loadRim } from '../worlds';
import { OPENING, assemblyStateOf, beadsAt } from '../../model';
import type { SunReading } from '../../ids';
import { MOST_GLINTS, brightestOf, canGlint, glintsOf, lightOf, placeGlints } from './glints';

function readingAt(unit: number): SunReading {
  const { sun } = assemblyStateOf({ ...OPENING, sight: 'sun', preset: 'corona' }, unit);
  if (!sun) throw new Error('no reading of the Sun');
  return sun;
}

const rim = await loadRim();
const beadsOf = ({ look, zenithAngle }: SunReading) => beadsAt(rim, look, zenithAngle);
const slots = Array.from({ length: MOST_GLINTS }, () => new Vector4());

describe('the glare of the beads', () => {
  it('cuts the crescent into pieces that keep its light', () => {
    [33, 37, 39.5, 59.5, 65].forEach((unit) => {
      const beads = beadsOf(readingAt(unit));
      const glints = glintsOf(beads);
      const kept = glints.reduce((sum, { light }) => sum + light, 0);
      expect(glints.length).toBeLessThanOrEqual(MOST_GLINTS);
      expect(kept / lightOf(beads)).toBeGreaterThan(0.98);
      expect(kept / lightOf(beads)).toBeLessThan(1.0001);
    });
  });

  it('spreads the given power over the glints and empties the rest', () => {
    placeGlints(slots, glintsOf(beadsOf(readingAt(37))), 0.5);
    expect(slots.reduce((sum, { z }) => sum + z, 0)).toBeCloseTo(0.5);
    placeGlints(slots, [], 0.5);
    expect(slots.every(({ z }) => z === 0)).toBe(true);
  });

  it('looks for beads whenever there can be some', () => {
    for (let unit = 27; unit <= 73; unit += 0.25) {
      const reading = readingAt(unit);
      if (beadsOf(reading).length > 0) expect(canGlint(reading.look), `${unit}`).toBe(true);
    }
    expect(canGlint(readingAt(50).look)).toBe(false);
  });

  it('finds the brightest bead', () => {
    const beads = beadsOf(readingAt(37));
    expect(brightestOf(beads)?.light).toBe(Math.max(...beads.map(({ light }) => light)));
    expect(brightestOf([])).toBeNull();
  });
});
