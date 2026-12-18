import { BufferAttribute, Color } from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from '../../../ids';

export function tinted(geometry: BufferGeometry, color: string): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.deleteAttribute('uv');
  flat.deleteAttribute('chart');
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

export function merged(parts: readonly BufferGeometry[]): BufferGeometry {
  const geometry = mergeGeometries([...parts]);
  parts.forEach((part) => part.dispose());
  return geometry;
}
