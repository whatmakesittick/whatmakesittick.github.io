import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Bin, pose } from './bin';
import type { Look } from './bin';

const LOOK: Look = { color: '#ffffff', roughness: 0.5, metalness: 0.25, heat: 0.75 };

describe('bin', () => {
  it('stretches a strut from one point to the other', () => {
    const geometry = new Bin().strut(LOOK, [1, 2, 3], [1, 6, 3], 0.1).build();
    geometry.computeBoundingBox();
    expect(geometry.boundingBox?.min.y).toBeCloseTo(2);
    expect(geometry.boundingBox?.max.y).toBeCloseTo(6);
  });

  it('keeps normals of unit length and carries the surface of the look', () => {
    const geometry = new Bin().box(LOOK, [0, 0, 0], [4, 1, 2], { soft: 0.1 }).build();
    const normal = geometry.getAttribute('normal');
    const surface = geometry.getAttribute('surface');
    for (let i = 0; i < normal.count; i += 1) {
      expect(new Vector3().fromBufferAttribute(normal, i).length()).toBeCloseTo(1, 4);
      expect([surface.getX(i), surface.getY(i), surface.getZ(i)]).toEqual([0.5, 0.25, 0.75]);
    }
  });

  it('keeps a soft box inside its size', () => {
    const geometry = new Bin().box(LOOK, [0, 0, 0], [4, 1, 2], { soft: 0.1 }).build();
    geometry.computeBoundingBox();
    const size = geometry.boundingBox?.getSize(new Vector3());
    [4, 1, 2].forEach((value, axis) => expect(size?.getComponent(axis)).toBeCloseTo(value));
  });

  it('shares one store between nested frames', () => {
    const bin = new Bin();
    bin
      .at(pose([10, 0, 0]))
      .at(pose([0, 5, 0]))
      .box(LOOK, [0, 0, 0], [1, 1, 1]);
    const geometry = bin.build();
    geometry.computeBoundingBox();
    expect(geometry.boundingBox?.getCenter(new Vector3()).toArray()).toEqual([10, 5, 0]);
  });
});
