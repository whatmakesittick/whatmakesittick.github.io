import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, FULL_TURN } from '@core/math';
import { superPow } from '../geometry/shapes';

export interface Ring {
  readonly y: number;
  readonly rx: number;
  readonly rz: number;
  readonly cx?: number;
  readonly cz?: number;
  readonly power?: number;
}

interface RingAt {
  rx: number;
  rz: number;
  cx: number;
  cz: number;
  power: number;
}

export type EdgeAt = (angle: number) => number;

export interface LoftOptions {
  readonly rings: readonly Ring[];
  readonly rows: number;
  readonly columns: number;
  readonly arc?: readonly [number, number];
  readonly wall?: number;
  readonly bevel?: number;
  readonly bottom?: EdgeAt;
  readonly top?: EdgeAt;
}

interface ProfilePoint {
  readonly v: number;
  readonly inset: number;
  readonly offset: number;
}

const ELLIPSE = 2;
const DEFAULTS: RingAt = { rx: 0, rz: 0, cx: 0, cz: 0, power: ELLIPSE };
const KEYS = Object.keys(DEFAULTS) as (keyof RingAt)[];
const BEVEL_STEPS = [0, 0.3, 1];
const END_BEVEL = 0.35;

export const INNER_ATTRIBUTE = 'shellInner';

export function ring(y: number, rx: number, rz: number, cz = 0, power = ELLIPSE, cx = 0): Ring {
  return { y, rx, rz, cx, cz, power };
}

function catmull(a: number, b: number, c: number, d: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3)
  );
}

export function ringAt(rings: readonly Ring[], y: number, out: RingAt = { ...DEFAULTS }): RingAt {
  const last = rings.length - 1;
  let i = 0;
  while (i < last - 1 && y > rings[i + 1].y) i += 1;
  const t = clamp((y - rings[i].y) / (rings[i + 1].y - rings[i].y), 0, 1);
  for (const key of KEYS) {
    const at = (k: number) => rings[clamp(k, 0, last)][key] ?? DEFAULTS[key];
    out[key] = catmull(at(i - 1), at(i), at(i + 1), at(i + 2), t);
  }
  out.rx = Math.max(0, out.rx);
  out.rz = Math.max(0, out.rz);
  return out;
}

export function ringPoint(ring: RingAt, angle: number, offset: number, out: number[]): void {
  const e = ELLIPSE / ring.power;
  out[0] = ring.cx + Math.max(0, ring.rx + offset) * superPow(Math.sin(angle), e);
  out[2] = ring.cz + Math.max(0, ring.rz + offset) * superPow(Math.cos(angle), e);
}

function profileOf(rows: number, wall?: number, bevel = 0): ProfilePoint[] {
  const outer = Array.from({ length: rows + 1 }, (_, k) => ({ v: k / rows, inset: 0, offset: 0 }));
  if (wall === undefined) return outer;
  const rim = (v: number, inner: boolean) =>
    BEVEL_STEPS.map((s) => ({
      v,
      inset: bevel * (1 - s),
      offset: inner ? -wall + bevel * s : -bevel * s,
    }));
  const inner = outer.map(({ v }) => ({ v, inset: 0, offset: -wall })).reverse();
  return [
    ...outer.slice(1, -1),
    ...rim(1, false),
    ...rim(1, true).reverse(),
    ...inner.slice(1, -1),
    ...rim(0, true),
    ...rim(0, false).reverse(),
  ];
}

function columnAngles(a0: number, a1: number, columns: number, closed: boolean, bevel: number) {
  const step = (a1 - a0) / columns;
  const result = Array.from({ length: closed ? columns : columns + 1 }, (_, c) => [
    a0 + step * c,
    0,
  ]);
  if (closed || bevel <= 0) return result;
  const rim = (from: number, sign: number) => [from + sign * step * 0.4 * END_BEVEL, 1 - END_BEVEL];
  return [[a0, 1], rim(a0, 1), ...result.slice(1, -1), rim(a1, -1), [a1, 1]];
}

export function loft(options: LoftOptions): BufferGeometry {
  const { rings, rows, columns, wall, bevel = 0 } = options;
  const [a0, a1] = options.arc ?? [-Math.PI, Math.PI];
  const closedAround = a1 - a0 >= FULL_TURN - 1e-6;
  const closedProfile = wall !== undefined;
  const profile = profileOf(rows, wall, bevel);
  const bottom = options.bottom ?? (() => rings[0].y);
  const top = options.top ?? (() => rings[rings.length - 1].y);
  const ring = { ...DEFAULTS };
  const point = [0, 0, 0];
  const positions: number[] = [];
  const indices: number[] = [];
  const inner: number[] = [];
  const angles = columnAngles(a0, a1, columns, closedAround, closedProfile ? bevel : 0);
  for (const [angle, shrink] of angles) {
    const yb = bottom(angle);
    const yt = top(angle);
    for (const p of profile) {
      const y = yb + (yt - yb) * p.v + (p.v < 0.5 ? 1 : -1) * p.inset;
      const amount = bevel * shrink;
      const offset = amount > 0 ? clamp(p.offset, -(wall ?? 0) + amount, -amount) : p.offset;
      ringPoint(ringAt(rings, y, ring), angle, offset, point);
      positions.push(point[0], y, point[2]);
      inner.push(closedProfile && p.offset < -wall / 2 ? 1 : 0);
    }
  }
  const n = profile.length;
  const cols = angles.length;
  const quad = (a: number, b: number, d: number, e: number) => indices.push(a, b, d, b, e, d);
  for (let c = 0; c < (closedAround ? cols : cols - 1); c += 1) {
    for (let r = 0; r < (closedProfile ? n : n - 1); r += 1) {
      const c1 = ((c + 1) % cols) * n;
      const r1 = (r + 1) % n;
      quad(c * n + r, c1 + r, c * n + r1, c1 + r1);
    }
  }
  if (closedProfile && !closedAround) {
    const end = (cols - 1) * n;
    for (let k = 1; k < n - 1; k += 1) indices.push(0, k, k + 1);
    for (let k = 1; k < n - 1; k += 1) indices.push(end, end + k + 1, end + k);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute(INNER_ATTRIBUTE, new Float32BufferAttribute(inner, 1));
  geometry.setIndex(indices);
  return finish(geometry);
}

export function withInner(geometry: BufferGeometry): BufferGeometry {
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute(INNER_ATTRIBUTE, new Float32BufferAttribute(new Float32Array(count), 1));
  return geometry;
}

export function finish(geometry: BufferGeometry): BufferGeometry {
  geometry.deleteAttribute('uv');
  geometry.deleteAttribute('normal');
  const welded = mergeVertices(geometry, 1e-6);
  geometry.dispose();
  welded.computeVertexNormals();
  return welded;
}

export function merged(parts: BufferGeometry[]): BufferGeometry {
  const result = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return result;
}
