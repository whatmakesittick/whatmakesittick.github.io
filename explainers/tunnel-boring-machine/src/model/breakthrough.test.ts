import { describe, expect, it } from 'vitest';
import { SHAFT } from './layout';
import { FIRST_FALL_LUMPS, LUMP_SEEDS, lumpsAt, plugAt } from './breakthrough';

describe('breakthrough', () => {
  it('stays still, then dusts, bulges, cracks and falls', () => {
    expect(plugAt(112)).toMatchObject({ dust: 0, bulge: 0, crack: 0, fallen: 0, open: false });
    expect(plugAt(116).dust).toBeGreaterThan(0);
    expect(plugAt(123).bulge).toBeCloseTo(0.35, 6);
    expect(plugAt(127).crack).toBe(1);
    expect(plugAt(131).fallen).toBeCloseTo(0.25, 6);
    expect(plugAt(137)).toMatchObject({ fallen: 1, open: true, thickness: 0 });
    expect(plugAt(150).heap).toBeGreaterThan(0);
    expect(plugAt(152).heap).toBe(0);
  });

  it('drops the first lumps from the upper third and lands them all', () => {
    for (const seed of LUMP_SEEDS.slice(0, FIRST_FALL_LUMPS)) {
      expect(seed.release).toBeLessThan(131);
      expect(seed.y).toBeGreaterThan(2.5);
    }
    const landed = lumpsAt(140);
    expect(landed).toHaveLength(LUMP_SEEDS.length);
    for (const lump of landed) {
      expect(lump.landed).toBe(true);
      expect(lump.position[1]).toBeGreaterThan(SHAFT.floorY);
    }
  });
});
