import { Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { partWeights, partsOf } from '@core/figure/body/figureBody';
import type { PartRule } from '@core/figure/body/figureBody';
import { along, axisBetween } from '@core/figure/body/hems';
import type { RestFrame } from '@core/figure/body/restFrame';
import type { Side } from '@core/figure/retarget';
import { smoothstep } from '@core/math';
import { AXES, PREFIX } from '../stance/measure';
import { GLOVES, JACKET, TROUSERS } from './cut';

export const CHANNELS = 4;
export const OUTSIDE = -1;
const CROTCH_BAND_M = 0.012;
const CROTCH_FLOOR_Y = 0.5;
export const HALF = 0.5;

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
  const front = smoothstep(point.z, -JACKET.collarFrontM, JACKET.collarFrontM);
  return JACKET.collarBackY + (JACKET.collarFrontY - JACKET.collarBackY) * front;
}

export function jacketHemY(crotch: Vector3): number {
  return crotch.y + JACKET.hemAboveCrotchM;
}

function jacketGap(
  point: Vector3,
  share: VertexShares,
  marks: Landmarks,
  scratch: Vector3,
): number {
  const hem = point.y - jacketHemY(marks.crotch);
  if (share.arm > HALF) {
    const wrist = marks.wrist[sideOf(point)];
    return JACKET.sleeveBeyondWristM - along(point, wrist.origin, wrist.axis, scratch);
  }
  if (share.leg > HALF) return hem;
  const collar = Math.min(collarTop(point) - point.y, (HALF - share.head) * JACKET.headRampM);
  return Math.min(hem, collar);
}

export function shinReach(point: Vector3, marks: Landmarks, scratch: Vector3): number {
  const ankle = marks.ankle[sideOf(point)];
  return along(point, ankle.origin, ankle.axis, scratch) - TROUSERS.hemAboveAnkleM;
}

export function riderFields(figure: Figure, frame: RestFrame): RiderFields {
  const regions = partsOf(REGION_RULES);
  const shares = partWeights(figure, REGION_RULES);
  const marks = landmarks(figure, frame);
  const garments = new Float32Array(figure.vertexCount * CHANNELS);
  const fields: RiderFields = { garments, shares, regions, marks };
  const point = new Vector3();
  const scratch = new Vector3();
  for (let v = 0; v < figure.vertexCount; v++) {
    point.fromArray(figure.positions, v * AXES);
    const share = sharesAt(fields, v);
    const at = v * CHANNELS;
    const limbless = share.arm <= HALF && share.head <= HALF;
    const shin = shinReach(point, marks, scratch);
    const wrist = marks.wrist[sideOf(point)];
    const jacket = share.head > HALF ? OUTSIDE : jacketGap(point, share, marks, scratch);
    garments[at] = jacket;
    const waist = limbless ? TROUSERS.waistY - point.y : OUTSIDE;
    garments[at + 1] = limbless ? Math.min(waist, shin) : OUTSIDE;
    const glove =
      share.arm > HALF ? along(point, wrist.origin, wrist.axis, scratch) + GLOVES.cuffM : OUTSIDE;
    garments[at + 2] = glove;
    garments[at + 3] = Math.max(waist, jacket - JACKET.hideInsideM, glove - GLOVES.hideM);
  }
  return fields;
}
