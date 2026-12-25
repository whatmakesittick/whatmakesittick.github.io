import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { BAY, ISLANDS, SLAB, eastCoastX, westCoastX } from '../../model/layout';
import { latToZ, lonToX, zToLat } from '../../model/scale';
import { desertAt, eastLandY } from './eastLand';
import { UNDER_THE_LAND } from './faceLines';
import { eastGrid, wallStrips, westGrid } from './landGrids';
import { seaGrid } from './seaGrid';
import { westLandY } from './westLand';

const HIGHEST_SEA = { east: 0.2, west: 0.3 };
const LOWEST_SEA = { east: -0.52, west: -0.1 };
const ROWS = [-7.5, -6, -4.5, -3, -1.5, 0, 1.5, 3, 4.4];

describe('the land', () => {
  it('leaves no gap between the sea and the coast at any sea level', () => {
    ROWS.forEach((z) => {
      const coast = eastCoastX(zToLat(z));
      expect(eastLandY(coast + UNDER_THE_LAND, z)).toBeGreaterThan(HIGHEST_SEA.east * 0.4);
      expect(eastLandY(coast - UNDER_THE_LAND, z)).toBeLessThan(LOWEST_SEA.east + 0.1);
    });
    ROWS.filter((z) => z <= 0).forEach((z) => {
      const coast = westCoastX(zToLat(z));
      expect(westLandY(coast - UNDER_THE_LAND, z)).toBeGreaterThan(HIGHEST_SEA.west * 0.9);
      expect(westLandY(coast + UNDER_THE_LAND * 1.5, z)).toBeLessThan(LOWEST_SEA.west);
    });
  });

  it('stands high in the Andes, low in Panama and dry in the south', () => {
    const highest = (lat: number) => {
      const z = latToZ(lat);
      const coast = eastCoastX(lat);
      const steps = Array.from({ length: 40 }, (_, step) => coast + step * 0.05);
      return Math.max(...steps.map((x) => eastLandY(x, z)));
    };
    expect(highest(-3)).toBeGreaterThan(highest(8.4) + 0.4);
    expect(desertAt(eastCoastX(-6) + 0.2, latToZ(-6))).toBeGreaterThan(0.9);
    expect(desertAt(eastCoastX(3) + 0.2, latToZ(3))).toBe(0);
  });

  it('raises every island out of the sea', () => {
    ISLANDS.forEach(({ lonE, latN }) => {
      expect(westLandY(lonToX(lonE), latToZ(latN))).toBeGreaterThan(HIGHEST_SEA.west);
    });
  });

  it('builds finite grids inside the slab', () => {
    [runNow(eastGrid(2)), runNow(westGrid(2)), wallStrips(), seaGrid(2)].forEach((geometry) => {
      const { array } = geometry.getAttribute('position');
      expect(Array.from(array).every((value) => Number.isFinite(value))).toBe(true);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox ?? {};
      expect(min?.x).toBeGreaterThan(SLAB.west - 0.05);
      expect(max?.x).toBeLessThan(SLAB.east + 0.05);
      expect(max?.z).toBeLessThan(BAY.south + 0.05);
      geometry.dispose();
    });
  });
});
