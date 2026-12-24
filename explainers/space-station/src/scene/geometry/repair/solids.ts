import {
  BufferGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Matrix4,
  Path,
  Quaternion,
  Shape,
  Vector2,
  Vector3,
} from 'three';
import { FULL_TURN } from '@core/math';
import { curvePath } from './path';
import { tubeGeometry } from './tube';

export type Point3 = readonly [x: number, y: number, z: number];
export type Point2 = readonly [x: number, y: number];
export type Ring = readonly [height: number, radius: number];

const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);
const PLATE = { bevel: 0.0015, curve: 8 } as const;
const PIPE_STEP = 0.028;
const STRAP_COLUMNS = 8;
const CAP_SHARE = 0.86;

export const vec = ([x, y, z]: Point3): Vector3 => new Vector3(x, y, z);

export function turned(rings: readonly Ring[], sides = 20): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  rings.slice(1).forEach(([top, wide], i) => {
    const [bottom, narrow] = rings[i];
    const slope = Math.hypot(top - bottom, wide - narrow) || 1;
    const base = positions.length / 3;
    for (let side = 0; side <= sides; side += 1) {
      const angle = (side / sides) * FULL_TURN;
      const [x, z] = [Math.sin(angle), Math.cos(angle)];
      const out = (top - bottom) / slope;
      const lift = (narrow - wide) / slope;
      positions.push(x * narrow, bottom, z * narrow, x * wide, top, z * wide);
      normals.push(x * out, lift, z * out, x * out, lift, z * out);
      uvs.push(side / sides, bottom, side / sides, top);
      if (side === 0) continue;
      const d = base + side * 2;
      index.push(d - 2, d, d - 1, d, d + 1, d - 1);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

export function drum(radius: number, height: number, sides = 20, bevel = 0.12): BufferGeometry {
  const edge = Math.min(radius, height) * bevel;
  return turned(
    [
      [0, 0],
      [0, radius - edge],
      [edge, radius],
      [height - edge, radius],
      [height, radius - edge],
      [height, 0],
    ],
    sides,
  );
}

export function rod(from: Point3, to: Point3, radius: number, sides = 12): BufferGeometry {
  const start = vec(from);
  const span = vec(to).sub(start);
  const turn = new Quaternion().setFromUnitVectors(UP, span.clone().normalize());
  return drum(radius, span.length(), sides)
    .applyQuaternion(turn)
    .translate(...from);
}

export function pipe(points: readonly Point3[], radius: number, cols = 10): BufferGeometry {
  const path = curvePath(points.map(vec), Math.abs(points[1][0] - points[0][0]) > 0 ? FORWARD : UP);
  return tubeGeometry({
    path,
    rows: Math.max(4, Math.ceil(path.length / PIPE_STEP)),
    cols,
    tile: 0.1,
    radius: () => radius,
  });
}

export function strap(
  points: readonly Point3[],
  width: number,
  thickness: number,
  up: Point3 = [0, 1, 0],
): BufferGeometry {
  const path = curvePath(points.map(vec), vec(up));
  return tubeGeometry({
    path,
    rows: Math.max(6, Math.ceil(path.length / PIPE_STEP)),
    cols: STRAP_COLUMNS,
    tile: 0.1,
    radius: (_, angle) => (width / 2) * (Math.abs(Math.sin(angle)) > CAP_SHARE ? 1 : 1.3),
    flat: () => thickness / width,
  });
}

export function outline(points: readonly Point2[]): Shape {
  return new Shape(points.map(([x, y]) => new Vector2(x, y)));
}

export function circleHole(x: number, y: number, radius: number): Path {
  return new Path().absarc(x, y, radius, 0, FULL_TURN, true);
}

export function plate(
  shape: Shape,
  thickness: number,
  bevel: number = PLATE.bevel,
): BufferGeometry {
  return new ExtrudeGeometry(shape, {
    depth: Math.max(thickness - 2 * bevel, bevel),
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: PLATE.curve,
  }).translate(0, 0, bevel);
}

const turn = new Matrix4();

export function spot(position: Point3, rx = 0, ry = 0, rz = 0): Matrix4 {
  const matrix = new Matrix4().makeRotationY(ry);
  matrix.multiply(turn.makeRotationX(rx)).multiply(turn.makeRotationZ(rz));
  return matrix.setPosition(...position);
}
