import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Path,
  Shape,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FULL_TURN } from '@core/math';
import { latheAlongX } from '@core/scene/geometry/lathe';
import type { ProfileSample } from './profiles';

export type Around = (around: number) => number;

export interface ShellSpec {
  readonly rows: number;
  readonly columns: number;
  readonly back: Around;
  readonly front: Around;
  readonly radius: (axial: number) => number;
  readonly inset?: number;
  readonly inward?: boolean;
}

const QUARTER = Math.PI / 2;

export function lathe(samples: readonly ProfileSample[], segments: number): BufferGeometry {
  return latheAlongX(
    samples.map(([axial, radius]) => new Vector2(radius, axial)),
    segments,
  );
}

export function grid(
  rows: number,
  columns: number,
  point: (row: number, column: number) => readonly [number, number, number],
  flip: boolean,
): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column < columns; column += 1) positions.push(...point(row, column));
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * columns + column;
      const b = row * columns + ((column + 1) % columns);
      const c = a + columns;
      const d = b + columns;
      if (flip) index.push(a, c, b, b, c, d);
      else index.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function aroundAt(column: number, columns: number): number {
  return (column / columns) * FULL_TURN;
}

export function shell(spec: ShellSpec): BufferGeometry {
  const inset = spec.inset ?? 0;
  return grid(
    spec.rows,
    spec.columns,
    (row, column) => {
      const around = aroundAt(column, spec.columns);
      const back = spec.back(around);
      const axial = back + (spec.front(around) - back) * (row / spec.rows);
      const radius = Math.max(spec.radius(axial) - inset, 0);
      return [axial, radius * Math.cos(around), radius * Math.sin(around)];
    },
    spec.inward ?? false,
  );
}

export function rim(spec: ShellSpec, edge: Around, width: number, back = false): BufferGeometry {
  return grid(
    1,
    spec.columns,
    (row, column) => {
      const around = aroundAt(column, spec.columns);
      const axial = edge(around);
      const radius = spec.radius(axial) - row * width;
      return [axial, radius * Math.cos(around), radius * Math.sin(around)];
    },
    back,
  );
}

export function stadium(length: number, width: number, slot = 0): Shape {
  const half = width / 2;
  const shape = new Shape();
  shape.absarc(0, 0, half, QUARTER, QUARTER * 3, false);
  shape.absarc(length, 0, half, -QUARTER, QUARTER, false);
  shape.closePath();
  if (slot > 0) {
    const hole = new Path();
    const from = width * 1.1;
    const to = length - width * 1.1;
    hole.absarc(from, 0, slot / 2, QUARTER, QUARTER * 3, false);
    hole.absarc(to, 0, slot / 2, -QUARTER, QUARTER, false);
    hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}

export function plate(shape: Shape, thickness: number, bevel: number): BufferGeometry {
  const geometry = new ExtrudeGeometry(shape, {
    depth: thickness - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 10,
  });
  geometry.translate(0, 0, -thickness / 2 + bevel);
  return geometry;
}

export function pin(radius: number, from: number, to: number, segments = 14): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, to - from, segments, 1);
  geometry.rotateX(QUARTER);
  geometry.translate(0, 0, (from + to) / 2);
  return geometry;
}

export function tinted(geometry: BufferGeometry, tone: string): BufferGeometry {
  const color = new Color(tone);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) color.toArray(colors, i * 3);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

export function merge(parts: BufferGeometry[]): BufferGeometry {
  const prepared = parts.map((part) => {
    const plain = part.index ? part.toNonIndexed() : part;
    ['uv', 'uv1', 'uv2'].forEach((name) => plain.deleteAttribute(name));
    plain.clearGroups();
    if (plain !== part) part.dispose();
    return plain;
  });
  const merged = mergeGeometries(prepared) ?? new BufferGeometry();
  prepared.forEach((part) => part.dispose());
  return merged;
}
