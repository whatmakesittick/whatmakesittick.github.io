import { CurvePath, LineCurve3, QuadraticBezierCurve3, Vector3 } from 'three';
import type { BufferGeometry, Curve } from 'three';
import { FULL_TURN } from '@core/math';
import { MeshBuilder } from './meshBuilder';
import type { Vec3 } from './meshBuilder';
import { arcRange } from './revolve';
import type { Arc } from './revolve';

export type Taper = (share: number) => number;

export interface SweepOptions {
  readonly segments?: number;
  readonly radial?: number;
  readonly taper?: Taper;
}

interface Frame {
  readonly point: Vector3;
  readonly tangent: Vector3;
  readonly side: Vector3;
  readonly along: number;
  readonly width: number;
}

const DEPTH_AXIS = new Vector3(0, 0, 1);
const DEFAULT_SEGMENTS = 24;
const DEFAULT_RADIAL = 12;

export function bentPath(points: readonly Vec3[], bendRadius: number): CurvePath<Vector3> {
  const path = new CurvePath<Vector3>();
  const at = points.map((point) => new Vector3(...point));
  let cursor = at[0];
  for (let index = 1; index < at.length - 1; index += 1) {
    const corner = at[index];
    const inLength = corner.distanceTo(cursor);
    const outLength = corner.distanceTo(at[index + 1]);
    const reach = Math.min(bendRadius, inLength / 2, outLength / 2);
    const entry = corner.clone().addScaledVector(cursor.clone().sub(corner).normalize(), reach);
    const exit = corner
      .clone()
      .addScaledVector(at[index + 1].clone().sub(corner).normalize(), reach);
    path.add(new LineCurve3(cursor, entry));
    path.add(new QuadraticBezierCurve3(entry, corner, exit));
    cursor = exit;
  }
  path.add(new LineCurve3(cursor, at[at.length - 1]));
  return path;
}

export function thinning(tail: number, power: number): Taper {
  return (share) => tail + (1 - tail) * (1 - share) ** power;
}

function frames(curve: Curve<Vector3>, segments: number, taper?: Taper): Frame[] {
  let along = 0;
  let previous: Vector3 | undefined;
  return Array.from({ length: segments + 1 }, (_, index) => {
    const share = index / segments;
    const point = curve.getPointAt(share);
    const tangent = curve.getTangentAt(share).normalize();
    const side = new Vector3(-tangent.y, tangent.x, 0).normalize();
    if (previous) along += point.distanceTo(previous);
    previous = point;
    return { point, tangent, side, along, width: taper ? taper(share) : 1 };
  });
}

function ring(frame: Frame, radius: number, angle: number): { position: Vec3; normal: Vec3 } {
  const normal = frame.side
    .clone()
    .multiplyScalar(Math.cos(angle))
    .addScaledVector(DEPTH_AXIS, Math.sin(angle));
  const position = frame.point.clone().addScaledVector(normal, radius);
  return { position: position.toArray(), normal: normal.toArray() };
}

function addTube(
  builder: MeshBuilder,
  path: Frame[],
  radius: number,
  radial: number,
  arc: Arc,
  inward: boolean,
): number[][] {
  const [first, last] = arcRange(arc);
  const steps = Math.max(1, Math.ceil((radial * (last - first)) / FULL_TURN));
  const sign = inward ? -1 : 1;
  const rows = path.map((frame) =>
    Array.from({ length: steps + 1 }, (_, index) => {
      const angle = first + ((last - first) * index) / steps;
      const { position, normal } = ring(frame, radius * frame.width, angle);
      const facing: Vec3 = [normal[0] * sign, normal[1] * sign, normal[2] * sign];
      return builder.vertex(position, facing, frame.along);
    }),
  );
  rows.slice(1).forEach((upper, row) => {
    const lower = rows[row];
    for (let index = 0; index < steps; index += 1) {
      builder.quad(lower[index], lower[index + 1], upper[index + 1], upper[index]);
    }
  });
  return rows;
}

function addEndRing(
  builder: MeshBuilder,
  frame: Frame,
  radii: [number, number],
  facing: number,
): void {
  const normal: Vec3 = frame.tangent.clone().multiplyScalar(facing).toArray();
  const steps = DEFAULT_RADIAL * 2;
  const rows = radii.map((radius) =>
    Array.from({ length: steps + 1 }, (_, index) =>
      builder.vertex(ring(frame, radius, (FULL_TURN * index) / steps).position, normal),
    ),
  );
  for (let index = 0; index < steps; index += 1) {
    builder.quad(rows[0][index], rows[0][index + 1], rows[1][index + 1], rows[1][index]);
  }
}

export function pipeShell(
  curve: Curve<Vector3>,
  outer: number,
  inner: number,
  options: SweepOptions = {},
): BufferGeometry {
  const builder = new MeshBuilder();
  const path = frames(curve, options.segments ?? DEFAULT_SEGMENTS);
  const radial = options.radial ?? DEFAULT_RADIAL;
  addTube(builder, path, outer, radial, 'full', false);
  addTube(builder, path, inner, radial, 'full', true);
  addEndRing(builder, path[0], [inner, outer], -1);
  addEndRing(builder, path[path.length - 1], [inner, outer], 1);
  return builder.build();
}

export function rod(
  curve: Curve<Vector3>,
  radius: number,
  options: SweepOptions = {},
): BufferGeometry {
  const builder = new MeshBuilder();
  const path = frames(curve, options.segments ?? DEFAULT_SEGMENTS, options.taper);
  addTube(builder, path, radius, options.radial ?? DEFAULT_RADIAL, 'full', false);
  return builder.build();
}

export function halfStream(
  curve: Curve<Vector3>,
  radius: number,
  options: SweepOptions = {},
): BufferGeometry {
  const builder = new MeshBuilder();
  const path = frames(curve, options.segments ?? DEFAULT_SEGMENTS, options.taper);
  addTube(builder, path, radius, options.radial ?? DEFAULT_RADIAL, 'back', false);
  const face = path.map((frame) =>
    [radius, -radius].map((offset) =>
      builder.vertex(
        frame.point
          .clone()
          .addScaledVector(frame.side, offset * frame.width)
          .toArray(),
        [0, 0, 1],
        frame.along,
      ),
    ),
  );
  face.slice(1).forEach(([left, right], index) => {
    builder.quad(face[index][0], face[index][1], right, left);
  });
  return builder.build();
}
