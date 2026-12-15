import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { SITE } from '../../../model/layout';
import { paintSteps, riverAt, surfaceAt } from './paint';
import type { PaintJob } from './paint';
import { highwayZ, warpAt, WARPS } from './plan';

const JOB: PaintJob = {
  id: 'tile',
  size: 64,
  ground: '#8a7a5c',
  sea: '#2f5670',
  sun: [-0.56, 0.19, 0.8],
  shade: 0.5,
  land: 1,
  scheme: 'dark',
};
const WATER = 3;
const OPEN_SEA = 0.95;
const STEPPED_SIZE = 256;

function brightness(sample: readonly number[]): number {
  return (sample[0] + sample[1] + sample[2]) / 3;
}

describe('site painter', () => {
  it('paints open sea beyond the beach and dry concrete on the pad', () => {
    expect(surfaceAt(JOB, 3000, 0)[WATER]).toBeGreaterThan(OPEN_SEA);
    expect(surfaceAt(JOB, 15000, -12000)[WATER]).toBeGreaterThan(OPEN_SEA);
    const pad = surfaceAt(JOB, 40, -50);
    expect(pad[WATER]).toBe(0);
    expect(brightness(pad)).toBeGreaterThan(0.5);
  });

  it('keeps the dunes dry and the road dark', () => {
    expect(surfaceAt(JOB, SITE.dunes[0] + 20, 0)[WATER]).toBeLessThan(0.1);
    const asphalt = surfaceAt(JOB, -1003, highwayZ(-1003) + 2);
    expect(brightness(asphalt)).toBeLessThan(0.3);
  });

  it('puts a river to the south and a lagoon to the north', () => {
    expect(surfaceAt(JOB, -5000, riverAt(-5000))[WATER]).toBeGreaterThan(0.8);
    const lagoon = [-4000, -6000, -8000].flatMap((x) =>
      [-9000, -12000, -15000].map((z) => surfaceAt(JOB, x, z)[WATER]),
    );
    expect(lagoon.filter((water) => water > 0.8).length).toBeGreaterThan(lagoon.length / 2);
  });

  it('darkens the ground in the shadow of the tank farm', () => {
    const [x, , z] = SITE.tankFarm;
    const away = [-JOB.sun[0] / JOB.sun[1], -JOB.sun[2] / JOB.sun[1]];
    const shaded = surfaceAt(JOB, x - 18 + away[0] * 20, z - 14 + away[1] * 20);
    const lit = surfaceAt({ ...JOB, shade: 0 }, x - 18 + away[0] * 20, z - 14 + away[1] * 20);
    expect(brightness(shaded)).toBeLessThan(brightness(lit));
  });

  it('warps the tile so the pad gets the most texels and the edges meet the tile border', () => {
    expect(warpAt(WARPS.tile, 0)).toBeCloseTo(-SITE.siteTile / 2, 6);
    expect(warpAt(WARPS.tile, 1)).toBeCloseTo(SITE.siteTile / 2, 6);
    expect(warpAt(WARPS.disc, 1)).toBeCloseTo(SITE.groundRadius, 3);
    expect(warpAt(WARPS.tile, 0.55) - warpAt(WARPS.tile, 0.5)).toBeLessThan(SITE.padHalf);
  });

  it('paints every texture in small steps', () => {
    const steps = paintSteps({ ...JOB, id: 'detail', size: STEPPED_SIZE });
    let count = 0;
    let step = steps.next();
    while (!step.done) {
      count += 1;
      step = steps.next();
    }
    expect(count).toBeGreaterThan(1);
    expect(step.value.length).toBe(STEPPED_SIZE * STEPPED_SIZE * 4);
    expect(runNow(paintSteps({ ...JOB, id: 'disc' })).length).toBe(JOB.size * JOB.size * 4);
  });
});
