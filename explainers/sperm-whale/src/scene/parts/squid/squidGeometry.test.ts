import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { ANIMATION_ATTRIBUTES, buildSquidGeometry } from './squidGeometry';

const MAX_TRIANGLES = 3000;

function faceAgreement(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const index = geometry.getIndex();
  if (!index) throw new Error('expected an indexed geometry');
  const [a, b, c, face, mean] = [
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
  ];
  let agreeing = 0;
  let counted = 0;
  for (let i = 0; i < index.count; i += 3) {
    const [ia, ib, ic] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    a.fromBufferAttribute(position, ia);
    b.fromBufferAttribute(position, ib);
    c.fromBufferAttribute(position, ic);
    face.crossVectors(b.clone().sub(a), c.clone().sub(a));
    if (face.lengthSq() < 1e-14) continue;
    mean
      .fromBufferAttribute(normal, ia)
      .add(new Vector3().fromBufferAttribute(normal, ib))
      .add(new Vector3().fromBufferAttribute(normal, ic));
    counted++;
    if (face.dot(mean) > 0) agreeing++;
  }
  return agreeing / counted;
}

describe('buildSquidGeometry', () => {
  const geometry = buildSquidGeometry();
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;

  it('is about one metre long with the mantle tip at 0.5 m', () => {
    expect(box).not.toBeNull();
    expect(box!.max.x).toBeCloseTo(0.5, 2);
    expect(box!.max.x - box!.min.x).toBeGreaterThan(0.9);
    expect(box!.max.x - box!.min.x).toBeLessThan(1.1);
  });

  it('stays under the triangle budget', () => {
    expect(geometry.getIndex()!.count / 3).toBeLessThan(MAX_TRIANGLES);
  });

  it('carries every animation attribute', () => {
    for (const name of ANIMATION_ATTRIBUTES) {
      const attribute = geometry.getAttribute(name);
      expect(attribute.itemSize).toBe(1);
      expect(attribute.count).toBe(geometry.getAttribute('position').count);
    }
  });

  it('winds faces to match their normals', () => {
    expect(faceAgreement(geometry)).toBeGreaterThan(0.97);
  });
});
