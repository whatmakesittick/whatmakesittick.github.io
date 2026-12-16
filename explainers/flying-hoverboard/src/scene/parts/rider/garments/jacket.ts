import { BufferAttribute, Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { along } from '@core/figure/body/hems';
import type { RestFrame } from '@core/figure/body/restFrame';
import { smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { AXES } from '../stance/measure';
import { JACKET } from './cut';
import { CHANNELS, HALF, jacketHemY, limbAzimuth, sharesAt, sideOf } from './fields';
import type { Limb, RiderFields } from './fields';
import {
  BODY,
  RadiusMap,
  ShellMesh,
  addRims,
  bodyPatch,
  clipPatch,
  isCut,
  keepClear,
  neighbours,
  patchNormals,
  recordCount,
  relaxPatch,
  shellInfluence,
  smoothChannel,
  subdivide,
  towardAxis,
  vec,
} from './shell';
import type { Patch } from './shell';
import { JACKET_PAINT } from './jacketShader';

const R = { ...BODY, field: 9, arm: 10, neck: 11, weights: 12 } as const;
const PAINT_CHANNELS = 4;
const FULL_TURN = Math.PI * 2;
const NECK_JOINTS = /^c_(head|jaw|teeth|tongue)|_eye/;
const LEG_JOINTS = /_(upleg|lowleg|foot|talocrural|subtalar|transversetarsal|ball)/;
const HAND_JOINTS = /^([lr])_(pinky|ring|middle|index|thumb)/;
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const FRONT = new Vector3(0, 0, 1);
const SIDE = new Vector3(1, 0, 0);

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

function inflate(patch: Patch, fields: RiderFields, jacket: JacketFrame): void {
  const { records, stride } = patch;
  const count = recordCount(patch);
  const point = new Vector3();
  const normal = new Vector3();
  const map = new RadiusMap(jacket.hemY, jacket.armpitY, {
    origin: jacket.centre,
    up: UP,
    front: FRONT,
    side: SIDE,
  });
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
  if (edge === 'collar') point.y = anchor.y + JACKET.collarRiseM;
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
  relaxPatch(patch, links, [JACKET.relaxPasses, JACKET.relax], R.field, (v, edge) => {
    keepClear(patch, v, Math.min(JACKET.minClearM, clearance(patch, v, fields, jacket)));
    if (edge) settleEdge(patch, v, jacket, fields);
  });
}

function rimOf(
  patch: Patch,
  v: number,
  jacket: JacketFrame,
  fields: RiderFields,
): [Vector3, Vector3] | null {
  if (!isCut(patch, v, R.field)) return null;
  const point = vec(patch, v, 0, new Vector3());
  const edge = edgeOf(patch, v, jacket);
  if (edge === 'hem') return [towardAxis(point, jacket.centre, UP), UP];
  if (edge === 'collar') {
    const neck = jacket.neckTop.clone().sub(jacket.neckBase).normalize();
    return [towardAxis(point, jacket.neckBase, neck), DOWN];
  }
  const wrist = wristOf(patch, v, fields);
  const sink = towardAxis(point, wrist.origin, wrist.axis);
  return [sink, wrist.axis.clone().negate().addScaledVector(sink, JACKET.cuffFacingLean)];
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
  const extras = (v: number): number[] => {
    const share = sharesAt(fields, v);
    return [fields.garments[v * CHANNELS], share.arm, share.neck];
  };
  const coarse = clipPatch(bodyPatch(figure, influence, extras), R.field);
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

function jacketPaint(patch: Patch, fields: RiderFields, jacket: JacketFrame): Float32Array {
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

export function jacketMesh(figure: Figure, shape: JacketShape, fields: RiderFields): ShellMesh {
  const mesh = new ShellMesh(figure, shape.patch, shape.joints, R.weights);
  const paint = jacketPaint(shape.patch, fields, shape.jacket);
  mesh.geometry.setAttribute(JACKET_PAINT, new BufferAttribute(paint, PAINT_CHANNELS));
  return mesh;
}
