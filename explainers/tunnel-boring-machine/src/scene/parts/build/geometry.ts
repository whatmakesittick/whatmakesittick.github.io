import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Matrix4,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { CUT } from '../../../model/layout';

export const TAU = Math.PI * 2;
export type Rgb = readonly [number, number, number];
export type Angle = (r: number, z: number) => number;
export type Shade = (r: number, z: number, cap: boolean) => Rgb;
export type Window = readonly [from: Angle, to: Angle];

const WHITE: Rgb = [1, 1, 1];
const UP = new Vector3(0, 1, 0);

export function hash(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function rgb(hex: string, scale = 1): Rgb {
  const colour = new Color(hex);
  return [colour.r * scale, colour.g * scale, colour.b * scale];
}

export function cutEnd(r: number): number {
  return Math.asin(Math.max(-1, CUT.floorY / r));
}

export const KEPT: Window = [() => Math.PI / 2, (r) => TAU + cutEnd(r)];
export const REMOVED: Window = [(r) => cutEnd(r), () => Math.PI / 2];

export function v2(points: readonly (readonly [number, number])[]): Vector2[] {
  return points.map(([x, y]) => new Vector2(x, y));
}

function ccw(profile: readonly Vector2[]): Vector2[] {
  let area = 0;
  profile.forEach((p, i) => {
    const q = profile[(i + 1) % profile.length];
    area += p.x * q.y - q.x * p.y;
  });
  return area < 0 ? [...profile].reverse() : [...profile];
}

class Sink {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  readonly color: number[] = [];

  push(p: Vector3, n: Vector3, uv: readonly [number, number], c: Rgb): void {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(uv[0], uv[1]);
    this.color.push(c[0], c[1], c[2]);
  }

  geometry(): BufferGeometry {
    return new BufferGeometry()
      .setAttribute('position', new Float32BufferAttribute(this.position, 3))
      .setAttribute('normal', new Float32BufferAttribute(this.normal, 3))
      .setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
      .setAttribute('color', new Float32BufferAttribute(this.color, 3));
  }
}

export interface SweepOptions {
  steps: number;
  caps?: boolean;
  shade?: Shade;
  uv?: (phi: number, r: number, z: number, nr: number, nz: number) => readonly [number, number];
}

function at(r: number, z: number, phi: number): Vector3 {
  return new Vector3(Math.cos(phi) * r, Math.sin(phi) * r, z);
}

export function sweep(
  outline: readonly Vector2[],
  [from, to]: Window,
  { steps, caps = true, shade = () => WHITE, uv = (phi, _r, z) => [phi, z] }: SweepOptions,
): BufferGeometry {
  const profile = ccw(outline);
  const sink = new Sink();
  const phiOf = (p: Vector2, t: number) => from(p.x, p.y) + (to(p.x, p.y) - from(p.x, p.y)) * t;
  profile.forEach((a, i) => {
    const b = profile[(i + 1) % profile.length];
    const len = a.distanceTo(b) || 1;
    const n2 = [(b.y - a.y) / len, -(b.x - a.x) / len];
    const corner = (p: Vector2, t: number) => {
      const phi = phiOf(p, t);
      const n = new Vector3(Math.cos(phi) * n2[0], Math.sin(phi) * n2[0], n2[1]);
      sink.push(at(p.x, p.y, phi), n, uv(phi, p.x, p.y, n2[0], n2[1]), shade(p.x, p.y, false));
    };
    for (let j = 0; j < steps; j += 1) {
      const t0 = j / steps;
      const t1 = (j + 1) / steps;
      [
        [a, t0],
        [a, t1],
        [b, t1],
        [a, t0],
        [b, t1],
        [b, t0],
      ].forEach(([p, t]) => corner(p as Vector2, t as number));
    }
  });
  if (caps)
    [0, 1].forEach((t) => cap(sink, profile, t === 0 ? from : to, t === 0 ? -1 : 1, shade, uv));
  return sink.geometry();
}

function cap(
  sink: Sink,
  profile: readonly Vector2[],
  angle: Angle,
  sign: number,
  shade: Shade,
  uv: NonNullable<SweepOptions['uv']>,
): void {
  const flat = new ShapeGeometry(new Shape([...profile]));
  const position = flat.getAttribute('position');
  const index = flat.getIndex();
  const count = index ? index.count : position.count;
  const corners: Vector3[] = [];
  const meta: [number, number, number][] = [];
  for (let k = 0; k < count; k += 1) {
    const i = index ? index.getX(k) : k;
    const r = position.getX(i);
    const z = position.getY(i);
    const phi = angle(r, z);
    corners.push(at(r, z, phi));
    meta.push([r, z, phi]);
  }
  for (let k = 0; k < corners.length; k += 3) {
    const phi0 = meta[k][2];
    const want = new Vector3(-Math.sin(phi0), Math.cos(phi0), 0).multiplyScalar(sign);
    const face = new Vector3()
      .subVectors(corners[k + 1], corners[k])
      .cross(new Vector3().subVectors(corners[k + 2], corners[k]));
    const order = face.dot(want) < 0 ? [0, 2, 1] : [0, 1, 2];
    order.forEach((o) => {
      const [r, z, phi] = meta[k + o];
      sink.push(corners[k + o], want, uv(phi, r, z, 0, 0), shade(r, z, true));
    });
  }
  flat.dispose();
}

export function paint(geometry: BufferGeometry, colour: Rgb): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  if (plain !== geometry) geometry.dispose();
  const count = plain.getAttribute('position').count;
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) values.set(colour, i * 3);
  return plain.setAttribute('color', new Float32BufferAttribute(values, 3));
}

export function box(
  size: readonly [number, number, number],
  centre: readonly [number, number, number],
  colour: Rgb = WHITE,
): BufferGeometry {
  return paint(new BoxGeometry(...size).translate(...centre), colour);
}

export function bar(from: Vector3, to: Vector3, width: number, height: number, colour: Rgb) {
  const geometry = new BoxGeometry(width, height, from.distanceTo(to));
  const up = Math.abs(to.clone().sub(from).normalize().y) > 0.95 ? new Vector3(0, 0, 1) : UP;
  const matrix = new Matrix4().lookAt(to, from, up).setPosition(from.clone().lerp(to, 0.5));
  return paint(geometry.applyMatrix4(matrix), colour);
}

export function rod(
  from: Vector3,
  to: Vector3,
  radius: number,
  colour: Rgb,
  sides = 8,
  open = false,
) {
  const geometry = new CylinderGeometry(radius, radius, from.distanceTo(to), sides, 1, open);
  const y = to.clone().sub(from).normalize();
  const helper = Math.abs(y.y) > 0.99 ? new Vector3(1, 0, 0) : UP;
  const x = new Vector3().crossVectors(helper, y).normalize();
  const z = new Vector3().crossVectors(x, y).normalize();
  const matrix = new Matrix4().makeBasis(x, y, z).setPosition(from.clone().lerp(to, 0.5));
  return paint(geometry.applyMatrix4(matrix), colour);
}
