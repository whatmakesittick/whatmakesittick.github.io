import { describe, expect, it } from 'vitest';
import { MAGNET, PLASMA, RING_COILS, VESSEL, WALL } from '../constants';
import { magnetInside, magnetOutside, wedgeHalfThickness } from './magnetOutline';
import { inboardEdge, legs, outboardEdge, plasmaEdge } from './plasmaOutline';
import { arcLengths, mirrored, normals, offset, roundCorners } from './profile';
import { cutFaces, revolve, stripQuads } from './revolve';

const extent = (values: readonly number[]) => [Math.min(...values), Math.max(...values)] as const;

describe('plasma outline', () => {
  it('spans the published width', () => {
    const [inside, outside] = extent(plasmaEdge(24).map(([r]) => r));
    expect(inside).toBeCloseTo(PLASMA.inboard, 2);
    expect(outside).toBeCloseTo(PLASMA.outboard, 2);
  });

  it('meets itself at the crossing points, where all four legs start', () => {
    const cross = [PLASMA.cross.r, PLASMA.cross.z];
    expect(outboardEdge(12).at(-1)).toEqual(cross);
    expect(inboardEdge(12).at(-1)).toEqual(cross);
    expect(legs(8).innerTop[0]).toEqual(cross);
    expect(legs(8).outerBottom[0]).toEqual([cross[0], -PLASMA.cross.z]);
  });

  it('runs straight through the crossing point', () => {
    const inner = inboardEdge(200);
    const [before = [0, 0], cross = [0, 0]] = inner.slice(-2);
    const after = legs(200).outerTop[1] ?? [0, 0];
    const arriving = Math.atan2(cross[1] - before[1], cross[0] - before[0]);
    const leaving = Math.atan2(after[1] - cross[1], after[0] - cross[0]);
    expect(Math.abs(arriving - leaving)).toBeLessThan(0.05);
  });
});

describe('magnet', () => {
  it('has the published outer size', () => {
    const outline = magnetOutside(0, 12);
    const [left, right] = extent(outline.map(([r]) => r));
    const [low, high] = extent(outline.map(([, z]) => z));
    expect(right - left).toBeCloseTo(3, 1);
    expect(high - low).toBeCloseTo(4.32, 1);
    expect(magnetInside(0, 12)).toHaveLength(outline.length);
  });

  it('fills the column inside and leaves gaps outside', () => {
    const shareAt = (r: number) => (2 * wedgeHalfThickness(r)) / (r * MAGNET.spacing);
    expect(shareAt(MAGNET.innerLeg.inside)).toBeGreaterThan(0.95);
    expect(shareAt(MAGNET.outerLeg.outside)).toBeLessThan(0.35);
  });
});

describe('profiles', () => {
  const vessel = mirrored(roundCorners(VESSEL.outline, VESSEL.corners, 6));

  it('nests wall, vessel and ring coils without touching', () => {
    const wall = roundCorners(WALL.outline, WALL.corners, 6);
    expect(Math.min(...wall.map(([r]) => r))).toBeGreaterThan(1.095 + VESSEL.wallInboard);
    const [, , , , upper, lower] = RING_COILS;
    expect(upper && lower && upper.r[0] > 1.93).toBe(true);
  });

  it('offsets to the left of travel by the asked distance', () => {
    const line = [
      [1, 0],
      [1, 1],
    ] as const;
    expect(normals(line)[0]).toEqual([1, -0]);
    expect(offset(line, () => 0.1)[0]?.[0]).toBeCloseTo(1.1);
    expect(arcLengths(line)).toEqual([0, 1]);
    expect(vessel[0]?.[1]).toBeCloseTo(-(vessel.at(-1)?.[1] ?? 0));
  });

  it('revolves with windows and closes the cut on both ends', () => {
    const line = [
      [1, 0],
      [1, 1],
      [1, 2],
    ] as const;
    const whole = revolve(line, { from: 0, to: Math.PI, segments: 4 });
    const holed = revolve(line, { from: 0, to: Math.PI, segments: 4, skip: (_, z) => z > 1 });
    expect(whole.index?.count).toBe(48);
    expect(holed.index?.count).toBe(24);
    const cut = cutFaces(
      stripQuads(
        line,
        offset(line, () => 0.1),
      ),
    );
    expect(cut.index?.count).toBe(24);
    const side = cut.toNonIndexed();
    side.computeVertexNormals();
    const normal = side.getAttribute('normal');
    for (let index = 0; index < normal.count; index += 1)
      expect(normal.getX(index)).toBeCloseTo(-1);
  });
});
