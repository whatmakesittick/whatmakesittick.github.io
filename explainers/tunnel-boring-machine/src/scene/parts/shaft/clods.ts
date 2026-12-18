import { HEAP_CLEAR_S, plugAt } from '../../../model/breakthrough';
import { GRAVITY, HEAP_M } from '../../../model/constants';
import { PORTAL } from '../../../model/layout';
import { hash, smooth } from './geometry';
import { FLOOR } from './pieces';
import type { Cell } from './plug';

export const CLOD_KIND = { slab: 0, chunk: 1, crumb: 2 } as const;
export type ClodKind = (typeof CLOD_KIND)[keyof typeof CLOD_KIND];

const HEAP_CREST_M = 0.7;
export const HEAP = {
  halfWidth: HEAP_M.width / 2,
  out: HEAP_M.reach,
  crest: HEAP_CREST_M,
  height: HEAP_M.height,
} as const;
const FACE_Z = -PORTAL.plugRecess + 0.12;
const SETTLE_S = 0.45;
const CHUNKS_PER_CELL = 3;
const CRUMBS_PER_CELL = 6;

export interface Clod {
  kind: ClodKind;
  seed: number;
  size: readonly [number, number, number];
  release: number;
  tipS: number;
  start: readonly [number, number, number];
  velocity: readonly [number, number, number];
  spin: number;
  roll: number;
  yaw: number;
  landS: number;
  landY: number;
  slide: number;
  rest: number;
}

export interface ClodPose {
  x: number;
  y: number;
  z: number;
  pitch: number;
  roll: number;
  landed: boolean;
}

export interface HeapState {
  width: number;
  height: number;
}

export function heapReach(x: number, z: number): number {
  const along = Math.max(0, z - HEAP.crest) / (HEAP.out - HEAP.crest);
  return Math.hypot(x / HEAP.halfWidth, along);
}

export function heapShape(x: number, z: number): number {
  const dome = Math.max(0, 1 - heapReach(x, z) ** 2.4) ** 0.62;
  const lumps =
    0.07 * Math.sin(x * 2.3 + z * 1.7) * Math.sin(z * 3.1 - x * 1.1) +
    0.05 * Math.sin(x * 5.3 - z * 4.1) * Math.sin(z * 6.2 + x * 2.9);
  return HEAP.height * dome * (0.88 + lumps * smooth(0.1, 0.6, dome));
}

export function heapScale(fraction: number): HeapState {
  return { width: fraction ** 0.3, height: fraction ** 0.55 };
}

export function heapTop(heap: HeapState, x: number, z: number): number {
  if (heap.width <= 0) return FLOOR;
  return FLOOR + heap.height * heapShape(x / heap.width, z / heap.width);
}

export function clearedAt(s: number): number {
  return smooth(HEAP_CLEAR_S[0], HEAP_CLEAR_S[1], s);
}

function bounds(cell: Cell): [number, number] {
  const xs = cell.points.map((p) => p[0]);
  const ys = cell.points.map((p) => p[1]);
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

function detach(clod: Clod): { centre: number[]; velocity: number[]; pitch: number } {
  const [, sy, sz] = clod.size;
  const omega = clod.tipS > 0 ? (2 * clod.spin) / clod.tipS : clod.spin;
  if (clod.tipS <= 0) return { centre: [...clod.start], velocity: [...clod.velocity], pitch: 0 };
  const pitch = clod.spin;
  const [oy, oz] = [sy / 2, -sz / 2];
  const ry = oy * Math.cos(pitch) - oz * Math.sin(pitch);
  const rz = oy * Math.sin(pitch) + oz * Math.cos(pitch);
  const pivot = [clod.start[0], clod.start[1] - sy / 2, clod.start[2] + sz / 2];
  return {
    centre: [pivot[0], pivot[1] + ry, pivot[2] + rz],
    velocity: [clod.velocity[0], clod.velocity[1] - omega * rz, clod.velocity[2] + omega * ry],
    pitch,
  };
}

function spinOf(clod: Clod): number {
  return clod.tipS > 0 ? (2 * clod.spin) / clod.tipS : clod.spin;
}

export function clodPose(clod: Clod, since: number, heap: HeapState): ClodPose {
  const tip = clod.tipS > 0 ? Math.min(1, since / clod.tipS) ** 2 : 1;
  if (since < clod.tipS) {
    const pitch = clod.spin * tip;
    const [, sy, sz] = clod.size;
    const ry = (sy / 2) * Math.cos(pitch) + (sz / 2) * Math.sin(pitch);
    const rz = (sy / 2) * Math.sin(pitch) - (sz / 2) * Math.cos(pitch);
    const [x, y, z] = clod.start;
    return { x, y: y - sy / 2 + ry, z: z + sz / 2 + rz, pitch, roll: 0, landed: false };
  }
  const start = detach(clod);
  const u = Math.min(since - clod.tipS, clod.landS);
  const omega = spinOf(clod);
  const pitch = start.pitch + omega * u;
  const roll = clod.roll * u;
  const x = start.centre[0] + start.velocity[0] * u;
  const z = start.centre[2] + start.velocity[2] * u;
  const y = start.centre[1] + start.velocity[1] * u - 0.5 * GRAVITY * u * u;
  if (since - clod.tipS < clod.landS) return { x, y, z, pitch, roll, landed: false };
  const w = smooth(0, SETTLE_S, since - clod.tipS - clod.landS);
  const rest = Math.round((pitch - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;
  const restRoll = Math.round(roll / Math.PI) * Math.PI;
  const sx = x + start.velocity[0] * 0.25 * w;
  const sz = z + clod.slide * w;
  const ground = heapTop(heap, sx, sz) + clod.rest;
  return {
    x: sx,
    y: Math.max(ground, clod.landY + (ground - clod.landY) * w),
    z: sz,
    pitch: pitch + (rest - pitch) * w,
    roll: roll + (restRoll - roll) * w,
    landed: true,
  };
}

function landing(clod: Omit<Clod, 'landS' | 'landY'>): Clod {
  const draft = { ...clod, landS: 0, landY: 0 };
  const start = detach(draft);
  const guess = Math.sqrt((2 * Math.max(0.2, start.centre[1] - FLOOR)) / GRAVITY);
  const x = start.centre[0] + start.velocity[0] * guess;
  const z = start.centre[2] + start.velocity[2] * guess;
  const heap = heapScale(plugAt(clod.release + clod.tipS + guess).heap);
  const landY = heapTop(heap, x, z) + clod.rest;
  const vy = start.velocity[1];
  const drop = Math.max(0, start.centre[1] - landY);
  const landS = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * drop)) / GRAVITY;
  return { ...draft, landY, landS };
}

function slabOf(cell: Cell): Clod {
  const first = cell.index < 10;
  const [w, h] = bounds(cell);
  const shrink = first ? 0.85 : 0.55 + 0.3 * hash(cell.index + 40);
  const thick = 0.55 + 0.4 * hash(cell.index + 41);
  const size = [w * shrink, h * shrink, thick] as const;
  return landing({
    kind: CLOD_KIND.slab,
    seed: cell.index,
    size,
    release: cell.release,
    tipS: first ? 0.35 + 0.25 * hash(cell.index + 42) : 0.15,
    start: [cell.centre[0], cell.centre[1], FACE_Z - thick / 2],
    velocity: [cell.centre[0] * 0.04, 0, 0.35 + 0.5 * hash(cell.index + 43)],
    spin: 0.3 + 0.25 * hash(cell.index + 44),
    roll: (hash(cell.index + 45) - 0.5) * 1.6,
    yaw: (hash(cell.index + 46) - 0.5) * 0.8,
    slide: 0.3 + 0.9 * hash(cell.index + 47),
    rest: thick * 0.4,
  });
}

function pieceOf(cell: Cell, k: number, kind: ClodKind): Clod {
  const seed = cell.index * 37 + k * 5 + kind * 1000;
  const corner = cell.points[Math.floor(hash(seed + 1) * cell.points.length)];
  const t = 0.15 + 0.75 * hash(seed + 2);
  const x = cell.centre[0] + (corner[0] - cell.centre[0]) * t;
  const y = cell.centre[1] + (corner[1] - cell.centre[1]) * t;
  const chunk = kind === CLOD_KIND.chunk;
  const base = chunk ? 0.35 + 0.55 * hash(seed + 3) : 0.1 + 0.22 * hash(seed + 3) ** 2;
  const size = [base * (1 + 0.5 * hash(seed + 4)), base * 0.8, base] as const;
  return landing({
    kind,
    seed,
    size,
    release: cell.release + (chunk ? 0.08 : 0.04) + 0.45 * hash(seed + 5),
    tipS: 0,
    start: [x, y, FACE_Z - base / 2],
    velocity: [(x - cell.centre[0]) * 0.5, 0.4 * hash(seed + 6), 0.4 + 1.4 * hash(seed + 7)],
    spin: (2 + 5 * hash(seed + 8)) * (chunk ? 0.6 : 1),
    roll: (hash(seed + 9) - 0.5) * 6,
    yaw: hash(seed + 10) * 6,
    slide: (chunk ? 0.4 : 0.8) + (chunk ? 1.2 : 2.6) * hash(seed + 11),
    rest: base * (chunk ? 0.1 : -0.15),
  });
}

export function clodsOf(cells: readonly Cell[]): Clod[] {
  return cells.flatMap((cell) => [
    slabOf(cell),
    ...Array.from({ length: CHUNKS_PER_CELL }, (_, k) => pieceOf(cell, k, CLOD_KIND.chunk)),
    ...Array.from({ length: CRUMBS_PER_CELL }, (_, k) => pieceOf(cell, k, CLOD_KIND.crumb)),
  ]);
}
