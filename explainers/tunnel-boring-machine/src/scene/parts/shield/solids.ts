import {
  BoxGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Matrix4,
  Path,
  Shape,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';

export const TAU = Math.PI * 2;
export const Z_AXIS = new Vector3(0, 0, 1);
const SHARP_STEP = 0.002;
const RADIAL_SNAP = 0.9;

export type Rgb = readonly [number, number, number];
export type Profile = readonly (readonly [r: number, z: number, smooth?: 1])[];

export function hash(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function polar(r: number, angle: number): Vector2 {
  return new Vector2(Math.cos(angle) * r, Math.sin(angle) * r);
}

export function arc(r: number, from: number, to: number, steps: number): Vector2[] {
  return Array.from({ length: steps + 1 }, (_, i) => polar(r, from + ((to - from) * i) / steps));
}

export function clip(
  points: readonly Vector2[],
  level: number,
  below: boolean,
  axis = 1,
): Vector2[] {
  const at = (p: Vector2) => p.getComponent(axis);
  const inside = (p: Vector2) => (below ? at(p) <= level : at(p) >= level);
  const out: Vector2[] = [];
  points.forEach((current, i) => {
    const previous = points[(i + points.length - 1) % points.length];
    if (inside(current) !== inside(previous)) {
      out.push(
        previous.clone().lerp(current, (level - at(previous)) / (at(current) - at(previous))),
      );
    }
    if (inside(current)) out.push(current);
  });
  return out;
}

export function prism(
  outline: readonly Vector2[],
  z0: number,
  z1: number,
  bevel = 0,
  holes: readonly (readonly Vector2[])[] = [],
): BufferGeometry {
  const shape = new Shape([...outline]);
  holes.forEach((hole) => shape.holes.push(new Path([...hole])));
  const geometry = new ExtrudeGeometry(shape, {
    depth: z1 - z0 - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
  });
  return geometry.translate(0, 0, z0 + bevel);
}

export function smoothRadial(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const radial = new Vector2();
  for (let i = 0; i < position.count; i += 1) {
    radial.set(position.getX(i), position.getY(i)).normalize();
    const dot = radial.x * normal.getX(i) + radial.y * normal.getY(i);
    if (Math.abs(dot) > RADIAL_SNAP)
      normal.setXYZ(i, radial.x * Math.sign(dot), radial.y * Math.sign(dot), 0);
  }
  return geometry;
}

export function sector(
  rIn: number,
  rOut: number,
  from: number,
  to: number,
  steps: number,
): Vector2[] {
  return [...arc(rOut, from, to, steps), ...arc(rIn, to, from, steps)];
}

export function block(x: number, y: number, z: number, bevel: number): BufferGeometry {
  const outline = [
    new Vector2(-x / 2, -y / 2),
    new Vector2(x / 2, -y / 2),
    new Vector2(x / 2, y / 2),
    new Vector2(-x / 2, y / 2),
  ];
  return prism(outline, -z / 2, z / 2, bevel);
}

export function lathe(profile: Profile, steps: number): BufferGeometry {
  const points: Vector2[] = [];
  profile.forEach(([r, z, smooth], i) => {
    points.push(new Vector2(r, z));
    const next = profile[i + 1];
    if (smooth || !next) return;
    points.push(new Vector2(r + (next[0] - r) * SHARP_STEP, z + (next[1] - z) * SHARP_STEP));
  });
  return new LatheGeometry(points, steps).rotateX(Math.PI / 2);
}

export function beam(from: Vector3, to: Vector3, width: number, height: number): BufferGeometry {
  const box = new BoxGeometry(width, height, from.distanceTo(to));
  const up = Math.abs(to.z - from.z) > 0.9 * from.distanceTo(to) ? new Vector3(0, 1, 0) : Z_AXIS;
  const matrix = new Matrix4().lookAt(to, from, up).setPosition(from.clone().lerp(to, 0.5));
  return box.applyMatrix4(matrix);
}

export function radialFrame(angle: number, r: number, z: number, tilt = 0): Matrix4 {
  const radial = new Vector3(Math.cos(angle), Math.sin(angle), 0);
  const along = new Vector3(-Math.sin(angle), Math.cos(angle), 0);
  const out = radial
    .clone()
    .multiplyScalar(Math.cos(tilt))
    .addScaledVector(Z_AXIS, -Math.sin(tilt));
  const forward = radial
    .clone()
    .multiplyScalar(Math.sin(tilt))
    .addScaledVector(Z_AXIS, Math.cos(tilt));
  return new Matrix4().makeBasis(out, along, forward).setPosition(radial.multiplyScalar(r).setZ(z));
}

export function tint(
  geometry: BufferGeometry,
  colour: (position: Vector3, normal: Vector3) => Rgb,
): BufferGeometry {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const p = new Vector3();
  const n = new Vector3();
  const values: number[] = [];
  for (let i = 0; i < position.count; i += 1) {
    values.push(...colour(p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i)));
  }
  return geometry.setAttribute('color', new Float32BufferAttribute(values, 3));
}

export function flat(shade: number, wear: number, exposure: number): () => Rgb {
  return () => [shade, wear, exposure];
}
