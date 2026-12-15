import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { computeNormals } from '@core/figure/normals';
import { along } from '@core/figure/body/hems';
import type { RestFrame } from '@core/figure/body/restFrame';
import { smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { AXES } from '../stance/measure';
import { JACKET } from './cut';
import { CHANNELS, HALF, jacketHemY, limbAzimuth, sharesAt, sideOf } from './fields';
import type { Limb, RiderFields } from './fields';
import {
  ShellSkin,
  addRims,
  bodyWeights,
  boundaryEdges,
  clipPatch,
  neighbours,
  patchNormals,
  recordCount,
  shellInfluence,
  smoothChannel,
  subdivide,
} from './shell';
import type { Patch, ShellInfluence } from './shell';
import { JACKET_PAINT } from './jacketShader';

const R = { normal: 3, anchor: 6, field: 9, arm: 10, neck: 11, weights: 12 } as const;
const PAINT_CHANNELS = 4;
const BINS = { rowM: 0.015, columns: 40 } as const;
const FULL_TURN = Math.PI * 2;
const SPREAD_PASSES = 2;
const WELD_DIGITS = 5;
const NECK_JOINTS = /^c_(head|jaw|teeth|tongue)|_eye/;
const LEG_JOINTS = /_(upleg|lowleg|foot|talocrural|subtalar|transversetarsal|ball)/;
const HAND_JOINTS = /^([lr])_(pinky|ring|middle|index|thumb)/;

function remap(name: string): string {
  if (LEG_JOINTS.test(name)) return 'root';
  if (NECK_JOINTS.test(name)) return 'c_neck';
  const hand = HAND_JOINTS.exec(name);
  return hand ? `${hand[1]}_wrist` : name;
}

export interface JacketFrame {
  readonly hemY: number;
  readonly armpitY: number;
  readonly centre: Vector3;
  readonly neckBase: Vector3;
  readonly neckTop: Vector3;
}

function jacketFrame(frame: RestFrame, fields: RiderFields): JacketFrame {
  const shoulder = frame.joint('l_uparm');
  return {
    hemY: jacketHemY(fields.marks.crotch),
    armpitY: shoulder.y - JACKET.armpitBelowShoulderM,
    centre: new Vector3(0, 0, fields.marks.crotch.z),
    neckBase: frame.joint('c_neck'),
    neckTop: frame.joint('c_head'),
  };
}

function sourcePatch(figure: Figure, fields: RiderFields, influence: ShellInfluence): Patch {
  const records: number[] = [];
  const point = new Vector3();
  for (let v = 0; v < figure.vertexCount; v++) {
    point.fromArray(figure.positions, v * AXES);
    const share = sharesAt(fields, v);
    records.push(...point.toArray(), ...figure.normals.subarray(v * AXES, v * AXES + AXES));
    records.push(...point.toArray(), fields.garments[v * CHANNELS], share.arm, share.neck);
    bodyWeights(figure, influence, v, records);
  }
  return {
    stride: R.weights + influence.joints.length,
    records,
    indices: welded(figure.positions, figure.indices),
  };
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

function vec(patch: Patch, v: number, at: number, out: Vector3): Vector3 {
  return out.fromArray(patch.records, v * patch.stride + at);
}

function clearance(patch: Patch, v: number, fields: RiderFields, jacket: JacketFrame): number {
  const { records, stride } = patch;
  const arm = records[v * stride + R.arm];
  const point = vec(patch, v, R.anchor, new Vector3());
  const wrist = fields.marks.wrist[sideOf(point)];
  const fromWrist = -along(point, wrist.origin, wrist.axis, new Vector3());
  const cuff = 1 - smoothstep(fromWrist, 0, JACKET.cuffFlareM);
  const sleeve = JACKET.sleeveM + (JACKET.cuffM - JACKET.sleeveM) * cuff;
  const hem = 1 - smoothstep(point.y - jacket.hemY, 0, JACKET.hemFlareReachM);
  const body = JACKET.bodyM + JACKET.hemFlareM * hem;
  return body + (sleeve - body) * smoothstep(arm, 0.3, 0.7);
}

class RadiusMap {
  private readonly rows: number;
  private readonly radii: Float32Array;
  private readonly floor: number;
  private readonly centre: Vector3;

  constructor(floor: number, ceiling: number, centre: Vector3) {
    this.floor = floor;
    this.centre = centre;
    this.rows = Math.ceil((ceiling - floor) / BINS.rowM) + 1;
    this.radii = new Float32Array(this.rows * BINS.columns);
  }

  private cell(point: Vector3): [number, number, number] {
    const dx = point.x - this.centre.x;
    const dz = point.z - this.centre.z;
    const row = Math.min(Math.max((point.y - this.floor) / BINS.rowM, 0), this.rows - 1);
    const column = ((Math.atan2(dx, dz) + Math.PI) / FULL_TURN) * BINS.columns;
    return [row, column, Math.hypot(dx, dz)];
  }

  add(point: Vector3): void {
    const [row, column, radius] = this.cell(point);
    const at = Math.round(row) * BINS.columns + (Math.floor(column) % BINS.columns);
    this.radii[at] = Math.max(this.radii[at], radius);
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

  radius(point: Vector3): number {
    const [row, column] = this.cell(point);
    const c0 = Math.floor(column - 0.5);
    const t = column - 0.5 - c0;
    const at = (c: number): number =>
      this.radii[Math.round(row) * BINS.columns + ((c + BINS.columns) % BINS.columns)];
    return at(c0) * (1 - t) + at(c0 + 1) * t;
  }

  pushOut(point: Vector3, amount: number): void {
    const dx = point.x - this.centre.x;
    const dz = point.z - this.centre.z;
    const radius = Math.hypot(dx, dz);
    const goal = this.radius(point);
    if (radius >= goal || radius === 0) return;
    const scale = 1 + ((goal - radius) / radius) * amount;
    point.x = this.centre.x + dx * scale;
    point.z = this.centre.z + dz * scale;
  }
}

function inflate(patch: Patch, fields: RiderFields, jacket: JacketFrame): void {
  const { records, stride } = patch;
  const count = recordCount(patch);
  const point = new Vector3();
  const normal = new Vector3();
  const map = new RadiusMap(jacket.hemY, jacket.armpitY, jacket.centre);
  for (let v = 0; v < count; v++) {
    vec(patch, v, R.anchor, point).addScaledVector(
      vec(patch, v, R.normal, normal),
      clearance(patch, v, fields, jacket),
    );
    point.toArray(records, v * stride);
    if (records[v * stride + R.arm] < HALF && point.y <= jacket.armpitY) map.add(point);
  }
  map.hang();
  for (let v = 0; v < count; v++) {
    vec(patch, v, 0, point);
    const trunk = 1 - smoothstep(records[v * stride + R.arm], 0.2, HALF);
    const hang = 1 - smoothstep(point.y, jacket.armpitY - JACKET.hangBlendM, jacket.armpitY);
    map.pushOut(point, trunk * hang);
    collar(point, records[v * stride + R.arm], jacket);
    point.toArray(records, v * stride);
  }
}

function collar(point: Vector3, arm: number, jacket: JacketFrame): void {
  const { neckBase, neckTop } = jacket;
  const axis = neckTop.clone().sub(neckBase).normalize();
  const reach = point.clone().sub(neckBase).dot(axis);
  const core = neckBase.clone().addScaledVector(axis, reach);
  const out = point.clone().sub(core);
  const radius = out.length();
  const weight =
    smoothstep(point.y, JACKET.collarBaseY, JACKET.collarBaseY + JACKET.collarBlendM) * (1 - arm);
  if (radius >= JACKET.collarRadiusM || radius === 0) return;
  point.addScaledVector(out, ((JACKET.collarRadiusM - radius) / radius) * weight);
}

type Edge = 'hem' | 'cuff' | 'collar';

function edgeOf(patch: Patch, v: number, jacket: JacketFrame): Edge {
  const { records, stride } = patch;
  if (records[v * stride + R.arm] > HALF) return 'cuff';
  return records[v * stride + R.anchor + 1] > jacket.armpitY ? 'collar' : 'hem';
}

function wristOf(patch: Patch, v: number, fields: RiderFields): Limb {
  return fields.marks.wrist[sideOf(vec(patch, v, R.anchor, new Vector3()))];
}

function settleEdge(patch: Patch, v: number, jacket: JacketFrame, fields: RiderFields): void {
  const { records, stride } = patch;
  const point = vec(patch, v, 0, new Vector3());
  const anchor = vec(patch, v, R.anchor, new Vector3());
  const edge = edgeOf(patch, v, jacket);
  if (edge === 'hem') point.y = jacket.hemY;
  if (edge === 'collar') point.y = anchor.y;
  if (edge === 'cuff') {
    const wrist = wristOf(patch, v, fields);
    const scratch = new Vector3();
    const off =
      along(point, wrist.origin, wrist.axis, scratch) -
      along(anchor, wrist.origin, wrist.axis, scratch);
    point.addScaledVector(wrist.axis, -off);
  }
  point.toArray(records, v * stride);
}

function relax(
  patch: Patch,
  links: readonly number[][],
  jacket: JacketFrame,
  fields: RiderFields,
): void {
  const edges = new Set(
    boundaryEdges(patch.indices)
      .flat()
      .filter((v) => isCut(patch, v)),
  );
  for (let pass = 0; pass < JACKET.relaxPasses; pass++) {
    smoothChannel(patch, links, 0, AXES, 1, () => JACKET.relax);
    for (let v = 0; v < recordCount(patch); v++) {
      keepClear(patch, v, JACKET.minClearM, fields, jacket);
      if (edges.has(v)) settleEdge(patch, v, jacket, fields);
    }
  }
}

function isCut(patch: Patch, v: number): boolean {
  return patch.records[v * patch.stride + R.field] === 0;
}

function towardAxis(point: Vector3, origin: Vector3, axis: Vector3): Vector3 {
  const offset = point.clone().sub(origin);
  return offset.addScaledVector(axis, -offset.dot(axis)).normalize().negate();
}

const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);

function rimOf(
  patch: Patch,
  v: number,
  jacket: JacketFrame,
  fields: RiderFields,
): [Vector3, Vector3] | null {
  if (!isCut(patch, v)) return null;
  const point = vec(patch, v, 0, new Vector3());
  const edge = edgeOf(patch, v, jacket);
  if (edge === 'hem') return [towardAxis(point, jacket.centre, UP), UP];
  if (edge === 'collar') {
    const neck = jacket.neckTop.clone().sub(jacket.neckBase).normalize();
    return [towardAxis(point, jacket.neckBase, neck), DOWN];
  }
  const wrist = wristOf(patch, v, fields);
  return [towardAxis(point, wrist.origin, wrist.axis), wrist.axis.clone().negate()];
}

function keepClear(
  patch: Patch,
  v: number,
  least: number,
  fields: RiderFields,
  jacket: JacketFrame,
): void {
  const point = vec(patch, v, 0, new Vector3());
  const anchor = vec(patch, v, R.anchor, new Vector3());
  const normal = vec(patch, v, R.normal, new Vector3());
  const lift = point.clone().sub(anchor).dot(normal);
  const goal = Math.min(least, clearance(patch, v, fields, jacket));
  if (lift >= goal) return;
  point.addScaledVector(normal, goal - lift).toArray(patch.records, v * patch.stride);
}

function folds(patch: Patch, fields: RiderFields, jacket: JacketFrame): void {
  const { records, stride } = patch;
  const count = recordCount(patch);
  const normals = patchNormals(patch);
  const point = new Vector3();
  const scratch = new Vector3();
  for (let v = 0; v < count; v++) {
    vec(patch, v, R.anchor, point);
    const arm = records[v * stride + R.arm];
    const elbow = fields.marks.elbow[sideOf(point)];
    const fromElbow = along(point, elbow.origin, elbow.axis, scratch);
    const inner = 1 - smoothstep(limbAzimuth(point, elbow, scratch), 0, Math.PI * 0.7);
    const elbowFold =
      smoothstep(arm, 0.3, 0.7) *
      (1 - smoothstep(Math.abs(fromElbow), 0, JACKET.elbowReachM)) *
      (0.35 + 0.65 * inner) *
      Math.sin((fromElbow / JACKET.elbowWaveM) * FULL_TURN);
    const above = point.y - jacket.hemY;
    const turn = Math.atan2(point.x, point.z - jacket.centre.z);
    const waist =
      (1 - smoothstep(arm, 0.2, HALF)) *
      (JACKET.waistBack + (1 - JACKET.waistBack) * smoothstep(Math.cos(turn), -0.3, 0.7)) *
      smoothstep(above, JACKET.waistFromM, JACKET.waistFromM + JACKET.waistWaveM) *
      (1 - smoothstep(above, JACKET.waistToM - JACKET.waistWaveM, JACKET.waistToM)) *
      Math.sin(
        ((above + JACKET.waistTilt * Math.sin(turn * JACKET.waistTurns)) / JACKET.waistWaveM) *
          FULL_TURN,
      );
    const depth = JACKET.foldM * (elbowFold + waist);
    for (let a = 0; a < AXES; a++) records[v * stride + a] += normals[v * AXES + a] * depth;
  }
}

export interface JacketShape {
  readonly patch: Patch;
  readonly joints: readonly number[];
  readonly jacket: JacketFrame;
}

export function* jacketSteps(
  figure: Figure,
  frame: RestFrame,
  fields: RiderFields,
): Steps<JacketShape> {
  const jacket = jacketFrame(frame, fields);
  const influence = shellInfluence(figure, remap);
  const coarse = clipPatch(sourcePatch(figure, fields, influence), R.field);
  yield;
  const coarseLinks = neighbours(recordCount(coarse), coarse.indices);
  smoothChannel(
    coarse,
    coarseLinks,
    R.weights,
    influence.joints.length,
    JACKET.weightPasses,
    () => 1,
  );
  yield;
  const patch = subdivide(coarse);
  const links = neighbours(recordCount(patch), patch.indices);
  yield;
  inflate(patch, fields, jacket);
  yield;
  relax(patch, links, jacket, fields);
  yield;
  folds(patch, fields, jacket);
  const rims = addRims(patch, JACKET.rimM, JACKET.facingM, (v) => rimOf(patch, v, jacket, fields));
  return { patch: rims, joints: influence.joints, jacket };
}

export function jacketPaint(patch: Patch, fields: RiderFields, jacket: JacketFrame): Float32Array {
  const { records, stride } = patch;
  const count = recordCount(patch);
  const paint = new Float32Array(count * PAINT_CHANNELS);
  const point = new Vector3();
  const scratch = new Vector3();
  for (let v = 0; v < count; v++) {
    vec(patch, v, R.anchor, point);
    const place = vec(patch, v, 0, new Vector3());
    const arm = records[v * stride + R.arm];
    const front = records[v * stride + R.normal + 2];
    const wrist = fields.marks.wrist[sideOf(point)];
    const fromEnd = JACKET.sleeveBeyondWristM - along(point, wrist.origin, wrist.axis, scratch);
    const trunk = arm < HALF;
    paint[v * PAINT_CHANNELS] = trunk ? Math.min(JACKET.zipHalfM - Math.abs(place.x), front) : -1;
    paint[v * PAINT_CHANNELS + 1] = trunk
      ? JACKET.bandM - (place.y - jacket.hemY)
      : JACKET.bandM - fromEnd;
    paint[v * PAINT_CHANNELS + 2] = JACKET.seamM - Math.abs(arm - HALF) * JACKET.seamShareM;
    paint[v * PAINT_CHANNELS + 3] = trunk
      ? JACKET.seamM -
        Math.abs(point.z - jacket.centre.z) -
        Math.max(JACKET.sideSeamFromX - Math.abs(point.x), 0)
      : -1;
  }
  return paint;
}

export class Jacket {
  readonly geometry = new BufferGeometry();
  private readonly skin: ShellSkin;

  constructor(figure: Figure, patch: Patch, joints: readonly number[], paint: Float32Array) {
    this.skin = new ShellSkin(figure, patch, joints, R.weights);
    this.geometry.setAttribute('position', new BufferAttribute(this.skin.positions, AXES));
    this.geometry.setAttribute('normal', new BufferAttribute(this.skin.normals, AXES));
    this.geometry.setAttribute(JACKET_PAINT, new BufferAttribute(paint, PAINT_CHANNELS));
    this.geometry.setIndex(new BufferAttribute(this.skin.indices, 1));
  }

  update(): void {
    this.skin.update();
    computeNormals(this.skin.positions, this.skin.indices, this.skin.normals);
    this.geometry.getAttribute('position').needsUpdate = true;
    this.geometry.getAttribute('normal').needsUpdate = true;
    this.geometry.computeBoundingSphere();
  }
}
