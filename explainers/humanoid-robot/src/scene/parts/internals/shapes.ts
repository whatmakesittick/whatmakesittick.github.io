import type { BufferGeometry } from 'three';
import {
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Shape,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FULL_TURN } from '@core/math';
import type { Point } from '../../../ids';

export type Profile = readonly (readonly [radius: number, y: number])[];
export type Axis = 'x' | 'y' | 'z';

export const SHADE = { metal: 1, pocket: 0.72, bolt: 0.32, dark: 0.22 } as const;

const QUARTER = Math.PI / 2;
const BOLT_SIDES = 6;
const BOX_SEGMENTS = 2;
const UP = new Vector3(0, 1, 0);
const AXES: Readonly<Record<Axis, Vector3>> = {
  x: new Vector3(1, 0, 0),
  y: UP,
  z: new Vector3(0, 0, 1),
};

const ONE = new Vector3(1, 1, 1);
const matrix = new Matrix4();
const turn = new Quaternion();

export function prepared(geometry: BufferGeometry, shade: number = SHADE.metal): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.deleteAttribute('uv');
  const count = flat.getAttribute('position').count;
  flat.setAttribute(
    'color',
    new Float32BufferAttribute(new Float32Array(count * 3).fill(shade), 3),
  );
  return flat;
}

export function merged(parts: readonly BufferGeometry[]): BufferGeometry {
  const result = mergeGeometries(parts as BufferGeometry[]);
  parts.forEach((part) => part.dispose());
  return result;
}

export function axisTurn(axis: Axis): Quaternion {
  return turn.setFromUnitVectors(UP, AXES[axis]);
}

export function placed(geometry: BufferGeometry, at: Point, axis: Axis = 'y'): BufferGeometry {
  return geometry.applyMatrix4(matrix.compose(new Vector3(...at), axisTurn(axis), ONE));
}

export function lathe(profile: Profile, segments: number, shade?: number): BufferGeometry {
  const points = profile.map(([r, y]) => new Vector2(r, y));
  const first = points[0];
  if (first.x > 0 && !first.equals(points[points.length - 1])) points.push(first.clone());
  return prepared(new LatheGeometry(points, segments), shade);
}

export function block(size: Point, at: Point, radius: number, shade?: number): BufferGeometry {
  const [w, h, d] = size;
  const safe = Math.min(radius, Math.min(w, h, d) / 2 - 1e-4);
  const box = new RoundedBoxGeometry(w, h, d, BOX_SEGMENTS, safe);
  return placed(prepared(box, shade), at);
}

export function rod(radius: number, length: number, at: Point, axis: Axis, sides = 16) {
  const geometry = new CylinderGeometry(radius, radius, length, sides);
  return placed(prepared(geometry), at, axis);
}

export function bolt(at: Point, axis: Axis, size = 0.0035): BufferGeometry {
  const head = new CylinderGeometry(size, size, size * 0.8, BOLT_SIDES);
  return placed(prepared(head, SHADE.bolt), at, axis);
}

export function boltRing(
  count: number,
  radius: number,
  centre: Point,
  axis: Axis,
  size?: number,
): BufferGeometry[] {
  return circle(radius, count).map(([x, z]) => {
    const at = new Vector3(x, 0, z).applyQuaternion(axisTurn(axis)).add(new Vector3(...centre));
    return bolt(at.toArray(), axis, size);
  });
}

export interface PlateSpec {
  readonly outline: readonly (readonly [a: number, b: number])[];
  readonly holes?: readonly (readonly [a: number, b: number, radius: number])[];
  readonly cutout?: readonly (readonly [a: number, b: number])[];
  readonly thickness: number;
  readonly normal?: Axis;
  readonly offset?: number;
  readonly bevel?: number;
  readonly shade?: number;
}

export function plate(spec: PlateSpec): BufferGeometry {
  const { outline, holes = [], thickness, normal = 'x', offset = 0, bevel = 0.002 } = spec;
  const shape = new Shape(outline.map(([a, b]) => new Vector2(a, b)));
  holes.forEach(([a, b, radius]) => {
    const hole = new Shape();
    hole.absarc(a, b, radius, 0, FULL_TURN, true);
    shape.holes.push(hole);
  });
  if (spec.cutout) shape.holes.push(new Shape(spec.cutout.map(([a, b]) => new Vector2(a, b))));
  const depth = Math.max(thickness - bevel * 2, 1e-4);
  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 10,
  });
  geometry.translate(0, 0, -depth / 2);
  if (normal === 'x') geometry.rotateY(-QUARTER);
  if (normal === 'y') geometry.rotateX(QUARTER);
  geometry.translate(...AXES[normal].clone().multiplyScalar(offset).toArray());
  return prepared(geometry, spec.shade);
}

export function eye(outer: number, inner: number, width: number): BufferGeometry {
  return plate({
    outline: circle(outer, 20),
    holes: [[0, 0, inner]],
    thickness: width,
    bevel: Math.min(0.0015, width / 4),
  });
}

export function circle(radius: number, count: number): [number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * FULL_TURN;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
}

export function grooves(
  radius: number,
  depth: number,
  from: number,
  to: number,
  pitch: number,
): [number, number][] {
  const count = Math.max(1, Math.round(Math.abs(to - from) / pitch));
  const step = (to - from) / count;
  const points: [number, number][] = [];
  for (let i = 0; i < count; i += 1) {
    points.push([radius, from + step * i], [radius - depth, from + step * (i + 0.5)]);
  }
  points.push([radius, to]);
  return points;
}

export function inset(
  outline: readonly (readonly [number, number])[],
  by: number,
): [number, number][] {
  const n = outline.length;
  const area = outline.reduce((sum, [a, b], i) => {
    const [c, d] = outline[(i + 1) % n];
    return sum + a * d - c * b;
  }, 0);
  const turn = area > 0 ? 1 : -1;
  const normal = (from: readonly number[], to: readonly number[]) => {
    const da = to[0] - from[0];
    const db = to[1] - from[1];
    const length = Math.hypot(da, db);
    return [(-db / length) * turn, (da / length) * turn];
  };
  return outline.map((point, i) => {
    const before = normal(outline[(i - 1 + n) % n], point);
    const after = normal(point, outline[(i + 1) % n]);
    const ma = before[0] + after[0];
    const mb = before[1] + after[1];
    const length = Math.hypot(ma, mb);
    const along = by / Math.max((ma / length) * before[0] + (mb / length) * before[1], 0.3);
    return [point[0] + (ma / length) * along, point[1] + (mb / length) * along];
  });
}
