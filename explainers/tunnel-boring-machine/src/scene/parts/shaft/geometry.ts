import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Quaternion,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';

export type Rgb = readonly [number, number, number];
export type Xyz = readonly [number, number, number];
type Tint = Rgb | ((point: Vector3) => Rgb);

const UP = new Vector3(0, 1, 0);

export function hash(value: number): number {
  const raw = Math.sin(value * 12.9898 + 4.1414) * 43758.5453;
  return raw - Math.floor(raw);
}

export function rgb(hex: string, scale = 1): Rgb {
  const color = new Color(hex);
  return [color.r * scale, color.g * scale, color.b * scale];
}

export function shade(color: Rgb, scale: number): Rgb {
  return [color[0] * scale, color[1] * scale, color[2] * scale];
}

export function tint(geometry: BufferGeometry, color: Tint): BufferGeometry {
  const position = geometry.attributes.position;
  const values = new Float32Array(position.count * 3);
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    values.set(typeof color === 'function' ? color(point) : color, i * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(values, 3));
  return geometry;
}

export function slab(min: Xyz, max: Xyz, color: Tint): BufferGeometry {
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]] as const;
  const box = new BoxGeometry(...size).translate(
    min[0] + size[0] / 2,
    min[1] + size[1] / 2,
    min[2] + size[2] / 2,
  );
  return tint(box, color);
}

export function rod(from: Xyz, to: Xyz, radius: number, color: Tint, sides = 6): BufferGeometry {
  const a = new Vector3(...from);
  const direction = new Vector3(...to).sub(a);
  const length = direction.length();
  const geometry = new CylinderGeometry(radius, radius, length, sides);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, direction.normalize()));
  const middle = a.addScaledVector(direction, length / 2);
  geometry.translate(middle.x, middle.y, middle.z);
  return tint(geometry, color);
}

export function metreUv(geometry: BufferGeometry, tile: number): BufferGeometry {
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i))];
    const [u, v] = ny > 0.7 ? [x, z] : nx > 0.7 ? [z, y] : [x, y];
    uv.set([u / tile, v / tile], i * 2);
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return geometry;
}

export function smooth(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
