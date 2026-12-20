import { BufferGeometry, CylinderGeometry, Matrix4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Point } from '../../../ids';

export type Axis = 'x' | 'y' | 'z';

const KEPT_ATTRIBUTES = ['position', 'normal'];
const ROUNDED_SEGMENTS = 2;
const CYLINDER_SIDES = 14;
const ALONG_X = new Matrix4().makeRotationZ(-Math.PI / 2);
const ALONG_Z = new Matrix4().makeRotationX(Math.PI / 2);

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

export function roundedBox(
  size: Point,
  radius: number,
  center: Point,
  segments = ROUNDED_SEGMENTS,
): BufferGeometry {
  const limit = Math.min(...size) / 2 - 1e-5;
  return new RoundedBoxGeometry(
    size[0],
    size[1],
    size[2],
    segments,
    Math.min(radius, limit),
  ).translate(...center);
}

export function cylinder(
  axis: Axis,
  radius: number,
  length: number,
  center: Point,
  sides = CYLINDER_SIDES,
): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, length, sides);
  if (axis === 'x') geometry.applyMatrix4(ALONG_X);
  if (axis === 'z') geometry.applyMatrix4(ALONG_Z);
  return geometry.translate(...center);
}
