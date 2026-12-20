import { BufferGeometry, Float32BufferAttribute, Matrix4 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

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
  readonly bulge?: (angle: number, v: number) => number;
}

const ELLIPSE = 2;
const FULL_TURN = Math.PI * 2;
const BEVEL_STEPS = [0, 0.3, 1] as const;
const END_BEVEL = [0, 0.35, 1] as const;

export const INNER_ATTRIBUTE = 'shellInner';

function catmull(a: number, b: number, c: number, d: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3)
  );
}

function field(ring: Ring, key: keyof RingAt): number {
  if (key === 'cx') return ring.cx ?? 0;
  if (key === 'cz') return ring.cz ?? 0;
  if (key === 'power') return ring.power ?? ELLIPSE;
  return ring[key];
}

export function ringAt(rings: readonly Ring[], y: number, out: RingAt): RingAt {
  const last = rings.length - 1;
  let i = 0;
  while (i < last - 1 && y > rings[i + 1].y) i += 1;
  const span = rings[i + 1].y - rings[i].y;
  const t = Math.min(1, Math.max(0, (y - rings[i].y) / span));
  const pick = (k: number) => rings[Math.min(last, Math.max(0, k))];
  for (const key of ['rx', 'rz', 'cx', 'cz', 'power'] as const) {
    out[key] = catmull(
      field(pick(i - 1), key),
      field(pick(i), key),
      field(pick(i + 1), key),
      field(pick(i + 2), key),
      t,
    );
  }
  out.rx = Math.max(0, out.rx);
  out.rz = Math.max(0, out.rz);
  return out;
}

function superPow(value: number, exponent: number): number {
  return Math.sign(value) * Math.abs(value) ** exponent;
}

export function ringPoint(ring: RingAt, angle: number, offset: number, out: number[]): void {
  const e = ELLIPSE / ring.power;
  out[0] = ring.cx + Math.max(0, ring.rx + offset) * superPow(Math.sin(angle), e);
  out[2] = ring.cz + Math.max(0, ring.rz + offset) * superPow(Math.cos(angle), e);
}

interface ProfilePoint {
  readonly v: number;
  readonly inset: number;
  readonly offset: number;
}

function wallProfile(rows: number, wall: number, bevel: number): ProfilePoint[] {
  const outer: ProfilePoint[] = [];
  for (let k = 0; k <= rows; k += 1) outer.push({ v: k / rows, inset: 0, offset: 0 });
  const rim = (v: number, inner: boolean): ProfilePoint[] =>
    BEVEL_STEPS.map((s) => ({
      v,
      inset: bevel * (1 - s),
      offset: inner ? -wall + bevel * s : -bevel * s,
    }));
  const topOuter = rim(1, false);
  const topInner = rim(1, true).reverse();
  const inner = outer.map((p) => ({ v: p.v, inset: 0, offset: -wall })).reverse();
  const bottomInner = rim(0, true);
  const bottomOuter = rim(0, false).reverse();
  return [
    ...outer.slice(1, -1),
    ...topOuter,
    ...topInner,
    ...inner.slice(1, -1),
    ...bottomInner,
    ...bottomOuter,
  ];
}

function singleProfile(rows: number): ProfilePoint[] {
  const points: ProfilePoint[] = [];
  for (let k = 0; k <= rows; k += 1) points.push({ v: k / rows, inset: 0, offset: 0 });
  return points;
}

export function loft(options: LoftOptions): BufferGeometry {
  const { rings, rows, columns, wall, bevel = 0 } = options;
  const [a0, a1] = options.arc ?? [-Math.PI, Math.PI];
  const closedAround = a1 - a0 >= FULL_TURN - 1e-6;
  const closedProfile = wall !== undefined;
  const profile = closedProfile ? wallProfile(rows, wall, bevel) : singleProfile(rows);
  const bottom = options.bottom ?? (() => rings[0].y);
  const top = options.top ?? (() => rings[rings.length - 1].y);
  const ring: RingAt = { rx: 0, rz: 0, cx: 0, cz: 0, power: ELLIPSE };
  const point = [0, 0, 0];
  const positions: number[] = [];
  const indices: number[] = [];
  const inner: number[] = [];
  const columnsAt = columnAngles(a0, a1, columns, closedAround, closedProfile ? bevel : 0);
  const cols = columnsAt.length;
  for (const [angle, shrink] of columnsAt) {
    const yb = bottom(angle);
    const yt = top(angle);
    for (const p of profile) {
      const direction = p.v < 0.5 ? 1 : -1;
      const y = yb + (yt - yb) * p.v + direction * p.inset;
      const offset = shrunk(p.offset, wall ?? 0, bevel * shrink);
      ringAt(rings, y, ring);
      ringPoint(ring, angle, offset + (options.bulge?.(angle, p.v) ?? 0), point);
      positions.push(point[0], y, point[2]);
      inner.push(wall !== undefined && p.offset < -wall / 2 ? 1 : 0);
    }
  }
  const n = profile.length;
  const rowsAround = closedProfile ? n : n - 1;
  const colsAround = closedAround ? cols : cols - 1;
  for (let c = 0; c < colsAround; c += 1) {
    const c1 = (c + 1) % cols;
    for (let r = 0; r < rowsAround; r += 1) {
      const r1 = (r + 1) % n;
      const a = c * n + r;
      const b = c1 * n + r;
      const d = c * n + r1;
      const e = c1 * n + r1;
      indices.push(a, b, d, b, e, d);
    }
  }
  if (closedProfile && !closedAround) {
    capColumn(indices, 0, n, false);
    capColumn(indices, (cols - 1) * n, n, true);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute(INNER_ATTRIBUTE, new Float32BufferAttribute(inner, 1));
  geometry.setIndex(indices);
  return finish(geometry);
}

function columnAngles(
  a0: number,
  a1: number,
  columns: number,
  closedAround: boolean,
  bevel: number,
): [number, number][] {
  const step = (a1 - a0) / columns;
  const result: [number, number][] = [];
  const count = closedAround ? columns : columns + 1;
  for (let c = 0; c < count; c += 1) result.push([a0 + step * c, 0]);
  if (closedAround || bevel <= 0) return result;
  const rim = (from: number, sign: number): [number, number][] =>
    END_BEVEL.slice(1, -1).map((s) => [from + sign * step * 0.4 * s, 1 - s]);
  return [[a0, 1], ...rim(a0, 1), ...result.slice(1, -1), ...rim(a1, -1).reverse(), [a1, 1]];
}

function shrunk(offset: number, wall: number, amount: number): number {
  if (amount <= 0) return offset;
  return Math.min(-amount, Math.max(-wall + amount, offset));
}

function capColumn(indices: number[], start: number, count: number, flip: boolean): void {
  for (let k = 1; k < count - 1; k += 1) {
    if (flip) indices.push(start, start + k + 1, start + k);
    else indices.push(start, start + k, start + k + 1);
  }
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

const MIRROR_X = new Matrix4().makeScale(-1, 1, 1);

export function mirrored(geometry: BufferGeometry): BufferGeometry {
  const copy = geometry.clone().applyMatrix4(MIRROR_X);
  const index = copy.getIndex();
  if (index) {
    const order = index.array;
    for (let i = 0; i < order.length; i += 3) {
      const second = order[i + 1];
      order[i + 1] = order[i + 2];
      order[i + 2] = second;
    }
    index.needsUpdate = true;
  }
  copy.computeVertexNormals();
  return copy;
}
