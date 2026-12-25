import { describe, expect, it } from 'vitest';
import { TRUE_OCEAN_SCALE, TRUE_SKY_SCALE } from '../model/scale';
import { FLATTEN_SECONDS, Flattening } from './flattening';

describe('the flattening', () => {
  it('runs there and back in its own time', () => {
    const flattening = new Flattening(false);
    flattening.aim(true, false);
    flattening.advance(FLATTEN_SECONDS / 2);
    expect(flattening.isMoving).toBe(true);
    flattening.advance(FLATTEN_SECONDS / 2);
    expect(flattening.isFlat).toBe(true);
    expect(flattening.shape.ocean).toBeCloseTo(TRUE_OCEAN_SCALE);
    expect(flattening.shape.sky).toBeCloseTo(TRUE_SKY_SCALE);
    flattening.aim(false, false);
    flattening.advance(FLATTEN_SECONDS);
    expect(flattening.shape).toMatchObject({ ocean: 1, sky: 1, small: 1, edge: 0 });
  });

  it('loses the small things in the first third', () => {
    const flattening = new Flattening(false);
    flattening.aim(true, false);
    flattening.advance(FLATTEN_SECONDS * 0.34);
    expect(flattening.shape.small).toBe(0);
    expect(flattening.shape.ocean).toBeGreaterThan(0.3);
  });

  it('jumps when it is told to', () => {
    const flattening = new Flattening(false);
    flattening.aim(true, true);
    expect(flattening.isFlat).toBe(true);
    expect(flattening.advance(1)).toBe(false);
  });
});
