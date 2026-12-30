import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { SKINS } from '../finishes';
import { Solids } from './solids';

function outwards(geometry: BufferGeometry, centre: Vector3): boolean {
  const { index, attributes } = geometry;
  if (!index) return false;
  const corner = (at: number) =>
    new Vector3().fromBufferAttribute(attributes.position, index.getX(at));
  return Array.from({ length: index.count / 3 }, (_, face) => face * 3).every((face) => {
    const [a, b, c] = [corner(face), corner(face + 1), corner(face + 2)];
    const normal = b.sub(a).cross(c.sub(a));
    const shaded = new Vector3().fromBufferAttribute(attributes.normal, index.getX(face));
    return normal.dot(a.sub(centre)) > -1e-9 && normal.dot(shaded) >= -1e-9;
  });
}

describe('solids', () => {
  it('face outwards', () => {
    const box = new Solids().box([0, 0, 0], [2, 4, 2], SKINS.plaster).build();
    const rod = new Solids().rod([0, 0, 0], [1, 2, 3], 0.2, SKINS.frame).build();
    const drum = new Solids()
      .turned(
        [
          [2, 0],
          [1, 3],
        ],
        12,
        SKINS.plaster,
      )
      .build();
    expect(outwards(box, new Vector3(0, 2, 0))).toBe(true);
    expect(outwards(rod, new Vector3(0.5, 1, 1.5))).toBe(true);
    expect(outwards(drum, new Vector3(0, 1.5, 0))).toBe(true);
  });

  it('stand where they are put, turned about the upright', () => {
    const { position } = new Solids()
      .from([10, 5, -3], Math.PI / 2)
      .face(
        [
          [1, 0, 0],
          [1, 1, 0],
          [2, 1, 0],
        ],
        SKINS.frame,
      )
      .build().attributes;
    const first = new Vector3().fromBufferAttribute(position, 0);
    expect(first.distanceTo(new Vector3(10, 5, -4))).toBeCloseTo(0);
  });
});
