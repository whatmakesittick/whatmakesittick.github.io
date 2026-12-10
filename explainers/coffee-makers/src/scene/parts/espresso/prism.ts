import { ShapeUtils, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { toRadians } from '@core/math';
import { MeshBuilder } from '../../geometry/meshBuilder';
import type { Span } from './profiles';

export type Corner = readonly [x: number, y: number, radius?: number];

export interface PrismOptions {
  readonly inward?: boolean;
  readonly bevel?: number;
}

interface Ring {
  readonly inset: number;
  readonly z: number;
  readonly side: number;
  readonly depth: number;
}

const CORNER_STEPS = 5;
const BEVEL_STEPS = 3;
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

function bevelRings([z0, z1]: Span, bevel: number): Ring[] {
  if (bevel === 0) {
    return [
      { inset: 0, z: z0, side: 1, depth: 0 },
      { inset: 0, z: z1, side: 1, depth: 0 },
    ];
  }
  const quarter = Array.from({ length: BEVEL_STEPS + 1 }, (_, step) => {
    const angle = (step / BEVEL_STEPS) * (Math.PI / 2);
    return { inset: bevel * (1 - Math.cos(angle)), rise: Math.sin(angle), side: Math.cos(angle) };
  });
  return [
    ...[...quarter].reverse().map(({ inset, rise, side }) => ({
      inset,
      z: z0 + bevel * (1 - rise),
      side,
      depth: -rise,
    })),
    ...quarter.map(({ inset, rise, side }) => ({
      inset,
      z: z1 - bevel * (1 - rise),
      side,
      depth: rise,
    })),
  ];
}

export function prism(
  points: readonly Vector2[],
  span: Span,
  { inward = false, bevel = 0 }: PrismOptions = {},
): BufferGeometry {
  const builder = new MeshBuilder();
  const sign = inward ? -1 : 1;
  const count = points.length;
  const at = (index: number) => (index + count) % count;
  const normals = points.map((point, index) => {
    const next = points[at(index + 1)];
    return new Vector2(next.y - point.y, point.x - next.x).normalize();
  });
  const offsets = points.map((_, index) => {
    const miter = normals[at(index - 1)].clone().add(normals[index]).normalize();
    return miter.divideScalar(Math.max(miter.dot(normals[index]), 0.5));
  });
  const inset = (index: number, by: number) =>
    points[at(index)].clone().addScaledVector(offsets[at(index)], -by);
  const vertex = (corner: number, normal: Vector2, ring: Ring) => {
    const point = inset(corner, ring.inset);
    const facing = normal.clone().multiplyScalar(ring.side * sign);
    return builder.vertex([point.x, point.y, ring.z], [facing.x, facing.y, ring.depth * sign]);
  };
  const rings = bevelRings(span, bevel);
  points.forEach((_, index) => {
    const start = smooth(normals[index], normals[at(index - 1)]);
    const end = smooth(normals[index], normals[at(index + 1)]);
    rings.slice(1).forEach((ring, step) => {
      const below = rings[step];
      builder.quad(
        vertex(index, start, below),
        vertex(index + 1, end, below),
        vertex(index + 1, end, ring),
        vertex(index, start, ring),
      );
    });
  });
  const cap = points.map((_, index) => inset(index, bevel));
  const triangles = ShapeUtils.triangulateShape([...cap], []);
  [
    [span[1], sign],
    [span[0], -sign],
  ].forEach(([z, facing]) => {
    const first = builder.vertexCount;
    cap.forEach((point) => builder.vertex([point.x, point.y, z], [0, 0, facing]));
    triangles.forEach(([a, b, c]) => builder.triangle(first + a, first + b, first + c));
  });
  return builder.build();
}
