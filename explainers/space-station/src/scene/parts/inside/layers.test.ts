import { Matrix4, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { CabinBin, CabinPen } from './cabinBin';
import { CABIN_IDS, cabinOf } from './cabins';
import { buildLayers, buildLining, hullPatch } from './layers';

function backwardFaces(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const index = geometry.getIndex();
  const read = (at: number) => new Vector3().fromBufferAttribute(position, index?.getX(at) ?? 0);
  let wrong = 0;
  for (let i = 0; i < (index?.count ?? 0); i += 3) {
    const [a, b, c] = [read(i), read(i + 1), read(i + 2)];
    const face = b.sub(a).cross(c.sub(a));
    const wanted = new Vector3().fromBufferAttribute(normal, index?.getX(i) ?? 0);
    if (face.length() > 1e-9 && face.dot(wanted) <= 0) wrong += 1;
  }
  return wrong;
}

describe('the cut hull', () => {
  it('turns every face to the side it is seen from', () => {
    const bin = new CabinBin();
    CABIN_IDS.map(cabinOf).forEach((cabin) => {
      const pen = new CabinPen(bin, cabin.frame, cabin.across);
      buildLayers(pen, cabin);
      buildLining(pen, cabin);
    });
    expect(backwardFaces(bin.build())).toBe(0);
  });

  it('puts the angle towards the reader on the near side', () => {
    const near = hullPatch(2, [0, 1], [Math.PI / 2 - 0.05, Math.PI / 2 + 0.05]);
    expect(near.getAttribute('position').getZ(0)).toBeCloseTo(-2, 1);
  });
});

describe('cabin frames', () => {
  it('look at the cut side with their negative z', () => {
    const towards = (id: 'harmony' | 'kibo') =>
      new Vector3(0, 0, -1).transformDirection(new Matrix4().extractRotation(cabinOf(id).frame));
    expect(towards('harmony').toArray()).toEqual([0, 0, -1]);
    expect(towards('kibo').toArray()).toEqual([-1, 0, 0]);
  });
});
