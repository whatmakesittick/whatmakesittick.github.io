import { describe, expect, it } from 'vitest';
import { RIM, VENTS } from '../../model';
import { COLLAR } from '../shaders/glsl';
import { collarGrid } from './landGrid';

const FINEST = 0.036;
const INDEX_LIMIT = 65_536;

describe('the fine ground around the vents', () => {
  it('holds the whole rim of both vents', () => {
    Object.values(VENTS).forEach(([x, , z]) => {
      expect(x - RIM.reach).toBeGreaterThan(COLLAR.west);
      expect(x + RIM.reach).toBeLessThan(COLLAR.east);
      expect(z - RIM.reach).toBeGreaterThan(COLLAR.north);
      expect(z + RIM.reach).toBeLessThan(COLLAR.south);
    });
  });

  it('reaches from edge to edge and has a row on the cut', () => {
    const geometry = collarGrid(FINEST);
    const places = geometry.getAttribute('position');
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect([min.x, min.z, max.x, max.z]).toEqual(
      [COLLAR.west, COLLAR.north, COLLAR.east, COLLAR.south].map(Math.fround),
    );
    const rows = Array.from({ length: places.count }, (_, index) => places.getZ(index));
    expect(rows).toContain(0);
    expect(places.count).toBeLessThan(INDEX_LIMIT);
  });
});
