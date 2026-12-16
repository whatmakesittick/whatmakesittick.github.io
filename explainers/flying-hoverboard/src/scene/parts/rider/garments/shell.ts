import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { MATRIX, multiplyInto } from '@core/figure/matrix';
import { computeNormals } from '@core/figure/normals';
import { FULL_TURN } from '@core/math';
import { AXES } from '../stance/measure';

const TRIANGLE = 3;
const STRIDE = MATRIX + AXES;
const WELD_DIGITS = 5;
const BINS = { rowM: 0.015, columns: 40 } as const;
const SPREAD_PASSES = 2;
const EDGE_KEY = 65536;

export const BODY = { normal: 3, anchor: 6, extras: 9 } as const;

export interface Patch {
  readonly stride: number;
  readonly records: number[];
  readonly indices: number[];
}

export function recordCount(patch: Patch): number {
  return patch.records.length / patch.stride;
}

export function vec(patch: Patch, v: number, at: number, out: Vector3): Vector3 {
  return out.fromArray(patch.records, v * patch.stride + at);
}

function welded(positions: Float32Array, indices: Uint16Array): number[] {
  const first = new Map<string, number>();
  const target = Array.from({ length: positions.length / AXES }, (_, v) => {
    const key = Array.from(positions.subarray(v * AXES, v * AXES + AXES), (x) =>
      x.toFixed(WELD_DIGITS),
    ).join();
    const known = first.get(key);
    if (known !== undefined) return known;
    first.set(key, v);
    return v;
  });
  return Array.from(indices, (v) => target[v]);
}

export function bodyPatch(
  figure: Figure,
  influence: ShellInfluence,
  extras: (v: number) => readonly number[],
): Patch {
  const records: number[] = [];
  for (let v = 0; v < figure.vertexCount; v++) {
    const point = figure.positions.subarray(v * AXES, v * AXES + AXES);
    records.push(...point, ...figure.normals.subarray(v * AXES, v * AXES + AXES), ...point);
    records.push(...extras(v));
    bodyWeights(figure, influence, v, records);
  }
  return {
    stride: records.length / figure.vertexCount,
    records,
    indices: welded(figure.positions, figure.indices),
  };
}

export function isCut(patch: Patch, v: number, field: number): boolean {
  return patch.records[v * patch.stride + field] === 0;
}

export function keepClear(patch: Patch, v: number, goal: number): void {
  const point = vec(patch, v, 0, new Vector3());
  const anchor = vec(patch, v, BODY.anchor, new Vector3());
  const normal = vec(patch, v, BODY.normal, new Vector3());
  const lift = point.clone().sub(anchor).dot(normal);
  if (lift >= goal) return;
  point.addScaledVector(normal, goal - lift).toArray(patch.records, v * patch.stride);
}

export function relaxPatch(
  patch: Patch,
  links: readonly number[][],
  [passes, amount]: readonly [number, number],
  field: number,
  fix: (v: number, edge: boolean) => void,
): void {
  const edges = new Set(
    boundaryEdges(patch.indices)
      .flat()
      .filter((v) => isCut(patch, v, field)),
  );
  for (let pass = 0; pass < passes; pass++) {
    smoothChannel(patch, links, 0, AXES, 1, () => amount);
    for (let v = 0; v < recordCount(patch); v++) fix(v, edges.has(v));
  }
}

export function towardAxis(point: Vector3, origin: Vector3, axis: Vector3): Vector3 {
  const offset = point.clone().sub(origin);
  return offset.addScaledVector(axis, -offset.dot(axis)).normalize().negate();
}

export interface ShellAxis {
  readonly origin: Vector3;
  readonly up: Vector3;
  readonly front: Vector3;
  readonly side: Vector3;
}

export class RadiusMap {
  private readonly rows: number;
  private readonly radii: Float32Array;
  private readonly floor: number;
  private readonly axis: ShellAxis;
  private readonly radial = new Vector3();

  constructor(floor: number, ceiling: number, axis: ShellAxis, least?: (height: number) => number) {
    this.floor = floor;
    this.axis = axis;
    this.rows = Math.ceil((ceiling - floor) / BINS.rowM) + 1;
    this.radii = new Float32Array(this.rows * BINS.columns);
    for (let r = 0; least && r < this.rows; r++) {
      this.radii.fill(least(floor + r * BINS.rowM), r * BINS.columns, (r + 1) * BINS.columns);
    }
  }

  private cell(point: Vector3): [number, number] {
    const { origin, up, front, side } = this.axis;
    const height = this.radial.copy(point).sub(origin).dot(up);
    this.radial.addScaledVector(up, -height);
    const row = Math.min(Math.max((height - this.floor) / BINS.rowM, 0), this.rows - 1);
    const turn = Math.atan2(this.radial.dot(side), this.radial.dot(front));
    return [row, ((turn + Math.PI) / FULL_TURN) * BINS.columns];
  }

  add(point: Vector3): void {
    const [row, column] = this.cell(point);
    const at = Math.round(row) * BINS.columns + (Math.floor(column) % BINS.columns);
    this.radii[at] = Math.max(this.radii[at], this.radial.length());
  }

  hang(): void {
    const { radii, rows } = this;
    for (let r = rows - 2; r >= 0; r--) {
      for (let c = 0; c < BINS.columns; c++) {
        radii[r * BINS.columns + c] = Math.max(
          radii[r * BINS.columns + c],
          radii[(r + 1) * BINS.columns + c],
        );
      }
    }
    for (let pass = 0; pass < SPREAD_PASSES; pass++) {
      const source = radii.slice();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < BINS.columns; c++) {
          const at = (cc: number): number =>
            source[r * BINS.columns + ((cc + BINS.columns) % BINS.columns)];
          radii[r * BINS.columns + c] = Math.max(at(c), (at(c - 1) + at(c + 1)) / 2);
        }
      }
    }
  }

  pushOut(point: Vector3, amount: number): void {
    const [row, column] = this.cell(point);
    const c0 = Math.floor(column - 0.5);
    const t = column - 0.5 - c0;
    const at = (c: number): number =>
      this.radii[Math.round(row) * BINS.columns + ((c + BINS.columns) % BINS.columns)];
    const goal = at(c0) * (1 - t) + at(c0 + 1) * t;
    const radius = this.radial.length();
    if (radius >= goal || radius === 0) return;
    point.addScaledVector(this.radial, ((goal - radius) / radius) * amount);
  }
}

function mix(patch: Patch, out: number[], a: number, b: number, t: number): number {
  const { stride, records } = patch;
  for (let k = 0; k < stride; k++) {
    out.push(records[a * stride + k] + (records[b * stride + k] - records[a * stride + k]) * t);
  }
  return out.length / stride - 1;
}

export function clipPatch(patch: Patch, field: number): Patch {
  const { stride, records, indices } = patch;
  const out: number[] = records.slice();
  const cuts = new Map<number, number>();
  const count = recordCount(patch);
  const value = (v: number): number => records[v * stride + field];
  const cut = (a: number, b: number): number => {
    const key = Math.min(a, b) * count + Math.max(a, b);
    let at = cuts.get(key);
    if (at === undefined) {
      at = mix(patch, out, a, b, value(a) / (value(a) - value(b)));
      out[at * stride + field] = 0;
      cuts.set(key, at);
    }
    return at;
  };
  const kept: number[] = [];
  for (let t = 0; t < indices.length; t += TRIANGLE) {
    const corners = [indices[t], indices[t + 1], indices[t + 2]];
    const polygon: number[] = [];
    corners.forEach((a, k) => {
      const b = corners[(k + 1) % TRIANGLE];
      if (value(a) >= 0) polygon.push(a);
      if (value(a) >= 0 !== value(b) >= 0) polygon.push(cut(a, b));
    });
    for (let k = 1; k + 1 < polygon.length; k++) kept.push(polygon[0], polygon[k], polygon[k + 1]);
  }
  return compact({ stride, records: out, indices: kept });
}

export function compact(patch: Patch): Patch {
  const { stride, records, indices } = patch;
  const map = new Map<number, number>();
  const out: number[] = [];
  const kept = indices.map((v) => {
    let at = map.get(v);
    if (at === undefined) {
      at = map.size;
      map.set(v, at);
      for (let k = 0; k < stride; k++) out.push(records[v * stride + k]);
    }
    return at;
  });
  return { stride, records: out, indices: kept };
}

export function subdivide(patch: Patch): Patch {
  const { stride, indices } = patch;
  const out = patch.records.slice();
  const count = recordCount(patch);
  const mids = new Map<number, number>();
  const mid = (a: number, b: number): number => {
    const key = Math.min(a, b) * count + Math.max(a, b);
    let at = mids.get(key);
    if (at === undefined) {
      at = mix(patch, out, a, b, 0.5);
      mids.set(key, at);
    }
    return at;
  };
  const split: number[] = [];
  for (let t = 0; t < indices.length; t += TRIANGLE) {
    const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]];
    const [ab, bc, ca] = [mid(a, b), mid(b, c), mid(c, a)];
    split.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return { stride, records: out, indices: split };
}

export function neighbours(count: number, indices: readonly number[]): number[][] {
  const sets = Array.from({ length: count }, () => new Set<number>());
  for (let t = 0; t < indices.length; t += TRIANGLE) {
    for (let k = 0; k < TRIANGLE; k++) {
      const a = indices[t + k];
      sets[a].add(indices[t + ((k + 1) % TRIANGLE)]);
      sets[a].add(indices[t + ((k + 2) % TRIANGLE)]);
    }
  }
  return sets.map((set) => [...set]);
}

export function boundaryEdges(indices: readonly number[]): [number, number][] {
  const seen = new Map<number, [number, number]>();
  for (let t = 0; t < indices.length; t += TRIANGLE) {
    for (let k = 0; k < TRIANGLE; k++) {
      const a = indices[t + k];
      const b = indices[t + ((k + 1) % TRIANGLE)];
      if (!seen.delete(b * EDGE_KEY + a)) seen.set(a * EDGE_KEY + b, [a, b]);
    }
  }
  return [...seen.values()];
}

export function patchNormals(patch: Patch): Float32Array {
  const count = recordCount(patch);
  const positions = new Float32Array(count * AXES);
  for (let v = 0; v < count; v++) {
    for (let a = 0; a < AXES; a++) positions[v * AXES + a] = patch.records[v * patch.stride + a];
  }
  const normals = new Float32Array(count * AXES);
  computeNormals(positions, Uint16Array.from(patch.indices), normals);
  return normals;
}

interface Direction {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export type RimOf = (v: number) => readonly [sink: Direction, along: Direction] | null;

export function addRims(patch: Patch, thickness: number, depth: number, rimOf: RimOf): Patch {
  const { stride } = patch;
  const records = patch.records.slice();
  const indices = patch.indices.slice();
  const rims = new Map<number, [number, number]>();
  const copy = (v: number, offset: readonly number[]): number => {
    for (let k = 0; k < stride; k++)
      records.push(records[v * stride + k] + (k < AXES ? offset[k] : 0));
    return records.length / stride - 1;
  };
  const rim = (v: number, sink: Direction, along: Direction): [number, number] => {
    const known = rims.get(v);
    if (known) return known;
    const inner = [sink.x * thickness, sink.y * thickness, sink.z * thickness];
    const made: [number, number] = [
      copy(v, inner),
      copy(v, [inner[0] + along.x * depth, inner[1] + along.y * depth, inner[2] + along.z * depth]),
    ];
    rims.set(v, made);
    return made;
  };
  boundaryEdges(indices).forEach(([a, b]) => {
    const atA = rimOf(a);
    const atB = rimOf(b);
    if (!atA || !atB) return;
    const [a1, a2] = rim(a, ...atA);
    const [b1, b2] = rim(b, ...atB);
    indices.push(b, a, a1, b, a1, b1, b1, a1, a2, b1, a2, b2);
  });
  return { stride, records, indices };
}

export function smoothChannel(
  patch: Patch,
  links: readonly number[][],
  from: number,
  width: number,
  passes: number,
  weight: (v: number) => number,
): void {
  const { stride, records } = patch;
  const source = new Float64Array(links.length * width);
  for (let pass = 0; pass < passes; pass++) {
    for (let v = 0; v < links.length; v++) {
      for (let k = 0; k < width; k++) source[v * width + k] = records[v * stride + from + k];
    }
    for (let v = 0; v < links.length; v++) {
      const near = links[v];
      const w = weight(v);
      if (w === 0 || near.length === 0) continue;
      for (let k = 0; k < width; k++) {
        let sum = 0;
        for (let n = 0; n < near.length; n++) sum += source[near[n] * width + k];
        records[v * stride + from + k] += w * (sum / near.length - source[v * width + k]);
      }
    }
  }
}

export interface ShellInfluence {
  readonly joints: readonly number[];
  readonly slot: Int32Array;
}

export function shellInfluence(figure: Figure, remap: (name: string) => string): ShellInfluence {
  const slot = new Int32Array(figure.jointCount).fill(-1);
  const joints: number[] = [];
  figure.jointNames.forEach((name, j) => {
    const target = figure.jointIndex(remap(name));
    if (!joints.includes(target)) joints.push(target);
    slot[j] = joints.indexOf(target);
  });
  return { joints, slot };
}

export function bodyWeights(
  figure: Figure,
  influence: ShellInfluence,
  v: number,
  out: number[],
): void {
  const { start, joints, weights } = figure.skin;
  const at = out.length;
  influence.joints.forEach(() => out.push(0));
  for (let i = start[v]; i < start[v + 1]; i++) out[at + influence.slot[joints[i]]] += weights[i];
}

const MAX_INFLUENCES = 4;
const COMPOSED = new Float64Array(STRIDE);

function invertInto(source: Float64Array, out: Float64Array, at: number): void {
  const [a, b, c, d, e, f, g, h, i] = source.subarray(at, at + MATRIX);
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const inv = [
    e * i - f * h,
    c * h - b * i,
    b * f - c * e,
    f * g - d * i,
    a * i - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ].map((x) => x / det);
  out.set(inv, at);
  for (let r = 0; r < AXES; r++) {
    out[at + MATRIX + r] = -(
      inv[r * AXES] * source[at + MATRIX] +
      inv[r * AXES + 1] * source[at + MATRIX + 1] +
      inv[r * AXES + 2] * source[at + MATRIX + 2]
    );
  }
}

function composeInto(transforms: Float64Array, inverse: Float64Array, at: number): void {
  multiplyInto(COMPOSED, 0, transforms, at, inverse, at);
  for (let r = 0; r < AXES; r++) {
    COMPOSED[MATRIX + r] = transforms[at + MATRIX + r];
    for (let k = 0; k < AXES; k++)
      COMPOSED[MATRIX + r] += transforms[at + r * AXES + k] * inverse[at + MATRIX + k];
  }
  transforms.set(COMPOSED, at);
}

export class ShellSkin {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint16Array;
  private readonly rest: Float32Array;
  private readonly restNormals: Float32Array;
  private readonly joints: Uint8Array;
  private readonly weights: Float32Array;
  private readonly figureJoints: readonly number[];
  private readonly transforms: Float64Array;
  private readonly inverse: Float64Array;
  private readonly blend = new Float64Array(STRIDE);
  private readonly figure: Figure;

  constructor(figure: Figure, patch: Patch, joints: readonly number[], weightsAt: number) {
    const count = recordCount(patch);
    const { stride, records } = patch;
    this.figure = figure;
    this.figureJoints = joints;
    this.rest = new Float32Array(count * AXES);
    this.positions = new Float32Array(count * AXES);
    this.normals = new Float32Array(count * AXES);
    this.indices = Uint16Array.from(patch.indices);
    this.joints = new Uint8Array(count * MAX_INFLUENCES);
    this.weights = new Float32Array(count * MAX_INFLUENCES);
    this.transforms = new Float64Array(joints.length * STRIDE);
    this.inverse = new Float64Array(joints.length * STRIDE);
    this.solveTransforms();
    for (let k = 0; k < joints.length; k++) invertInto(this.transforms, this.inverse, k * STRIDE);
    const order = joints.map((_, k) => k);
    for (let v = 0; v < count; v++) {
      for (let a = 0; a < AXES; a++) this.rest[v * AXES + a] = records[v * stride + a];
      const w = (k: number): number => Math.max(records[v * stride + weightsAt + k], 0);
      const top = order
        .filter((k) => w(k) > 0)
        .sort((a, b) => w(b) - w(a))
        .slice(0, MAX_INFLUENCES);
      const total = top.reduce((sum, k) => sum + w(k), 0) || 1;
      top.forEach((k, i) => {
        this.joints[v * MAX_INFLUENCES + i] = k;
        this.weights[v * MAX_INFLUENCES + i] = w(k) / total;
      });
    }
    this.restNormals = patchNormals(patch);
  }

  update(): void {
    this.solveTransforms();
    for (let k = 0; k < this.figureJoints.length; k++)
      composeInto(this.transforms, this.inverse, k * STRIDE);
    const { rest, restNormals, positions, normals, joints, weights, transforms: m } = this;
    const blend = this.blend;
    for (let v = 0; v < rest.length / AXES; v++) {
      const first = v * MAX_INFLUENCES;
      const lead = joints[first] * STRIDE;
      let from = m;
      let at = lead;
      if (weights[first + 1] > 0) {
        for (let k = 0; k < STRIDE; k++) blend[k] = weights[first] * m[lead + k];
        for (let i = first + 1; i < first + MAX_INFLUENCES && weights[i] > 0; i++) {
          const other = joints[i] * STRIDE;
          for (let k = 0; k < STRIDE; k++) blend[k] += weights[i] * m[other + k];
        }
        from = blend;
        at = 0;
      }
      const i = v * AXES;
      const [x, y, z] = [rest[i], rest[i + 1], rest[i + 2]];
      const [u, n, p] = [restNormals[i], restNormals[i + 1], restNormals[i + 2]];
      for (let r = 0; r < AXES; r++) {
        const row = at + r * AXES;
        positions[i + r] =
          from[row] * x + from[row + 1] * y + from[row + 2] * z + from[at + MATRIX + r];
        normals[i + r] = from[row] * u + from[row + 1] * n + from[row + 2] * p;
      }
    }
  }

  private solveTransforms(): void {
    const { bindRotations, bindTranslations, bindScales } = this.figure.skeleton;
    const rotations = this.figure.jointMatrices;
    const { jointPositions, jointScales } = this.figure;
    this.figureJoints.forEach((joint, k) => {
      const at = k * STRIDE;
      multiplyInto(this.transforms, at, rotations, joint * MATRIX, bindRotations, joint * MATRIX);
      const scale = jointScales[joint] * bindScales[joint];
      for (let i = 0; i < MATRIX; i++) this.transforms[at + i] *= scale;
      for (let a = 0; a < AXES; a++) {
        const r = joint * MATRIX + a * AXES;
        this.transforms[at + MATRIX + a] =
          jointPositions[joint * AXES + a] +
          jointScales[joint] *
            (rotations[r] * bindTranslations[joint * AXES] +
              rotations[r + 1] * bindTranslations[joint * AXES + 1] +
              rotations[r + 2] * bindTranslations[joint * AXES + 2]);
      }
    });
  }
}

export class ShellMesh {
  readonly geometry = new BufferGeometry();
  private readonly skin: ShellSkin;

  constructor(figure: Figure, patch: Patch, joints: readonly number[], weightsAt: number) {
    this.skin = new ShellSkin(figure, patch, joints, weightsAt);
    this.geometry.setAttribute('position', new BufferAttribute(this.skin.positions, AXES));
    this.geometry.setAttribute('normal', new BufferAttribute(this.skin.normals, AXES));
    this.geometry.setIndex(new BufferAttribute(this.skin.indices, 1));
  }

  update(): void {
    this.skin.update();
    this.geometry.getAttribute('position').needsUpdate = true;
    this.geometry.getAttribute('normal').needsUpdate = true;
  }
}
