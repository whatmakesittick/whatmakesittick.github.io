import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bundleGeometry, bundleShape } from './bundle';

const SIZE = new Vector3(1.4, 0.6, 1);

describe('a box in a cloth cover', () => {
  const geometry = bundleGeometry(SIZE, 3, 4);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const points = Array.from({ length: position.count }, (_, i) =>
    new Vector3().fromBufferAttribute(position, i),
  );

  it('keeps near the size it was given', () => {
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new Vector3());
    (['x', 'y', 'z'] as const).forEach((axis) => {
      expect(size[axis]).toBeGreaterThan(SIZE[axis] * 0.8);
      expect(size[axis]).toBeLessThan(SIZE[axis] * 1.35);
    });
  });

  it('faces outwards everywhere', () => {
    points.forEach((point, i) => {
      expect(new Vector3().fromBufferAttribute(normal, i).dot(point)).toBeGreaterThan(0);
    });
  });

  it('closes at its edges and differs by seed', () => {
    const corner = new Vector3(1, 1, 1);
    const shape = bundleShape(SIZE, 3);
    expect(points.filter((point) => point.distanceTo(shape(corner)) < 1e-6)).toHaveLength(3);
    expect(bundleShape(SIZE, 4)(corner).distanceTo(shape(corner))).toBeGreaterThan(1e-3);
  });
});
