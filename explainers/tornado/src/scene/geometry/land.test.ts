import { describe, expect, it } from 'vitest';
import { FLAT, landGeometry, landOf } from './land';
import type { HeightGrids } from './land';
import { loadGrids } from './prairie';
import { besideRoad, roadX } from './road';

describe('landOf', () => {
  const slope: HeightGrids = {
    ...FLAT,
    near: { side: 2, heights: Float32Array.from([0, 100, 0, 100]) },
  };

  it('reads rows from north to south and columns from west to east', () => {
    const landAt = landOf(slope);
    expect(landAt(1000, -2500)).toBeCloseTo(75, 3);
    expect(landAt(-1900, 900)).toBeCloseTo(2.5, 3);
  });

  it('lets the near land run out into the far land', () => {
    expect(landOf(slope)(4000, 0)).toBe(0);
  });

  it('carries the real hills with the tornado at their level', async () => {
    const landAt = landOf(await loadGrids());
    expect(Math.abs(landAt(0, 0))).toBeLessThan(6);
    expect(landAt(0, 1000)).toBeGreaterThan(10);
    expect(landAt(0, -2500)).toBeLessThan(-40);
  });

  it('lays the road level from edge to edge', async () => {
    const landAt = landOf(await loadGrids());
    const [west, east] = [-4, 4].map((off) => landAt(...besideRoad(1500, off)));
    expect(west).toBeCloseTo(east, 1);
  });
});

describe('roadX', () => {
  it('runs from the south-west to the north-north-east past the tornado', () => {
    expect(roadX(2000)).toBeLessThan(-1000);
    expect(roadX(-2000)).toBeGreaterThan(300);
    expect(roadX(9000)).toBe(roadX(8000));
  });
});

describe('landGeometry', () => {
  it('spreads its rings from the feet to the horizon', () => {
    const places = landGeometry([5, 8]).getAttribute('position');
    expect(places.count).toBe(41);
    expect(places.getX(1)).toBeCloseTo(0.8);
    expect(places.getX(33)).toBeCloseTo(170_000, 0);
  });
});
