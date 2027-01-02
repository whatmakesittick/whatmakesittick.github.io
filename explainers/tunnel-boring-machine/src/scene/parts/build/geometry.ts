import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Matrix4,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { FULL_TURN } from '@core/math';
import { CUT } from '../../../model/layout';
import { FINISH } from '../../finishes';

export type Rgb = readonly [number, number, number];
export type Xyz = readonly [number, number, number];
export type Angle = (r: number, z: number) => number;
export type Shade = (r: number, z: number, cap: boolean) => Rgb;
export type Window = readonly [from: Angle, to: Angle];
type Uv = (phi: number, r: number, z: number, nr: number) => readonly [number, number];

const WHITE: Rgb = [1, 1, 1];
export const PAINT = { ...FINISH.machinePaint, color: '#ffffff', vertexColors: true };

export function hash(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function rgb(hex: string, scale = 1): Rgb {
  const { r, g, b } = new Color(hex).multiplyScalar(scale);
  return [r, g, b];
}

export const at = (x: number, y: number, z: number) => new Vector3(x, y, z);

const cutEnd = (r: number) => Math.asin(Math.max(-1, CUT.floorY / r));

export const KEPT: Window = [() => Math.PI / 2, (r) => FULL_TURN + cutEnd(r)];
export const REMOVED: Window = [cutEnd, () => Math.PI / 2];
export const WHOLE: Window = [() => 0, () => FULL_TURN];

export function v2(points: readonly (readonly [number, number])[]): Vector2[] {
  return points.map(([x, y]) => new Vector2(x, y));
}

export interface SweepOptions {
  steps: number;
  caps?: boolean;
  shade?: Shade;
  uv?: Uv;
}

export function sweep(
  outline: readonly Vector2[],
  [from, to]: Window,
  { steps, caps = true, shade = () => WHITE, uv = (phi, _r, z) => [phi, z] }: SweepOptions,
): BufferGeometry {
  let area = 0;
  outline.forEach((p, i) => (area += p.cross(outline[(i + 1) % outline.length])));
  const profile = area < 0 ? [...outline].reverse() : outline;
  const data: number[][] = [[], [], [], []];
  const push = (r: number, z: number, phi: number, n: Xyz, nr: number, cap: boolean) =>
    [[Math.cos(phi) * r, Math.sin(phi) * r, z], n, uv(phi, r, z, nr), shade(r, z, cap)].forEach(
      (values, k) => data[k].push(...values),
    );
  const phiOf = (p: Vector2, t: number) => from(p.x, p.y) + (to(p.x, p.y) - from(p.x, p.y)) * t;
  profile.forEach((a, i) => {
    const b = profile[(i + 1) % profile.length];
    const len = a.distanceTo(b) || 1;
    const nr = (b.y - a.y) / len;
    const nz = -(b.x - a.x) / len;
    for (let j = 0; j < steps; j += 1)
      [a, a, b, a, b, b].forEach((p, k) => {
        const phi = phiOf(p, (j + [0, 1, 1, 0, 1, 0][k]) / steps);
        push(p.x, p.y, phi, [Math.cos(phi) * nr, Math.sin(phi) * nr, nz], nr, false);
      });
  });
  const flat = new ShapeGeometry(new Shape([...profile])).toNonIndexed();
  const corners = flat.getAttribute('position');
  if (caps && profile.length > 2)
    [from, to].forEach((angle, side) => {
      const sign = side * 2 - 1;
      for (let k = 0; k < corners.count; k += 3) {
        const phi0 = angle(corners.getX(k), corners.getY(k));
        const n: Xyz = [-Math.sin(phi0) * sign, Math.cos(phi0) * sign, 0];
        (sign > 0 ? [0, 2, 1] : [0, 1, 2]).forEach((o) => {
          const [r, z] = [corners.getX(k + o), corners.getY(k + o)];
          push(r, z, angle(r, z), n, 0, true);
        });
      }
    });
  flat.dispose();
  const geometry = new BufferGeometry();
  ['position', 'normal', 'uv', 'color'].forEach((name, k) =>
    geometry.setAttribute(name, new Float32BufferAttribute(data[k], k === 2 ? 2 : 3)),
  );
  return geometry;
}

export function paint(geometry: BufferGeometry, colour: Rgb = WHITE): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  if (plain !== geometry) geometry.dispose();
  const count = plain.getAttribute('position').count;
  const values = new Float32Array(count * 3).map((_, i) => colour[i % 3]);
  return plain.setAttribute('color', new Float32BufferAttribute(values, 3));
}

export function box(size: Xyz, centre: Xyz, colour?: Rgb): BufferGeometry {
  return paint(new BoxGeometry(...size).translate(...centre), colour);
}

export const lampBox = (x: number, y: number, z: number) => box([0.28, 0.14, 1.1], [x, y, z]);

function along(geometry: BufferGeometry, from: Vector3, to: Vector3, colour: Rgb) {
  const y = to.clone().sub(from).normalize();
  const x = at(Math.abs(y.y) > 0.99 ? 1 : 0, Math.abs(y.y) > 0.99 ? 0 : 1, 0)
    .cross(y)
    .normalize();
  const matrix = new Matrix4()
    .makeBasis(x, y, x.clone().cross(y))
    .setPosition(from.clone().lerp(to, 0.5));
  return paint(geometry.applyMatrix4(matrix), colour);
}

export function bar(from: Vector3, to: Vector3, width: number, height: number, colour: Rgb) {
  return along(new BoxGeometry(width, from.distanceTo(to), height), from, to, colour);
}

export function rod(from: Vector3, to: Vector3, r: number, colour: Rgb, sides = 8, open = false) {
  const length = from.distanceTo(to);
  return along(new CylinderGeometry(r, r, length, sides, 1, open), from, to, colour);
}

export function canvasTexture(
  width: number,
  height: number,
  draw: (g: CanvasRenderingContext2D) => void,
  srgb = true,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (g) draw(g);
  const texture = new CanvasTexture(canvas);
  if (srgb) texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

export function rect(g: CanvasRenderingContext2D, style: string, ...xywh: number[]): void {
  g.fillStyle = style;
  g.fillRect(xywh[0], xywh[1], xywh[2], xywh[3]);
}

export function speckle(
  g: CanvasRenderingContext2D,
  size: readonly [number, number, number, number],
  count: number,
  [lo, range, alpha, step]: readonly [number, number, number, number],
): void {
  const [w, h, sx, sy] = size;
  for (let i = 0; i < count; i += 1) {
    const s = lo + Math.floor(hash(i * 1.37) * range);
    rect(
      g,
      `rgba(${s},${s - step},${s - step * 3},${alpha})`,
      hash(i * 2.11) * w,
      hash(i * 3.17) * h,
      1 + hash(i) * sx,
      1 + hash(i * 5.3) * sy,
    );
  }
}
