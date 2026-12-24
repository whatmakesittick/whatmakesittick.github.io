import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { ScenePoint } from '../../../model/frame';
import { pipeGeometry, ringsAlong, roundedRoute, routeLength } from './route';

const CORNERS: readonly ScenePoint[] = [
  [0, 0, 0],
  [2, 0, 0],
  [2, 3, 0],
  [2, 3, 1],
];

describe('roundedRoute', () => {
  const route = roundedRoute(CORNERS, 0.4);

  it('keeps both ends and cuts the corners', () => {
    expect(route[0].toArray()).toEqual([0, 0, 0]);
    expect(route[route.length - 1].toArray()).toEqual([2, 3, 1]);
    expect(route.some((point) => point.distanceTo(new Vector3(2, 0, 0)) < 0.05)).toBe(false);
    expect(routeLength(route)).toBeLessThan(6);
    expect(routeLength(route)).toBeGreaterThan(5);
  });
});

describe('ringsAlong', () => {
  it('keeps every spoke square to the route and of unit length', () => {
    const route = roundedRoute(CORNERS, 0.4);
    ringsAlong(route, 6).forEach(({ spokes }, i) => {
      const before = route[Math.max(i - 1, 0)];
      const after = route[Math.min(i + 1, route.length - 1)];
      const forward = after.clone().sub(before).normalize();
      spokes.forEach((spoke) => {
        expect(spoke.length()).toBeCloseTo(1);
        expect(spoke.dot(forward)).toBeCloseTo(0);
      });
    });
  });
});

describe('pipeGeometry', () => {
  it('faces outwards and measures metres along the pipe', () => {
    const geometry = pipeGeometry([new Vector3(0, 0, 0), new Vector3(0, 0, 2)], 0.5, 8);
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const [a, b, c] = [0, 1, 2].map((i) =>
      new Vector3().fromBufferAttribute(position, index?.getX(i) ?? 0),
    );
    const face = b.clone().sub(a).cross(c.clone().sub(a));
    expect(face.dot(new Vector3(a.x, a.y, 0))).toBeGreaterThan(0);
    expect(geometry.getAttribute('uv').getY(position.count - 1)).toBe(2);
  });
});
