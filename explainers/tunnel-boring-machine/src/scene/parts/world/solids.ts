import { Path, Shape } from 'three';
import type { CutId } from '../../../ids';
import { CUT_RADIUS_M } from '../../../model/constants';
import { CUT, SHAFT, WORLD_EXTENT } from '../../../model/layout';
import { Sheet, TOP, WATER } from './sheet';
import type { Point3 } from './sheet';

export const APRON = 3000;
export const HOLLOW_X = -3;
export const BORE = CUT_RADIUS_M;

const W = WORLD_EXTENT.width;
const DEEP = -WORLD_EXTENT.depth;
const BACK = -WORLD_EXTENT.behind;
const AHEAD = WORLD_EXTENT.ahead;
const LEDGE = CUT.floorY;
const FLOOR = CUT.faceFloorY;
const FZ = CUT.faceZ;
const XB = Math.sqrt(BORE * BORE - LEDGE * LEDGE);
const BAND = BORE + 1;
const LEDGE_ANGLE = Math.atan2(LEDGE, XB);
const TURN = 2 * Math.PI;
const ARC_STEPS = 48;
const STEPS = [
  [60, 1],
  [300, 3],
  [AHEAD, 8],
] as const;

const PX: Point3 = [1, 0, 0];
const NX: Point3 = [-1, 0, 0];
const PY: Point3 = [0, 1, 0];
const NY: Point3 = [0, -1, 0];
const PZ: Point3 = [0, 0, 1];
const NZ: Point3 = [0, 0, -1];

type Segment = (from: number, to: number, behind: boolean) => void;

export function samples(): number[] {
  const side: number[] = [];
  for (let z = 0; z < AHEAD; z += (STEPS.find(([limit]) => z < limit) ?? STEPS[2])[1]) side.push(z);
  side.push(AHEAD);
  const all = new Set([...side.map((z) => -z), ...side, FZ].map((z) => Math.fround(z)));
  return [...all].sort((a, b) => a - b);
}

function endOf(cut: CutId): number {
  return cut === 'face' ? FZ : AHEAD;
}

function eachSegment(zs: readonly number[], cut: CutId, segment: Segment): void {
  const end = Math.fround(endOf(cut));
  for (let i = 1; i < zs.length && zs[i] <= end; i += 1)
    segment(zs[i - 1], zs[i], (zs[i - 1] + zs[i]) / 2 < FZ);
}

function band(sheet: Sheet, normal: Point3, x: [number, number], y: [number, number], z: number) {
  sheet.quad(normal, [x[0], y[0], z], [x[1], y[0], z], [x[1], y[1], z], [x[0], y[1], z]);
}

function flat(sheet: Sheet, normal: Point3, x: [number, number], y: number, z: [number, number]) {
  sheet.quad(normal, [x[0], y, z[0]], [x[1], y, z[0]], [x[1], y, z[1]], [x[0], y, z[1]]);
}

function side(sheet: Sheet, normal: Point3, x: number, y: [number, number], z: [number, number]) {
  sheet.quad(normal, [x, y[0], z[0]], [x, y[0], z[1]], [x, y[1], z[1]], [x, y[1], z[0]]);
}

function lowerWall(bottom: number): Shape {
  const shape = new Shape().moveTo(-W, bottom).lineTo(W, bottom).lineTo(W, LEDGE).lineTo(XB, LEDGE);
  shape.absarc(0, 0, BORE, LEDGE_ANGLE, -0.75 * TURN, true);
  return shape.lineTo(0, BAND).lineTo(-W, BAND).lineTo(-W, bottom);
}

function holedWall(): Shape {
  const shape = new Shape().moveTo(-W, DEEP).lineTo(W, DEEP).lineTo(W, BAND).lineTo(-W, BAND);
  shape.holes.push(new Path().absarc(0, 0, BORE, 0, TURN, true));
  return shape;
}

function faceDisk(): Shape {
  const shape = new Shape().moveTo(0, LEDGE).lineTo(0, BORE);
  shape.absarc(0, 0, BORE, TURN / 4, LEDGE_ANGLE + TURN, false);
  return shape.lineTo(0, LEDGE);
}

function bore(sheet: Sheet, from: number, to: number): void {
  const at = (angle: number, z: number): Point3 => [
    BORE * Math.cos(angle),
    BORE * Math.sin(angle),
    z,
  ];
  for (let step = 0; step < ARC_STEPS; step += 1) {
    const a = from + ((to - from) * step) / ARC_STEPS;
    const b = from + ((to - from) * (step + 1)) / ARC_STEPS;
    const mid = (a + b) / 2;
    const inward: Point3 = [-Math.cos(mid), -Math.sin(mid), 0];
    sheet.quad(inward, at(a, BACK), at(b, BACK), at(b, FZ), at(a, FZ));
  }
}

function openCut(sheet: Sheet, cut: CutId): void {
  flat(sheet, PY, [XB, W], LEDGE, [BACK, FZ]);
  side(sheet, PX, W, [DEEP, LEDGE], [BACK, FZ]);
  band(sheet, NZ, [-W, 0], [BAND, TOP], BACK);
  sheet.shape(lowerWall(DEEP), BACK, -1);
  bore(sheet, LEDGE_ANGLE, -0.75 * TURN);
  if (cut === 'section') {
    flat(sheet, PY, [0, W], LEDGE, [FZ, AHEAD]);
    side(sheet, PX, W, [DEEP, LEDGE], [FZ, AHEAD]);
    band(sheet, PZ, [-W, 0], [LEDGE, TOP], AHEAD);
    band(sheet, PZ, [-W, W], [DEEP, LEDGE], AHEAD);
    sheet.shape(faceDisk(), FZ, -1);
    return;
  }
  flat(sheet, PY, [-W, W], FLOOR, [FZ, AHEAD]);
  side(sheet, NX, -W, [DEEP, FLOOR], [FZ, AHEAD]);
  side(sheet, PX, W, [DEEP, FLOOR], [FZ, AHEAD]);
  band(sheet, PZ, [-W, W], [DEEP, FLOOR], AHEAD);
  band(sheet, PZ, [-W, 0], [BAND, TOP], FZ);
  sheet.shape(lowerWall(FLOOR), FZ, 1);
}

function closedCut(sheet: Sheet): void {
  band(sheet, PZ, [-W, W], [DEEP, TOP], AHEAD);
  band(sheet, NZ, [-W, W], [BAND, TOP], BACK);
  sheet.shape(holedWall(), BACK, -1);
  bore(sheet, 0, TURN);
  sheet.shape(new Shape().absarc(0, 0, BORE, 0, TURN, false), FZ, -1);
}

export function groundSheet(cut: CutId, zs: readonly number[]): Sheet {
  const sheet = new Sheet();
  const open = cut !== 'none';
  eachSegment(zs, cut, (a, b, behind) => {
    side(sheet, NX, -W, [DEEP, TOP], [a, b]);
    if (open) side(sheet, PX, 0, [behind ? BORE : LEDGE, TOP], [a, b]);
    else side(sheet, PX, W, [DEEP, TOP], [a, b]);
  });
  flat(sheet, NY, [-W, W], DEEP, [BACK, AHEAD]);
  if (open) openCut(sheet, cut);
  else closedCut(sheet);
  return sheet;
}

export function topSheet(cut: CutId, zs: readonly number[]): Sheet {
  const sheet = new Sheet();
  const columns = cut === 'none' ? [-APRON, APRON] : [-APRON, HOLLOW_X, 0];
  eachSegment(zs, cut, (a, b) => {
    for (let c = 1; c < columns.length; c += 1)
      flat(sheet, PY, [columns[c - 1], columns[c]], TOP, [a, b]);
  });
  return sheet;
}

export function waterSheet(cut: CutId, zs: readonly number[]): Sheet {
  const sheet = new Sheet();
  const open = cut !== 'none';
  const across: [number, number] = open ? [-APRON, 0] : [-APRON, APRON];
  eachSegment(zs, cut, (a, b) => {
    flat(sheet, PY, across, WATER, [a, b]);
    if (open) side(sheet, PX, 0, [TOP, WATER], [a, b]);
  });
  band(sheet, NZ, across, [TOP, WATER], BACK);
  band(sheet, PZ, across, [TOP, WATER], endOf(cut));
  return sheet;
}

export function chunkCap(groundY: number): Shape {
  const half = SHAFT.halfWidth;
  return new Shape()
    .moveTo(-W, DEEP)
    .lineTo(W, DEEP)
    .lineTo(W, groundY)
    .lineTo(half, groundY)
    .lineTo(half, SHAFT.floorY)
    .lineTo(-half, SHAFT.floorY)
    .lineTo(-half, groundY)
    .lineTo(-W, groundY);
}
