import {
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Shape,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Point } from '../../../ids';

export type Profile = readonly (readonly [radius: number, y: number])[];
export type Outline = readonly (readonly [number, number])[];

const KEPT_ATTRIBUTES = ['position', 'normal', 'color'];

export function superPow(value: number, exponent: number): number {
  return Math.sign(value) * Math.abs(value) ** exponent;
}

export function lathe(
  points: Profile,
  sides: number,
  phiStart?: number,
  phiLength?: number,
): LatheGeometry {
  return new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    sides,
    phiStart,
    phiLength,
  );
}

export function slab(outline: Outline, depth: number, bevel: number, segments: number) {
  const shape = new Shape();
  outline.forEach(([a, b], i) => (i ? shape.lineTo(a, b) : shape.moveTo(a, b)));
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: segments,
  });
  return geometry.rotateY(-Math.PI / 2);
}

export function cylinder(
  axis: 'x' | 'y' | 'z',
  radius: number,
  length: number,
  sides: number,
  center?: Point,
): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, length, sides);
  if (axis === 'x') geometry.rotateZ(-Math.PI / 2);
  if (axis === 'z') geometry.rotateX(Math.PI / 2);
  return center ? geometry.translate(...center) : geometry;
}

export function roundedBox(size: Point, radius: number, center: Point, segments = 2) {
  const limit = Math.min(...size) / 2 - 1e-5;
  return new RoundedBoxGeometry(...size, segments, Math.min(radius, limit)).translate(...center);
}

export function clean(geometry: BufferGeometry): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  Object.keys(flat.attributes)
    .filter((name) => !KEPT_ATTRIBUTES.includes(name))
    .forEach((name) => flat.deleteAttribute(name));
  if (flat !== geometry) geometry.dispose();
  return flat;
}

export function merged(parts: readonly BufferGeometry[]): BufferGeometry {
  const cleaned = parts.map(clean);
  const result = mergeGeometries(cleaned) ?? new BufferGeometry();
  cleaned.forEach((part) => part.dispose());
  return result;
}
