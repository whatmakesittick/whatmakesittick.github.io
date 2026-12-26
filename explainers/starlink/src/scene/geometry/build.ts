import type { BufferGeometry } from 'three';
import {
  BoxGeometry,
  BufferAttribute,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Quaternion,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FULL_TURN } from '@core/math';
import type { Point } from '../../ids';

const AXES = 3;
const UP = new Vector3(0, 1, 0);

export function painted(geometry: BufferGeometry, color: string): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  if (plain !== geometry) geometry.dispose();
  const { count } = plain.getAttribute('position');
  const colors = new Float32Array(count * AXES);
  const tone = new Color(color);
  for (let index = 0; index < count; index += 1) tone.toArray(colors, index * AXES);
  plain.setAttribute('color', new BufferAttribute(colors, AXES));
  plain.deleteAttribute('uv');
  return plain;
}

export function joined(parts: readonly BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries([...parts]);
  parts.forEach((part) => part.dispose());
  return merged;
}

export function block(color: string, [x, y, z]: Point, [wide, tall, deep]: Point): BufferGeometry {
  return painted(new BoxGeometry(wide, tall, deep).translate(x, y, z), color);
}

export function rod(
  color: string,
  from: Point,
  to: Point,
  radius: number,
  { sides = 6, tip = radius }: { sides?: number; tip?: number } = {},
): BufferGeometry {
  const start = new Vector3(...from);
  const along = new Vector3(...to).sub(start);
  const geometry = new CylinderGeometry(tip, radius, along.length(), sides);
  geometry.translate(0, along.length() / 2, 0);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along.clone().normalize()));
  return painted(geometry.translate(...from), color);
}

export function pipe(
  color: string,
  through: readonly Point[],
  radius: number,
  steps: number,
  sides = 6,
): BufferGeometry {
  const curve = new CatmullRomCurve3(
    through.map((point) => new Vector3(...point)),
    false,
    'centripetal',
  );
  return painted(new TubeGeometry(curve, steps, radius, sides), color);
}

export function bowl(color: string, at: Point, facing: Point, radius: number): BufferGeometry {
  const geometry = new SphereGeometry(radius * 1.25, 14, 5, 0, FULL_TURN, 0, 0.93);
  geometry.translate(0, -radius * 1.25, 0).rotateX(Math.PI);
  geometry.applyQuaternion(
    new Quaternion().setFromUnitVectors(UP, new Vector3(...facing).normalize()),
  );
  return painted(geometry.translate(...at), color);
}
