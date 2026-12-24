import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createFrame, curvePath, straightPath } from './path';
import { block, softBox } from './softBox';
import { drum } from './solids';
import { tubeGeometry } from './tube';
import type { BufferGeometry } from 'three';

function outwardShare(geometry: BufferGeometry, center: Vector3): number {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  let outward = 0;
  for (let i = 0; i < position.count; i += 1) {
    const away = new Vector3().fromBufferAttribute(position, i).sub(center);
    if (away.dot(new Vector3().fromBufferAttribute(normal, i)) > -1e-6) outward += 1;
  }
  return outward / position.count;
}

describe('solids', () => {
  it('point their normals outward', () => {
    expect(outwardShare(block(1, 2, 3), new Vector3())).toBe(1);
    expect(outwardShare(drum(0.5, 1), new Vector3(0, 0.5, 0))).toBe(1);
  });

  it('keep the asked size', () => {
    const box = softBox({ size: [1, 0.6, 0.4], round: 0.05, cell: 0.1, tile: 1 });
    box.computeBoundingBox();
    const size = box.boundingBox?.getSize(new Vector3());
    expect(size?.toArray().map((side) => Number(side.toFixed(4)))).toEqual([1, 0.6, 0.4]);
  });
});

describe('straightPath', () => {
  it('gives a tube that faces outward', () => {
    const path = straightPath(0.8);
    const tube = tubeGeometry({ path, rows: 12, cols: 12, tile: 0.1, radius: () => 0.05 });
    expect(outwardShare(tube, new Vector3(0, 0.4, 0))).toBeGreaterThan(0.95);
  });
});

describe('curvePath', () => {
  it('keeps its frame square along the curve', () => {
    const path = curvePath(
      [new Vector3(0, 0, 0), new Vector3(1, 1, 0), new Vector3(2, 0, 1)],
      new Vector3(0, 1, 0),
    );
    const frame = createFrame();
    [0, 0.3, 0.8, 1].forEach((share) => {
      path.at(share * path.length, frame);
      expect(Math.abs(frame.inner.dot(frame.tangent))).toBeLessThan(0.02);
    });
  });
});
