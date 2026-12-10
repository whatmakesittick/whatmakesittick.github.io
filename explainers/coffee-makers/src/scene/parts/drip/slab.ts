import { ShapeUtils, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { wrapAngle } from '@core/math';
import { MeshBuilder } from '../../geometry/meshBuilder';

export type Corner = readonly [x: number, y: number, radius: number];
export type Outline = readonly Corner[];

export interface SlabSpec {
  readonly outline: Outline;
  readonly halfWidth: number;
  readonly wall: number;
  readonly bevel: number;
  readonly windows?: readonly Outline[];
}

export interface Slab {
  readonly outer: BufferGeometry;
  readonly inner: BufferGeometry;
}

interface Ring {
  readonly points: Vector2[];
  readonly normals: Vector2[];
}

interface Row {
  readonly ring: Ring;
  readonly z: number;
  readonly lateral: number;
  readonly depth: number;
}

const ARC_STEPS = 5;
const BEVEL_STEPS = 3;
const MIN_RADIUS = 0.0004;
const QUARTER_TURN = Math.PI / 2;

function edgeNormal(from: Corner, to: Corner): Vector2 {
  return new Vector2(to[1] - from[1], from[0] - to[0]).normalize();
}

export function roundedRing(outline: Outline, inset: number): Ring {
  const points: Vector2[] = [];
  const normals: Vector2[] = [];
  outline.forEach((corner, index) => {
    const before = edgeNormal(outline.at(index - 1)!, corner);
    const after = edgeNormal(corner, outline[(index + 1) % outline.length]);
    const sign = before.x * after.y - before.y * after.x > 0 ? 1 : -1;
    const miter = before
      .clone()
      .add(after)
      .divideScalar(1 + before.dot(after));
    const radius = Math.max(MIN_RADIUS, corner[2] - sign * inset);
    const centre = new Vector2(corner[0], corner[1]).addScaledVector(miter, -inset - sign * radius);
    const start = Math.atan2(before.y, before.x);
    const sweep = wrapAngle(Math.atan2(after.y, after.x) - start);
    for (let step = 0; step <= ARC_STEPS; step += 1) {
      const angle = start + (sweep * step) / ARC_STEPS;
      const normal = new Vector2(Math.cos(angle), Math.sin(angle));
      normals.push(normal);
      points.push(centre.clone().addScaledVector(normal, sign * radius));
    }
  });
  return { points, normals };
}

function addRow(builder: MeshBuilder, row: Row, flip: number): number[] {
  return row.ring.points.map((point, index) => {
    const normal = row.ring.normals[index];
    return builder.vertex(
      [point.x, point.y, row.z],
      [normal.x * row.lateral * flip, normal.y * row.lateral * flip, row.depth * flip],
    );
  });
}

function addBand(builder: MeshBuilder, rows: readonly Row[], flip = 1): void {
  const indices = rows.map((row) => addRow(builder, row, flip));
  indices.slice(1).forEach((upper, at) => {
    const lower = indices[at];
    lower.forEach((_, index) => {
      const next = (index + 1) % lower.length;
      builder.quad(lower[index], lower[next], upper[next], upper[index]);
    });
  });
}

function addCap(
  builder: MeshBuilder,
  contour: Vector2[],
  holes: Vector2[][],
  z: number,
  facing: number,
): void {
  const triangles = ShapeUtils.triangulateShape(
    contour.map((point) => point.clone()),
    holes.map((hole) => hole.map((point) => point.clone())),
  );
  const first = builder.vertexCount;
  [contour, ...holes]
    .flat()
    .forEach((point) => builder.vertex([point.x, point.y, z], [0, 0, facing]));
  triangles.forEach(([a, b, c]) => builder.triangle(first + a, first + b, first + c));
}

function bevelRows(outline: Outline, halfWidth: number, bevel: number): Row[] {
  const side = (sign: number, step: number): Row => {
    const angle = (QUARTER_TURN * step) / BEVEL_STEPS;
    return {
      ring: roundedRing(outline, bevel * (1 - Math.cos(angle))),
      z: sign * (halfWidth - bevel + bevel * Math.sin(angle)),
      lateral: Math.cos(angle),
      depth: sign * Math.sin(angle),
    };
  };
  const steps = Array.from({ length: BEVEL_STEPS + 1 }, (_, step) => step);
  return [
    ...[...steps].reverse().map((step) => side(-1, step)),
    ...steps.map((step) => side(1, step)),
  ];
}

function flatRows(ring: Ring, halfWidth: number): Row[] {
  return [-1, 1].map((sign) => ({ ring, z: sign * halfWidth, lateral: 1, depth: 0 }));
}

export function hollowSlab(spec: SlabSpec): Slab {
  const { outline, halfWidth, wall, bevel } = spec;
  const holes = (spec.windows ?? []).map((window) => roundedRing(window, 0));
  const outer = new MeshBuilder();
  addBand(outer, bevelRows(outline, halfWidth, bevel));
  const capRing = roundedRing(outline, bevel).points;
  const holePoints = holes.map((hole) => hole.points);
  [-1, 1].forEach((sign) => {
    addCap(outer, capRing, holePoints, sign * halfWidth, sign);
    holes.forEach((hole) => {
      const rows = [halfWidth, halfWidth - wall].map((depth) => ({
        ring: hole,
        z: sign * depth,
        lateral: 1,
        depth: 0,
      }));
      addBand(outer, rows, -1);
    });
  });
  const inner = new MeshBuilder();
  const innerRing = roundedRing(outline, wall);
  addBand(inner, flatRows(innerRing, halfWidth - wall), -1);
  [-1, 1].forEach((sign) =>
    addCap(inner, innerRing.points, holePoints, sign * (halfWidth - wall), -sign),
  );
  return { outer: outer.build(), inner: inner.build() };
}
