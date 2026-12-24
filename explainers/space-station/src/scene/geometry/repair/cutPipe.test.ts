import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cutPipe } from './cutPipe';

const UP = new Vector3(0, 1, 0);
const pipe = cutPipe([new Vector3(0, 0, 0), new Vector3(1, 0, 0), new Vector3(2, 0, 0)], {
  radius: 0.1,
  wall: 0.02,
  openToward: UP,
  opening: Math.PI,
});

describe('cutPipe', () => {
  it('leaves the side towards the reader open', () => {
    const place = pipe.shell.getAttribute('position');
    const heights = Array.from({ length: place.count }, (_, i) => place.getY(i));
    expect(Math.max(...heights)).toBeLessThan(1e-6);
    expect(Math.min(...heights)).toBeCloseTo(-0.1, 6);
  });

  it('turns both cut faces to the open side', () => {
    const normal = pipe.cutFaces.getAttribute('normal');
    for (let i = 0; i < normal.count; i += 1) expect(normal.getY(i)).toBeCloseTo(1, 6);
  });

  it('faces along its normals', () => {
    [pipe.shell, pipe.cutFaces].forEach((geometry) => {
      const place = geometry.getAttribute('position');
      const normal = geometry.getAttribute('normal');
      const at = (i: number) => new Vector3().fromBufferAttribute(place, i);
      const index = geometry.index?.array ?? [];
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
        const across = at(b)
          .sub(at(a))
          .cross(at(c).sub(at(a)));
        expect(across.dot(new Vector3().fromBufferAttribute(normal, a))).toBeGreaterThanOrEqual(0);
      }
    });
  });
});
