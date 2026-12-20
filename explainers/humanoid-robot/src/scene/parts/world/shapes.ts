import {
  BoxGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from '../../../ids';

const UP = new Vector3(0, 1, 0);
const BOX_SEGMENTS = 2;
const EDGE_RADIUS = 0.006;
const MIN_HALF = 0.0005;
const ROD_SIDES = 12;

export function block(size: Point, centre: Point, radius = EDGE_RADIUS): BufferGeometry {
  const edge = Math.min(radius, Math.min(...size) / 2 - MIN_HALF);
  const geometry =
    edge > 0
      ? new RoundedBoxGeometry(size[0], size[1], size[2], BOX_SEGMENTS, edge)
      : new BoxGeometry(...size);
  geometry.translate(...centre);
  return geometry;
}

export function rod(from: Point, to: Point, radius: number, sides = ROD_SIDES): BufferGeometry {
  const start = new Vector3(...from);
  const end = new Vector3(...to);
  const geometry = new CylinderGeometry(radius, radius, start.distanceTo(end), sides);
  const along = end.clone().sub(start).normalize();
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along));
  const middle = start.add(end).multiplyScalar(0.5);
  geometry.translate(middle.x, middle.y, middle.z);
  return geometry;
}

export function ring(
  centre: Point,
  radius: number,
  tube: number,
  turn: Point = [0, 0, 0],
): BufferGeometry {
  const geometry = new TorusGeometry(radius, tube, 6, 14);
  geometry.rotateX(turn[0]);
  geometry.rotateY(turn[1]);
  geometry.rotateZ(turn[2]);
  geometry.translate(...centre);
  return geometry;
}

export function merged(parts: readonly BufferGeometry[]): BufferGeometry {
  const indexed = parts.every((part) => part.getIndex() !== null);
  const ready = parts.map((part) => {
    const plain = indexed || !part.getIndex() ? part : part.toNonIndexed();
    if (!plain.getAttribute('uv')) return plain;
    plain.deleteAttribute('uv');
    return plain;
  });
  const result = mergeGeometries(ready, false);
  parts.forEach((part) => part.dispose());
  ready.forEach((part) => part.dispose());
  return result;
}

export function filled(
  geometry: BufferGeometry,
  name: string,
  value: readonly number[],
): BufferGeometry {
  const count = geometry.getAttribute('position').count;
  const values = new Float32Array(count * value.length);
  for (let i = 0; i < values.length; i += 1) values[i] = value[i % value.length];
  geometry.setAttribute(name, new Float32BufferAttribute(values, value.length));
  return geometry;
}
