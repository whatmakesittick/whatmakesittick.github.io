import { describe, expect, it } from 'vitest';
import { ENGINE_IDS, PART_IDS, PIECE_IDS, REGION_IDS } from '../ids';
import {
  BOOSTER,
  CABIN,
  CONE,
  CORE,
  ENGINE_PLACES,
  GROUND_Y,
  LAUNCHER,
  LEFT_LABEL_PARTS,
  MODULE,
  PIECE_PIVOTS,
  REGIONS,
  TOWER,
  UPPER,
  VIEW_DIRECTIONS,
  shapeOf,
} from './scale';

describe('scale', () => {
  it('stacks the rocket without gaps, 98.3 metres above the engine exits', () => {
    expect(CORE.engineSection[1]).toBe(CORE.hydrogen[0]);
    expect(CORE.hydrogen[1]).toBe(CORE.ring[0]);
    expect(CORE.ring[1]).toBe(CORE.oxygen[0]);
    expect(CORE.oxygen[1]).toBe(CORE.forwardSkirt[0]);
    expect(CORE.forwardSkirt[1]).toBe(CONE.span[0]);
    expect(CONE.span[1]).toBeLessThan(UPPER.span[1]);
    expect(MODULE.body[1]).toBe(CABIN.span[0]);
    expect(TOWER.span[1]).toBe(98.3);
  });

  it('keeps the boosters clear of the core', () => {
    expect(BOOSTER.offset - BOOSTER.radius).toBeGreaterThan(CORE.radius);
    expect(BOOSTER.segments.at(-1)).toBe(BOOSTER.star[1]);
  });

  it('puts each engine in its own corner', () => {
    expect(new Set(ENGINE_IDS.map((id) => ENGINE_PLACES[id].join())).size).toBe(4);
  });

  it('stands the launch tower on the ground, behind the rocket and higher than it', () => {
    expect(GROUND_Y).toBe(-66);
    expect(LAUNCHER.tower.z).toBeLessThan(-LAUNCHER.tower.side);
    expect(LAUNCHER.tower.top).toBeGreaterThan(TOWER.span[1]);
  });

  it('has a pivot for every piece, a box and a direction for every view', () => {
    PIECE_IDS.forEach((piece) => expect(PIECE_PIVOTS[piece][0]).toBeGreaterThan(0));
    REGION_IDS.forEach((id) => {
      Object.values(REGIONS[id].box).forEach(([low, high]) => expect(low).toBeLessThan(high));
      const { wide, tall } = VIEW_DIRECTIONS[id];
      [wide, tall].forEach((direction) => expect(Math.hypot(...direction)).toBeGreaterThan(0.9));
    });
  });

  it('names left labels once and knows wide from tall', () => {
    expect(new Set(LEFT_LABEL_PARTS).size).toBe(LEFT_LABEL_PARTS.length);
    LEFT_LABEL_PARTS.forEach((part) => expect(PART_IDS).toContain(part));
    expect(shapeOf(1200, 800)).toBe('wide');
    expect(shapeOf(390, 664)).toBe('tall');
  });
});
