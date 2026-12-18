import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import {
  COAST,
  ROAD_WIDTH,
  VDX_SITE,
  coastZ,
  creekCentreX,
  isWater,
  nearVdx,
  szrZ,
} from './geography';
import { STYLE } from './districts';
import { SHAPES, planCity } from './plan';
import { CRUISE_END_S, CRUISE_START_S } from '../../../model/motion';
import { worldX } from '../../../model/route';

const SEED = 20261214;
const MAX = { towers: 1800, low: 4500, pieces: 10000, palms: 1500 } as const;
const CRUISE = { from: worldX(CRUISE_START_S), to: worldX(CRUISE_END_S) } as const;
const TALL_M = 60;
const plan = runNow(planCity(SEED));
const towers = (['stepped', 'taper', 'prism'] as const).flatMap((shape) => plan.shapes[shape]);
const grounded = SHAPES.filter((shape) => shape !== 'spire').flatMap((shape) =>
  plan.shapes[shape].filter((item) => item.y === 0),
);

describe('geography', () => {
  it('runs the coast from the airport side to the Marina', () => {
    expect(Math.abs(coastZ(0) - COAST.z0)).toBeLessThanOrEqual(COAST.wave);
    expect(Math.abs(coastZ(COAST.x1) - COAST.z1)).toBeLessThanOrEqual(COAST.wave);
  });

  it('keeps the route dry while low and puts water in the sea and the creek', () => {
    for (let x = 0; x <= 7000; x += 50) {
      if (x < CRUISE.from || x > CRUISE.to) expect(isWater(x, 0)).toBe(false);
    }
    expect(isWater(3000, coastZ(3000) + 200)).toBe(true);
    expect(isWater(creekCentreX(-2000), -2000)).toBe(true);
  });

  it('bends the main road toward the Marina pad', () => {
    expect(szrZ(0)).toBeLessThan(szrZ(7000));
  });
});

describe('planCity', () => {
  it('is deterministic for a seed', () => {
    const again = runNow(planCity(SEED));
    SHAPES.forEach((shape) => expect(again.shapes[shape].length).toBe(plan.shapes[shape].length));
  });

  it('stays inside the instance budget', () => {
    expect(towers.length + plan.shapes.block.filter((item) => item.h > TALL_M).length).toBeLessThan(
      MAX.towers,
    );
    const low = plan.shapes.block.filter(
      (item) => item.y === 0 && item.style !== STYLE.plain && item.h < TALL_M,
    );
    expect(low.length).toBeLessThan(MAX.low);
    expect(plan.shapes.block.length + plan.shapes.wall.length).toBeLessThan(MAX.pieces);
    expect(plan.shapes.palm.length).toBeLessThan(MAX.palms);
  });

  it('leaves the route road, the pads and the water clear', () => {
    grounded.forEach((item) => {
      const onRoute = Math.abs(item.z) < ROAD_WIDTH.route / 2 && item.x > 0 && item.x < 7000;
      expect(onRoute && item.style !== STYLE.palm).toBe(false);
      expect(nearVdx(item.x, item.z, -1)).toBe(false);
      expect(isWater(item.x, item.z)).toBe(false);
    });
  });

  it('gives every building a real size', () => {
    grounded.forEach((item) => {
      expect(item.w).toBeGreaterThan(0.5);
      expect(item.d).toBeGreaterThan(0.5);
      expect(item.h).toBeGreaterThan(0.2);
    });
    expect(VDX_SITE.deck).toBeGreaterThan(0);
  });
});
