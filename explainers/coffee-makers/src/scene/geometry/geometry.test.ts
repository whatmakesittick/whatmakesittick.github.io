import { LineCurve3, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { levelAtVolume, levelTable } from './levels';
import { halfSolid, polygonArea, revolve } from './revolve';
import type { Profile } from './revolve';
import { bentPath, pipeShell, rod, thinning } from './sweep';

const CUP: Profile = [
  [0, 0],
  [0.05, 0],
  [0.05, 0.1],
  [0, 0.1],
];

function facesPointAlongNormals(geometry: BufferGeometry): boolean {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const index = geometry.getIndex();
  if (!index) return false;
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let at = 0; at < index.count; at += 3) {
    const [i, j, k] = [index.getX(at), index.getX(at + 1), index.getX(at + 2)];
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, j).sub(a);
    c.fromBufferAttribute(position, k).sub(a);
    const face = b.cross(c);
    if (face.lengthSq() < 1e-14) continue;
    n.fromBufferAttribute(normal, i);
    if (face.dot(n) < 0) return false;
  }
  return true;
}

describe('scene geometry', () => {
  it('winds revolved faces along their normals', () => {
    expect(facesPointAlongNormals(revolve(CUP, { sides: 12 }))).toBe(true);
    expect(facesPointAlongNormals(revolve(CUP, { sides: 8, facets: true }))).toBe(true);
  });

  it('keeps a half solid behind the section plane', () => {
    const geometry = halfSolid(CUP, { sides: 12 });
    geometry.computeBoundingBox();
    expect(geometry.boundingBox?.max.z).toBeCloseTo(0, 6);
    expect(facesPointAlongNormals(geometry)).toBe(true);
  });

  it('winds a bent pipe along its normals', () => {
    const path = bentPath(
      [
        [0, 0, 0],
        [0.1, 0, 0],
        [0.1, 0.1, 0],
      ],
      0.02,
    );
    expect(facesPointAlongNormals(pipeShell(path, 0.004, 0.003))).toBe(true);
  });

  it('thins a tapered rod from its full width down to the tail', () => {
    const fall = new LineCurve3(new Vector3(0, 0.1, 0), new Vector3(0, 0, 0));
    const stream = rod(fall, 0.002, { segments: 4, taper: thinning(0.5, 3) });
    const position = stream.getAttribute('position');
    const widthAt = (height: number) =>
      Math.max(
        ...Array.from({ length: position.count }, (_, index) => index)
          .filter((index) => Math.abs(position.getY(index) - height) < 1e-6)
          .map((index) => Math.hypot(position.getX(index), position.getZ(index))),
      );
    expect(widthAt(0.1)).toBeCloseTo(0.002, 6);
    expect(widthAt(0)).toBeCloseTo(0.001, 6);
    expect(widthAt(0.05)).toBeLessThan(0.0012);
    expect(facesPointAlongNormals(stream)).toBe(true);
  });

  it('turns a volume into the height that holds it', () => {
    const wall: Profile = [
      [0.05, 0],
      [0.05, 0.1],
    ];
    const table = levelTable(wall, (radius) => Math.PI * radius * radius);
    const halfVolume = Math.PI * 0.05 * 0.05 * 0.05 * 1e6;
    expect(levelAtVolume(table, halfVolume)).toBeCloseTo(0.05, 4);
    expect(polygonArea(0.5, 4)).toBeCloseTo(1, 6);
  });
});
