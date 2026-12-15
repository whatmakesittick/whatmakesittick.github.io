import { Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { partWeights, partsOf } from '@core/figure/body/figureBody';
import type { PartRule } from '@core/figure/body/figureBody';
import { along, axisBetween } from '@core/figure/body/hems';
import type { RestFrame } from '@core/figure/body/restFrame';
import type { Side } from '@core/figure/retarget';
import { smoothstep } from '@core/math';
import { AXES, PREFIX } from '../stance/measure';
import { FOLDS, GLOVES, JACKET, TROUSERS } from './cut';

export const CHANNELS = 4;
export const OUTSIDE = -1;
const CROTCH_BAND_M = 0.012;
const CROTCH_FLOOR_Y = 0.5;
const HALF = 0.5;
const ZIP_FRONT_M = 0.03;
const HEAD_RAMP_M = 0.1;
const FULL_TURN = Math.PI * 2;

const REGION_RULES: readonly PartRule[] = [
  [/_(foot|talocrural|subtalar|transversetarsal|ball)$/, 'leg'],
  [/_(upleg|lowleg)/, 'leg'],
  [/_(uparm|lowarm|wrist|pinky|ring|middle|index|thumb)/, 'arm'],
  [/^c_(head|jaw|teeth|tongue)|_eye/, 'head'],
  [/^c_neck/, 'neck'],
];

export interface Limb {
  readonly origin: Vector3;
  readonly axis: Vector3;
}

export interface Landmarks {
  readonly knee: Readonly<Record<Side, Limb>>;
  readonly ankle: Readonly<Record<Side, Limb>>;
  readonly elbow: Readonly<Record<Side, Limb>>;
  readonly wrist: Readonly<Record<Side, Limb>>;
  readonly crotch: Vector3;
}

export interface RiderFields {
  readonly garments: Float32Array;
  readonly extents: Float32Array;
  readonly shares: Float32Array;
  readonly regions: readonly string[];
  readonly marks: Landmarks;
}

function limb(frame: RestFrame, side: Side, at: string, from: string, to: string): Limb {
  const p = PREFIX[side];
  return {
    origin: frame.joint(`${p}_${at}`),
    axis: axisBetween(frame, `${p}_${from}`, `${p}_${to}`),
  };
}

function bySide(make: (side: Side) => Limb): Record<Side, Limb> {
  return { right: make('right'), left: make('left') };
}

function crotchOf(figure: Figure): Vector3 {
  const p = figure.positions;
  const crotch = new Vector3(0, Infinity, 0);
  for (let v = 0; v < figure.vertexCount; v++) {
    const y = p[v * AXES + 1];
    if (Math.abs(p[v * AXES]) < CROTCH_BAND_M && y > CROTCH_FLOOR_Y && y < crotch.y) {
      crotch.set(0, y, p[v * AXES + 2]);
    }
  }
  return crotch;
}

export function landmarks(figure: Figure, frame: RestFrame): Landmarks {
  return {
    knee: bySide((side) => limb(frame, side, 'lowleg', 'foot', 'lowleg')),
    ankle: bySide((side) => limb(frame, side, 'foot', 'foot', 'lowleg')),
    elbow: bySide((side) => limb(frame, side, 'lowarm', 'lowarm', 'wrist')),
    wrist: bySide((side) => limb(frame, side, 'wrist', 'lowarm', 'wrist')),
    crotch: crotchOf(figure),
  };
}

export function sideOf(point: Vector3): Side {
  return point.x < 0 ? 'right' : 'left';
}

export function limbAzimuth(point: Vector3, limb: Limb, scratch: Vector3): number {
  const reach = along(point, limb.origin, limb.axis, scratch);
  scratch.copy(point).sub(limb.origin).addScaledVector(limb.axis, -reach);
  const sideways = scratch.x * limb.axis.y - scratch.y * limb.axis.x;
  return Math.abs(Math.atan2(Math.abs(sideways), scratch.z));
}

export interface VertexShares {
  readonly leg: number;
  readonly arm: number;
  readonly head: number;
  readonly neck: number;
}

export function sharesAt(fields: RiderFields, v: number): VertexShares {
  const { shares, regions } = fields;
  const at = v * regions.length;
  const of = (name: string): number => shares[at + regions.indexOf(name)];
  return { leg: of('leg'), arm: of('arm'), head: of('head'), neck: of('neck') };
}

function collarTop(point: Vector3): number {
  const front = smoothstep(point.z, -ZIP_FRONT_M, ZIP_FRONT_M);
  return JACKET.collarBackY + (JACKET.collarFrontY - JACKET.collarBackY) * front;
}

export function jacketHemY(point: Vector3, crotch: Vector3): number {
  const front = smoothstep(point.z, crotch.z - ZIP_FRONT_M, crotch.z + 2 * ZIP_FRONT_M);
  const { hemBackAboveCrotchM: back, hemFrontAboveCrotchM: ahead } = JACKET;
  return crotch.y + back + (ahead - back) * front;
}

function jacketGap(
  point: Vector3,
  share: VertexShares,
  marks: Landmarks,
  scratch: Vector3,
): number {
  const hem = point.y - jacketHemY(point, marks.crotch);
  if (share.arm > HALF) {
    const wrist = marks.wrist[sideOf(point)];
    return JACKET.sleeveBeyondWristM - along(point, wrist.origin, wrist.axis, scratch);
  }
  if (share.leg > HALF) return hem;
  const collar = Math.min(collarTop(point) - point.y, (HALF - share.head) * HEAD_RAMP_M);
  return Math.min(hem, collar);
}

function shinReach(point: Vector3, marks: Landmarks, scratch: Vector3): number {
  const ankle = marks.ankle[sideOf(point)];
  return along(point, ankle.origin, ankle.axis, scratch) - TROUSERS.hemAboveAnkleM;
}

function fold(reach: number, wave: number, azimuth: number, amount: number): [number, number] {
  const base = (reach / wave) * FULL_TURN;
  const phase =
    base +
    FOLDS.twist * azimuth +
    FOLDS.wobble * Math.sin(base * FOLDS.wobbleRate + FOLDS.wobbleTurn * azimuth);
  const patch = 0.5 + 0.5 * Math.sin(azimuth * FOLDS.patchTurn + base * FOLDS.patchRate);
  return [phase, amount * (FOLDS.patchy + (1 - FOLDS.patchy) * patch)];
}

function foldAt(
  point: Vector3,
  share: VertexShares,
  marks: Landmarks,
  scratch: Vector3,
): [number, number] {
  const side = sideOf(point);
  if (share.leg > HALF) {
    const knee = marks.knee[side];
    const fromKnee = along(point, knee.origin, knee.axis, scratch);
    const azimuth = limbAzimuth(point, knee, scratch);
    const back = 1 + (FOLDS.kneeBack - 1) * smoothstep(azimuth, Math.PI / 2, Math.PI);
    const kneeFold = (1 - smoothstep(Math.abs(fromKnee), 0, FOLDS.kneeReachM)) * back;
    const hem = Math.max(shinReach(point, marks, scratch), 0);
    const hemFold = 1 - smoothstep(hem, 0, FOLDS.hemReachM);
    if (kneeFold > hemFold) return fold(fromKnee, FOLDS.kneeWaveM, azimuth, kneeFold);
    return fold(hem, FOLDS.hemWaveM, azimuth, hemFold);
  }
  if (share.arm > HALF) {
    const elbow = marks.elbow[side];
    const wrist = marks.wrist[side];
    const fromElbow = along(point, elbow.origin, elbow.axis, scratch);
    const azimuth = limbAzimuth(point, elbow, scratch);
    const elbowFold = 1 - smoothstep(Math.abs(fromElbow), 0, FOLDS.elbowReachM);
    const aboveCuff = -along(point, wrist.origin, wrist.axis, scratch) - GLOVES.cuffM;
    const cuffFold = aboveCuff < 0 ? 0 : 1 - smoothstep(aboveCuff, 0, FOLDS.cuffReachM);
    if (elbowFold > cuffFold) return fold(fromElbow, FOLDS.elbowWaveM, azimuth, elbowFold);
    return fold(aboveCuff, FOLDS.cuffWaveM, azimuth, cuffFold);
  }
  return [0, 0];
}

export function riderFields(figure: Figure, frame: RestFrame): RiderFields {
  const regions = partsOf(REGION_RULES);
  const shares = partWeights(figure, REGION_RULES);
  const marks = landmarks(figure, frame);
  const garments = new Float32Array(figure.vertexCount * CHANNELS);
  const extents = new Float32Array(figure.vertexCount * CHANNELS);
  const fields: RiderFields = { garments, extents, shares, regions, marks };
  const point = new Vector3();
  const scratch = new Vector3();
  for (let v = 0; v < figure.vertexCount; v++) {
    point.fromArray(figure.positions, v * AXES);
    const share = sharesAt(fields, v);
    const at = v * CHANNELS;
    const limbless = share.arm <= HALF && share.head <= HALF;
    const shin = shinReach(point, marks, scratch);
    const wrist = marks.wrist[sideOf(point)];
    garments[at] = share.head > HALF ? OUTSIDE : jacketGap(point, share, marks, scratch);
    garments[at + 1] = limbless ? Math.min(TROUSERS.waistY - point.y, shin) : OUTSIDE;
    garments[at + 2] =
      share.arm > HALF ? along(point, wrist.origin, wrist.axis, scratch) + GLOVES.cuffM : OUTSIDE;
    garments[at + 3] = share.leg > HALF ? -shin : OUTSIDE;
    const [phase, amplitude] = foldAt(point, share, marks, scratch);
    extents[at] = Math.min(
      JACKET.zipHalfM - Math.abs(point.x),
      point.z - ZIP_FRONT_M,
      point.y - JACKET.zipFromY,
    );
    extents[at + 2] = phase;
    extents[at + 3] = amplitude;
  }
  return fields;
}
