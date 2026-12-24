import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { seededRandom } from '@core/random';
import { Bin } from './bin';
import type { Look } from './bin';
import { atlasCell, platedDrum, shapedDrum, wrappedLathe } from './plates';

const LOOK: Look = { color: '#ffffff', roughness: 0.4, metalness: 0.8 };

function windingAgrees(geometry: BufferGeometry): boolean {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const index = geometry.getIndex();
  const corner = (i: number) => new Vector3().fromBufferAttribute(position, index?.getX(i) ?? i);
  const count = index?.count ?? position.count;
  for (let i = 0; i < count; i += 3) {
    const face = corner(i + 1)
      .sub(corner(i))
      .cross(corner(i + 2).sub(corner(i)));
    const smooth = new Vector3().fromBufferAttribute(normal, index?.getX(i) ?? i);
    if (face.dot(smooth) <= 0) return false;
  }
  return true;
}

describe('plated drum', () => {
  const bin = new Bin();
  platedDrum(
    bin,
    LOOK,
    seededRandom(1),
    { from: 1, to: 5, radius: 2, endRadius: 1.5 },
    { around: 10, along: 3, segments: 2, tilt: 0.02, spread: 0.1, cells: [0, 5, 15] },
  );
  const geometry = bin.build();

  it('fills the length and the radius', () => {
    geometry.computeBoundingBox();
    expect(geometry.boundingBox?.min.y).toBeCloseTo(1);
    expect(geometry.boundingBox?.max.y).toBeCloseTo(5);
    expect(geometry.boundingBox?.max.x).toBeCloseTo(2);
  });

  it('faces outward', () => {
    expect(windingAgrees(geometry)).toBe(true);
  });

  it('counts atlas cells from the top left', () => {
    expect(atlasCell(0)).toEqual([0, 0.75]);
    expect(atlasCell(15)).toEqual([0.75, 0]);
  });
});

describe('shaped drum', () => {
  it('faces outward where the radius bulges', () => {
    const bulge = shapedDrum((along) => 1 + 0.3 * Math.sin(along * Math.PI), {
      from: 0,
      to: 1,
      rows: 6,
      columns: 12,
      repeat: [2, 1],
    });
    expect(windingAgrees(bulge)).toBe(true);
  });
});

describe('wrapped lathe', () => {
  it('lays the cloth by length and closes the seam', () => {
    const geometry = wrappedLathe(
      [
        [0, 1],
        [2, 1],
        [6, 1],
      ],
      8,
      2,
    );
    const uv = geometry.getAttribute('uv');
    expect([uv.getY(0), uv.getY(1), uv.getY(2)]).toEqual([0, 1, 3]);
    expect(uv.getX(uv.count - 1) % 1).toBe(0);
  });
});
