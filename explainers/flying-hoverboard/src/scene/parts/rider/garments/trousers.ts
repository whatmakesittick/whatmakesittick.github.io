import { BufferAttribute, Color, Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { along } from '@core/figure/body/hems';
import type { Side } from '@core/figure/retarget';
import { smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { KIT } from '../finishes';
import { AXES, PREFIX, SIDES } from '../stance/measure';
import { ANKLE_FOLLOW, TROUSERS } from './cut';
import { CHANNELS, jacketHemY, shinReach, sideOf } from './fields';
import type { RiderFields } from './fields';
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
import type { Patch, ShellAxis, ShellInfluence } from './shell';

const R = { ...BODY, field: 9, weights: 10 } as const;
const TROUSER_CHANNEL = 1;
const FULL_TURN = Math.PI * 2;
const FOOT_PARTS = /^([lr])_(foot|talocrural|subtalar|transversetarsal|ball)$/;
const FOOT = 'transversetarsal';
const KEPT = /^(root|c_spine\d|[lr]_(upleg|lowleg))/;
const TRUNK = 'c_spine3';
const FRONT = new Vector3(0, 0, 1);

function remap(name: string): string {
  const foot = FOOT_PARTS.exec(name);
  if (foot) return `${foot[1]}_${FOOT}`;
  return KEPT.test(name) ? name : TRUNK;
}

export function ankleFollow(rise: number): number {
  return smoothstep(rise, ANKLE_FOLLOW.fromM, ANKLE_FOLLOW.toM);
}

function legAxis(fields: RiderFields, side: Side): ShellAxis {
  const { origin, axis } = fields.marks.knee[side];
  const front = FRONT.clone().addScaledVector(axis, -axis.z).normalize();
  return { origin, up: axis, front, side: axis.clone().cross(front) };
}

function turnAround(point: Vector3, axis: ShellAxis, scratch: Vector3): number {
  scratch.copy(point).sub(axis.origin);
  return Math.atan2(scratch.dot(axis.side), scratch.dot(axis.front));
}

function ease(anchor: Vector3, fields: RiderFields): number {
  const hemY = jacketHemY(fields.marks.crotch);
  const under = smoothstep(anchor.y, hemY - TROUSERS.underBlendM, hemY);
  const crotch = smoothstep(anchor.distanceTo(fields.marks.crotch), 0, TROUSERS.crotchReachM);
  const thigh = TROUSERS.thighM * (TROUSERS.crotchFloor + (1 - TROUSERS.crotchFloor) * crotch);
  return thigh + (TROUSERS.waistM - thigh) * under;
}

function inflate(patch: Patch, fields: RiderFields): void {
  const anchor = new Vector3();
  const normal = new Vector3();
  for (let v = 0; v < recordCount(patch); v++) {
    vec(patch, v, R.anchor, anchor);
    const lift = ease(anchor, fields);
    anchor.addScaledVector(vec(patch, v, R.normal, normal), lift);
    anchor.toArray(patch.records, v * patch.stride);
  }
}

function hang(patch: Patch, fields: RiderFields, side: Side): void {
  const axis = legAxis(fields, side);
  const floor = along(fields.marks.ankle[side].origin, axis.origin, axis.up, new Vector3());
  const least = (height: number): number =>
    TROUSERS.legM * smoothstep(height, -TROUSERS.legFromM, -TROUSERS.legFullM);
  const map = new RadiusMap(floor, TROUSERS.kneeAboveM, axis, least);
  const point = new Vector3();
  const scratch = new Vector3();
  const legs: number[] = [];
  for (let v = 0; v < recordCount(patch); v++) {
    if (sideOf(vec(patch, v, R.anchor, point)) !== side) continue;
    vec(patch, v, 0, point);
    if (along(point, axis.origin, axis.up, scratch) > TROUSERS.kneeAboveM) continue;
    legs.push(v);
    map.add(point);
  }
  map.hang();
  legs.forEach((v) => {
    vec(patch, v, 0, point);
    const reach = along(point, axis.origin, axis.up, scratch);
    map.pushOut(point, 1 - smoothstep(reach, -TROUSERS.hangBlendM, TROUSERS.kneeAboveM));
    point.toArray(patch.records, v * patch.stride);
  });
}

function isHem(patch: Patch, v: number, fields: RiderFields): boolean {
  return vec(patch, v, R.anchor, new Vector3()).y < jacketHemY(fields.marks.crotch);
}

function settleEdge(patch: Patch, v: number, fields: RiderFields): void {
  const point = vec(patch, v, 0, new Vector3());
  if (isHem(patch, v, fields)) {
    const ankle = fields.marks.ankle[sideOf(point)];
    point.addScaledVector(ankle.axis, -shinReach(point, fields.marks, new Vector3()));
  } else {
    point.y = vec(patch, v, R.anchor, new Vector3()).y;
  }
  point.toArray(patch.records, v * patch.stride);
}

function relax(patch: Patch, links: readonly number[][], fields: RiderFields): void {
  relaxPatch(patch, links, [TROUSERS.relaxPasses, TROUSERS.relax], R.field, (v, edge) => {
    keepClear(patch, v, TROUSERS.minClearM);
    if (edge) settleEdge(patch, v, fields);
  });
}

function behind(turn: number): number {
  return (1 - Math.cos(turn)) / 2;
}

function drape(patch: Patch, fields: RiderFields): void {
  const point = new Vector3();
  const scratch = new Vector3();
  for (let v = 0; v < recordCount(patch); v++) {
    vec(patch, v, 0, point);
    const side = sideOf(point);
    const share = 1 - smoothstep(shinReach(point, fields.marks, scratch), 0, TROUSERS.dropReachM);
    if (share === 0) continue;
    const ankle = fields.marks.ankle[side];
    const drop = TROUSERS.dropM * behind(turnAround(point, legAxis(fields, side), scratch));
    const out = towardAxis(point, ankle.origin, ankle.axis).negate();
    point.addScaledVector(ankle.axis, -drop * share).addScaledVector(out, TROUSERS.flareM * share);
    point.toArray(patch.records, v * patch.stride);
  }
}

function wave(reach: number, length: number, turn: number): number {
  return Math.sin((reach / length) * FULL_TURN + TROUSERS.twist * turn);
}

function hemLift(point: Vector3, fields: RiderFields, scratch: Vector3): number {
  const turn = turnAround(point, legAxis(fields, sideOf(point)), scratch);
  return shinReach(point, fields.marks, scratch) + TROUSERS.dropM * behind(turn);
}

function folds(patch: Patch, fields: RiderFields): void {
  const normals = patchNormals(patch);
  const point = new Vector3();
  const scratch = new Vector3();
  for (let v = 0; v < recordCount(patch); v++) {
    vec(patch, v, 0, point);
    const axis = legAxis(fields, sideOf(point));
    const turn = turnAround(point, axis, scratch);
    const lift = hemLift(point, fields, scratch);
    const breakFold =
      smoothstep(lift, 0, TROUSERS.breakOnsetM) *
      (1 - smoothstep(lift, TROUSERS.breakM - TROUSERS.breakWaveM, TROUSERS.breakM)) *
      (TROUSERS.breakBack + (1 - TROUSERS.breakBack) * (1 - behind(turn))) *
      (1 - TROUSERS.breakPatch * behind(turn * TROUSERS.breakPatchTurns)) *
      wave(lift, TROUSERS.breakWaveM, turn);
    const fromKnee = along(point, axis.origin, axis.up, scratch);
    const kneeFold =
      (1 - smoothstep(Math.abs(fromKnee), 0, TROUSERS.kneeReachM)) *
      (TROUSERS.kneeFront + (1 - TROUSERS.kneeFront) * behind(turn)) *
      wave(fromKnee, TROUSERS.kneeWaveM, turn);
    const depth = TROUSERS.foldM * breakFold + TROUSERS.kneeFoldM * kneeFold;
    for (let a = 0; a < AXES; a++) {
      patch.records[v * patch.stride + a] += normals[v * AXES + a] * depth;
    }
  }
}

function restOnFeet(patch: Patch, figure: Figure, influence: ShellInfluence, fields: RiderFields) {
  const { records, stride } = patch;
  const point = new Vector3();
  const scratch = new Vector3();
  const width = influence.joints.length;
  for (let v = 0; v < recordCount(patch); v++) {
    vec(patch, v, 0, point);
    const side = sideOf(point);
    const ankle = fields.marks.ankle[side];
    const follow = ankleFollow(along(point, ankle.origin, ankle.axis, scratch));
    const at = v * stride + R.weights;
    for (let k = 0; k < width; k++) records[at + k] *= follow;
    records[at + influence.slot[figure.jointIndex(`${PREFIX[side]}_${FOOT}`)]] += 1 - follow;
  }
}

function rimOf(patch: Patch, v: number, fields: RiderFields): [Vector3, Vector3] | null {
  if (!isCut(patch, v, R.field) || !isHem(patch, v, fields)) return null;
  const point = vec(patch, v, 0, new Vector3());
  const ankle = fields.marks.ankle[sideOf(point)];
  return [towardAxis(point, ankle.origin, ankle.axis), ankle.axis];
}

export interface TrouserShape {
  readonly patch: Patch;
  readonly joints: readonly number[];
}

export function* trouserSteps(figure: Figure, fields: RiderFields): Steps<TrouserShape> {
  const influence = shellInfluence(figure, remap);
  const extras = (v: number): number[] => [fields.garments[v * CHANNELS + TROUSER_CHANNEL]];
  const coarse = clipPatch(bodyPatch(figure, influence, extras), R.field);
  yield;
  smoothChannel(
    coarse,
    neighbours(recordCount(coarse), coarse.indices),
    R.weights,
    influence.joints.length,
    TROUSERS.weightPasses,
    () => 1,
  );
  yield;
  const patch = subdivide(coarse);
  const links = neighbours(recordCount(patch), patch.indices);
  yield;
  inflate(patch, fields);
  yield;
  relax(patch, links, fields);
  yield;
  SIDES.forEach((side) => hang(patch, fields, side));
  drape(patch, fields);
  folds(patch, fields);
  restOnFeet(patch, figure, influence, fields);
  const rims = addRims(patch, TROUSERS.rimM, TROUSERS.facingM, (v) => rimOf(patch, v, fields));
  return { patch: rims, joints: influence.joints };
}

function shades(patch: Patch, fields: RiderFields): Float32Array {
  const hemY = jacketHemY(fields.marks.crotch);
  const base = new Color(KIT.trousers);
  const color = new Color();
  const point = new Vector3();
  const scratch = new Vector3();
  const colors = new Float32Array(recordCount(patch) * AXES);
  for (let v = 0; v < recordCount(patch); v++) {
    const tuck = smoothstep(
      vec(patch, v, R.anchor, point).y,
      hemY - TROUSERS.tuckBelowM,
      hemY + TROUSERS.tuckAboveM,
    );
    const lift = hemLift(vec(patch, v, 0, point), fields, scratch);
    const band = 1 - smoothstep(lift, TROUSERS.bandM - TROUSERS.bandEdgeM, TROUSERS.bandM);
    const shade = (1 - TROUSERS.tuckShade * tuck) * (1 - TROUSERS.bandShade * band);
    color
      .copy(base)
      .multiplyScalar(shade)
      .toArray(colors, v * AXES);
  }
  return colors;
}

export function trouserMesh(figure: Figure, shape: TrouserShape, fields: RiderFields): ShellMesh {
  const mesh = new ShellMesh(figure, shape.patch, shape.joints, R.weights);
  mesh.geometry.setAttribute('color', new BufferAttribute(shades(shape.patch, fields), AXES));
  return mesh;
}
