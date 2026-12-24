import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { clamp } from '@core/math';

export type Size3 = readonly [x: number, y: number, z: number];

export interface SkinPoint {
  readonly position: Vector3;
  readonly face: number;
  readonly a: number;
  readonly b: number;
  readonly edge: number;
  readonly pillow: number;
}

export interface SoftBoxSpec {
  readonly openFace?: number;
  readonly size: Size3;
  readonly round: number;
  readonly cell: number;
  readonly tile: number;
  readonly rounding?: number;
  height?(point: SkinPoint): number;
  shade?(point: SkinPoint): readonly [number, number, number];
}

interface Face {
  readonly out: number;
  readonly a: number;
  readonly b: number;
  readonly sign: number;
}

const FACES: readonly Face[] = [
  { out: 0, a: 1, b: 2, sign: 1 },
  { out: 0, a: 2, b: 1, sign: -1 },
  { out: 1, a: 2, b: 0, sign: 1 },
  { out: 1, a: 0, b: 2, sign: -1 },
  { out: 2, a: 0, b: 1, sign: 1 },
  { out: 2, a: 1, b: 0, sign: -1 },
];
const FACE_SHIFT = 0.37;
const WELD = 1e4;
const DEFAULT_ROUNDING = 3;

function ticks(half: number, round: number, cell: number, rounding: number): number[] {
  const flat = half - round;
  const inside = Math.max(1, Math.round((2 * flat) / cell));
  const corner = Array.from({ length: rounding }, (_, i) => half - (round * i) / rounding);
  const middle = Array.from({ length: inside + 1 }, (_, i) => flat - (2 * flat * i) / inside);
  return [...corner, ...middle, ...corner.map((tick) => -tick).reverse()].reverse();
}

function weldNormals(geometry: BufferGeometry): BufferGeometry {
  geometry.computeVertexNormals();
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const shared = new Map<string, Vector3>();
  const keyOf = (i: number) =>
    [position.getX(i), position.getY(i), position.getZ(i)]
      .map((value) => Math.round(value * WELD))
      .join();
  const own = new Vector3();
  const keys = Array.from({ length: position.count }, (_, i) => keyOf(i));
  keys.forEach((key, i) => {
    own.fromBufferAttribute(normal, i);
    const sum = shared.get(key);
    if (sum) sum.add(own);
    else shared.set(key, own.clone());
  });
  shared.forEach((sum) => sum.normalize());
  keys.forEach((key, i) => {
    const { x, y, z } = shared.get(key) ?? own;
    normal.setXYZ(i, x, y, z);
  });
  return geometry;
}

export function softBox(spec: SoftBoxSpec): BufferGeometry {
  const { size, round, cell, tile, rounding = DEFAULT_ROUNDING } = spec;
  const half = size.map((side) => side / 2);
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const outer = new Vector3();
  const core = new Vector3();
  FACES.forEach((face, id) => {
    if (id === spec.openFace) return;
    const across = ticks(half[face.a], round, cell, rounding);
    const upward = ticks(half[face.b], round, cell, rounding);
    const base = positions.length / 3;
    upward.forEach((b, row) =>
      across.forEach((a, col) => {
        outer.setComponent(face.out, face.sign * half[face.out]);
        outer.setComponent(face.a, a).setComponent(face.b, b);
        const position = core
          .set(
            ...(outer.toArray().map((v, i) => clamp(v, round - half[i], half[i] - round)) as [
              number,
              number,
              number,
            ]),
          )
          .clone();
        const normal = outer.sub(core).normalize();
        position.addScaledVector(normal, round);
        const share = [a / half[face.a], b / half[face.b]];
        const point: SkinPoint = {
          position,
          face: id,
          a,
          b,
          edge: Math.min(half[face.a] - Math.abs(a), half[face.b] - Math.abs(b)),
          pillow: (1 - share[0] ** 2) * (1 - share[1] ** 2),
        };
        colors.push(...(spec.shade?.(point) ?? [1, 1, 1]));
        const lift = spec.height?.(point) ?? 0;
        position.addScaledVector(normal, lift);
        positions.push(...position.toArray());
        uvs.push(a / tile + id * FACE_SHIFT, b / tile + id * FACE_SHIFT);
        if (row === 0 || col === 0) return;
        const d = base + row * across.length + col;
        const [left, below] = [d - 1, d - across.length];
        index.push(below - 1, below, left, below, d, left);
      }),
    );
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  return weldNormals(geometry);
}

export function block(x: number, y: number, z: number, bevel = 0.003): BufferGeometry {
  const round = Math.min(bevel, x / 2.1, y / 2.1, z / 2.1);
  return softBox({ size: [x, y, z], round, cell: Infinity, tile: 1, rounding: 1 });
}
