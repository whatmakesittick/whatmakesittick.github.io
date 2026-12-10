import { ShapeUtils, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { toRadians } from '@core/math';
import { MeshBuilder } from '../../geometry/meshBuilder';
import type { Span } from './profiles';

export type Corner = readonly [x: number, y: number, radius?: number];

const CORNER_STEPS = 5;
const CREASE = Math.cos(toRadians(35));

function roundCorner(corners: readonly Corner[], index: number): Vector2[] {
  const [x, y, radius = 0] = corners[index];
  const point = new Vector2(x, y);
  if (radius === 0) return [point];
  const [px, py] = corners[(index + corners.length - 1) % corners.length];
  const [nx, ny] = corners[(index + 1) % corners.length];
  const entry = new Vector2(px - x, py - y).setLength(radius).add(point);
  const exit = new Vector2(nx - x, ny - y).setLength(radius).add(point);
  return Array.from({ length: CORNER_STEPS + 1 }, (_, step) => {
    const t = step / CORNER_STEPS;
    return entry
      .clone()
      .multiplyScalar((1 - t) ** 2)
      .addScaledVector(point, 2 * (1 - t) * t)
      .addScaledVector(exit, t * t);
  });
}

export function outline(corners: readonly Corner[]): Vector2[] {
  return corners.flatMap((_, index) => roundCorner(corners, index));
}

export function rectangle([x0, x1]: Span, [y0, y1]: Span, radius = 0): Vector2[] {
  return outline([
    [x0, y0, radius],
    [x1, y0, radius],
    [x1, y1, radius],
    [x0, y1, radius],
  ]);
}

function smooth(own: Vector2, other: Vector2): Vector2 {
  return own.dot(other) >= CREASE ? own.clone().add(other).normalize() : own.clone();
}

export function prism(points: readonly Vector2[], [z0, z1]: Span, inward = false): BufferGeometry {
  const builder = new MeshBuilder();
  const sign = inward ? -1 : 1;
  const count = points.length;
  const next = (index: number) => points[(index + 1) % count];
  const normals = points.map((point, index) =>
    new Vector2(next(index).y - point.y, point.x - next(index).x).normalize(),
  );
  points.forEach((point, index) => {
    const own = normals[index];
    const start = smooth(own, normals[(index + count - 1) % count]).multiplyScalar(sign);
    const end = smooth(own, normals[(index + 1) % count]).multiplyScalar(sign);
    const to = next(index);
    builder.quad(
      builder.vertex([point.x, point.y, z0], [start.x, start.y, 0]),
      builder.vertex([to.x, to.y, z0], [end.x, end.y, 0]),
      builder.vertex([to.x, to.y, z1], [end.x, end.y, 0]),
      builder.vertex([point.x, point.y, z1], [start.x, start.y, 0]),
    );
  });
  const triangles = ShapeUtils.triangulateShape([...points], []);
  [
    [z1, sign],
    [z0, -sign],
  ].forEach(([z, facing]) => {
    const first = builder.vertexCount;
    points.forEach((point) => builder.vertex([point.x, point.y, z], [0, 0, facing]));
    triangles.forEach(([a, b, c]) => builder.triangle(first + a, first + b, first + c));
  });
  return builder.build();
}
