import { BufferAttribute, Color, Quaternion, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from '../../../ids';

const UP = new Vector3(0, 1, 0);

export function tinted(geometry: BufferGeometry, color: string): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.deleteAttribute('uv');
  const { r, g, b } = new Color(color);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) colors.set([r, g, b], i * 3);
  flat.setAttribute('color', new BufferAttribute(colors, 3));
  return flat;
}

export function placed(geometry: BufferGeometry, [x, y, z]: Point, turnZ = 0): BufferGeometry {
  geometry.rotateZ(turnZ);
  geometry.translate(x, y, z);
  return geometry;
}

export function alongSegment(geometry: BufferGeometry, from: Point, to: Point): BufferGeometry {
  const direction = new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, direction));
  geometry.translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
  return geometry;
}

export function merged(parts: readonly BufferGeometry[]): BufferGeometry {
  const geometry = mergeGeometries([...parts]);
  parts.forEach((part) => part.dispose());
  return geometry;
}
