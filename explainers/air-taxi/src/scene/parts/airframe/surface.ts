import { BufferAttribute, BufferGeometry } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { Point } from '../../../ids';

const STEP = 1e-3;
const EDGE = 1e-3;
const ROWS_PER_SLICE = 24;

export interface SurfaceSpec {
  readonly rows: number;
  readonly columns: number;
  point(u: number, v: number): Point;
  chart(u: number, v: number, point: Point): readonly [number, number];
  shade(u: number, v: number, point: Point): number;
  readonly flip?: boolean;
  readonly offset?: number;
}

function difference(a: Point, b: Point): Point {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function surfaceNormal(spec: SurfaceSpec, u: number, v: number): Point {
  const at = Math.min(Math.max(u, EDGE), 1 - EDGE);
  const du = difference(spec.point(at + STEP, v), spec.point(at - STEP, v));
  const dv = difference(spec.point(at, v + STEP), spec.point(at, v - STEP));
  const sign = spec.flip ? -1 : 1;
  const n: Point = [
    du[1] * dv[2] - du[2] * dv[1],
    du[2] * dv[0] - du[0] * dv[2],
    du[0] * dv[1] - du[1] * dv[0],
  ];
  const length = Math.hypot(n[0], n[1], n[2]) || 1;
  return [(sign * n[0]) / length, (sign * n[1]) / length, (sign * n[2]) / length];
}

function gridIndex(rows: number, columns: number, flip: boolean): Uint32Array {
  const index = new Uint32Array(rows * columns * 6);
  const stride = columns + 1;
  let k = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < columns; c += 1) {
      const a = r * stride + c;
      const b = a + stride;
      const quad = flip ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1];
      index.set(quad, k);
      k += 6;
    }
  }
  return index;
}

export function* surfaceGeometry(spec: SurfaceSpec): Steps<BufferGeometry> {
  const { rows, columns } = spec;
  const count = (rows + 1) * (columns + 1);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const charts = new Float32Array(count * 2);
  const shades = new Float32Array(count * 3);
  const offset = spec.offset ?? 0;
  let i = 0;
  for (let r = 0; r <= rows; r += 1) {
    const u = r / rows;
    for (let c = 0; c <= columns; c += 1) {
      const v = c / columns;
      const point = spec.point(u, v);
      const normal = surfaceNormal(spec, u, v);
      positions.set(
        [0, 1, 2].map((axis) => point[axis] + normal[axis] * offset),
        i * 3,
      );
      normals.set(normal, i * 3);
      charts.set(spec.chart(u, v, point), i * 2);
      shades.fill(spec.shade(u, v, point), i * 3, i * 3 + 3);
      i += 1;
    }
    if (r % ROWS_PER_SLICE === 0) yield;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('chart', new BufferAttribute(charts, 2));
  geometry.setAttribute('color', new BufferAttribute(shades, 3));
  geometry.setIndex(new BufferAttribute(gridIndex(rows, columns, spec.flip ?? false), 1));
  geometry.computeBoundingSphere();
  return geometry;
}
