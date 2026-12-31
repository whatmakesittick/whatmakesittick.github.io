import { FULL_TURN, clamp, lerp, smoothstep } from '@core/math';
import type { BurstReading } from '../../ids';
import { alongAt, shareAt } from './path';
import type { Reach } from './path';

export const RAY_RANGE = { light: 5, tall: 3 } as const;
const BYTE = 255;
export const RAY_CHANNELS = 4;

interface RaySize {
  readonly cell: number;
  readonly width: readonly [least: number, most: number];
  readonly light: number;
  readonly period: number;
  readonly drift: number;
  readonly fill: number;
}

const SIZES: readonly RaySize[] = [
  { cell: 38, width: [9, 26], light: 0.55, period: 16, drift: 2.2, fill: 0.8 },
  { cell: 9, width: [1.6, 9], light: 0.95, period: 10, drift: -1.6, fill: 0.5 },
  { cell: 3.4, width: [0.8, 2.6], light: 0.5, period: 6, drift: 2.8, fill: 0.4 },
];
const GROUP = { km: 74, speed: 0.06 } as const;
const CLUSTER = { from: 0.3, full: 0.75 } as const;
const TALL = { least: 0.45, most: 2.7, spread: 1.5 } as const;
const FAINT = 0.62;
const BEAD_KM = 50;
const CALM_COLUMNS = 8;

const fraction = (value: number) => value - Math.floor(value);

function chance(cell: number, salt: number): number {
  let mixed = Math.imul(cell ^ (salt * 0x9e3779b1), 0x85ebca6b);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
  return ((mixed ^ (mixed >>> 16)) >>> 0) / 2 ** 32;
}

function groupAt(along: number, unit: number, seed: number): number {
  const at = (along / GROUP.km) * FULL_TURN;
  const slow =
    Math.sin(at + seed + GROUP.speed * unit) +
    0.7 * Math.sin(at * 0.43 - seed * 1.7 - 0.7 * GROUP.speed * unit) +
    0.5 * Math.sin(at * 1.9 + seed * 2.3 + 1.6 * GROUP.speed * unit);
  return smoothstep(slow, -1.5, 1.6);
}

export interface RayStrip {
  readonly light: Float32Array;
  readonly soft: Float32Array;
  readonly keen: Float32Array;
  readonly tall: Float32Array;
}

export function emptyStrip(columns: number): RayStrip {
  const row = () => new Float32Array(columns);
  return { light: row(), soft: row(), keen: row(), tall: row() };
}

const rowsOf = ({ light, soft, keen, tall }: RayStrip) => [light, soft, keen, tall];

export function addStrip(to: RayStrip, from: RayStrip): void {
  const added = rowsOf(from);
  rowsOf(to).forEach((row, index) => {
    for (let column = 0; column < row.length; column += 1) row[column] += added[index][column];
  });
}

export function scaleStrip(strip: RayStrip, by: number): void {
  if (by === 1) return;
  rowsOf(strip).forEach((row) => {
    for (let column = 0; column < row.length; column += 1) row[column] *= by;
  });
}

type Mood = Pick<BurstReading, 'ray' | 'beads'>;

function strike(strip: RayStrip, reach: Reach, size: RaySize, unit: number, seed: number): void {
  const last = strip.light.length - 1;
  const [from, to] = [alongAt(reach, 0), alongAt(reach, 1)];
  const moved = size.drift * unit;
  const first = Math.floor((from - moved) / size.cell);
  const final = Math.ceil((to - moved) / size.cell);
  for (let cell = first; cell <= final; cell += 1) {
    const salt = seed + size.cell;
    const place = (cell + chance(cell, salt)) * size.cell + moved;
    const width = lerp(...size.width, chance(cell, salt + 1) ** 3);
    const left = shareAt(reach, place - width) * last;
    const right = shareAt(reach, place + width) * last;
    if (right < 0 || left > last || right - left < 1.2) continue;
    if (chance(cell, salt + 5) > size.fill) continue;
    const cluster = smoothstep(groupAt(place, unit, seed), CLUSTER.from, CLUSTER.full);
    if (cluster === 0) continue;
    const beat = fraction(unit / size.period + chance(cell, salt + 2));
    const force =
      cluster * chance(cell, salt + 3) ** 1.4 * Math.sin(beat * Math.PI) ** 2 * size.light;
    const tall = chance(cell, salt + 4) ** 2 - 0.2;
    const [middle, half] = [(left + right) / 2, (right - left) / 2];
    for (let column = Math.max(0, Math.ceil(left)); column <= Math.min(last, right); column += 1) {
      const shape = (1 - ((column - middle) / half) ** 2) ** 2;
      strip.light[column] += force * shape * 2.2;
      strip.keen[column] += force * shape;
      strip.tall[column] += tall * shape * TALL.spread;
    }
  }
}

export function layRays(
  strip: RayStrip,
  reach: Reach,
  { ray, beads }: Mood,
  unit: number,
  seed: number,
): void {
  const { light, soft, keen, tall } = strip;
  const last = light.length - 1;
  light.fill(FAINT);
  keen.fill(0);
  tall.fill(1);
  SIZES.forEach((size) => strike(strip, reach, size, unit, seed));
  const lively = clamp(ray, 0, 1);
  const calmAt = (column: number) => {
    const along = alongAt(reach, column / last);
    const knot = Math.max(0, Math.sin((along / BEAD_KM) * FULL_TURN)) ** 2;
    return [groupAt(along, unit, seed), knot] as const;
  };
  let [fromGroup, fromKnot] = calmAt(0);
  for (let start = 0; start <= last; start += CALM_COLUMNS) {
    const [nextGroup, nextKnot] = calmAt(start + CALM_COLUMNS);
    const end = Math.min(start + CALM_COLUMNS, last + 1);
    for (let column = start; column < end; column += 1) {
      const share = (column - start) / CALM_COLUMNS;
      const group = lerp(fromGroup, nextGroup, share);
      const knot = lerp(fromKnot, nextKnot, share);
      const bead = 1 + beads * (1.6 * knot - 0.5);
      const much = lerp(0.7, 0.14 + 1.7 * group * group, lively) * bead;
      soft[column] = much;
      light[column] = much * lerp(1, light[column], lively);
      keen[column] =
        lively * (keen[column] * 0.8 + (group - 0.5) * 0.5) + beads * 0.4 * (knot - 0.4);
      tall[column] = lerp(1, clamp(tall[column], TALL.least, TALL.most), lively);
    }
    [fromGroup, fromKnot] = [nextGroup, nextKnot];
  }
}

const PATCH = { cell: 74, width: [16, 52], period: [6, 15], fill: 0.72 } as const;
const BLINK = { start: -0.35, end: 0.6 } as const;

export function layPatches(
  strip: RayStrip,
  reach: Reach,
  patch: number,
  unit: number,
  seed: number,
): void {
  const { light, soft, keen, tall } = strip;
  const last = light.length - 1;
  const calm = 1 - smoothstep(patch, 0, 0.5);
  light.fill(calm);
  keen.fill(0);
  tall.fill(1);
  const [from, to] = [alongAt(reach, 0), alongAt(reach, 1)];
  for (let cell = Math.floor(from / PATCH.cell) - 1; cell * PATCH.cell < to; cell += 1) {
    if (chance(cell, seed) > PATCH.fill) continue;
    const place = (cell + chance(cell, seed + 1)) * PATCH.cell;
    const width = lerp(...PATCH.width, chance(cell, seed + 2));
    const period = lerp(...PATCH.period, chance(cell, seed + 3));
    const beat = Math.sin((unit / period + chance(cell, seed + 4)) * FULL_TURN);
    const much = (1 - calm) * 2.4 * smoothstep(beat, BLINK.start, BLINK.end);
    const left = Math.max(0, Math.ceil(shareAt(reach, place - width) * last));
    const right = Math.min(last, shareAt(reach, place + width) * last);
    for (let column = left; column <= right; column += 1) {
      const away = (alongAt(reach, column / last) - place) / width;
      light[column] += much * (1 - away * away) ** 2;
    }
  }
  soft.set(light);
}

export function packRays({ light, soft, keen, tall }: RayStrip, into: Uint8Array, row: number) {
  const columns = light.length;
  let at = row * columns * RAY_CHANNELS;
  for (let column = 0; column < columns; column += 1) {
    into[at] = clamp((light[column] / RAY_RANGE.light) * BYTE, 0, BYTE);
    into[at + 1] = clamp((keen[column] * 0.5 + 0.5) * BYTE, 0, BYTE);
    into[at + 2] = clamp((tall[column] / RAY_RANGE.tall) * BYTE, 0, BYTE);
    into[at + 3] = clamp((soft[column] / RAY_RANGE.light) * BYTE, 0, BYTE);
    at += RAY_CHANNELS;
  }
}
