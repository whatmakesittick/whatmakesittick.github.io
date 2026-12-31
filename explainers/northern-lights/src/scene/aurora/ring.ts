import { FULL_TURN, clamp, lerp, smoothstep, toRadians } from '@core/math';
import type { AssemblyState } from '../../ids';
import { dipoleOf, placeAt, ringPlace } from '../../model';
import type { RayStrip } from './rays';
import type { Track } from './strands';

type Ring = AssemblyState['ring'];
type Span = readonly [start: number, end: number];

export interface RingStrand {
  readonly hours: Span;
  readonly share: Span;
  readonly light: number;
  readonly thickKm: number;
  readonly fold: number;
  readonly seed: number;
}

export const RING_STRANDS: readonly RingStrand[] = [
  { hours: [-2.5, 0.6], share: [0.34, 0.2], light: 0.75, thickKm: 9, fold: 0.6, seed: 1.3 },
  { hours: [-0.7, 1.5], share: [0.3, 0.4], light: 0.75, thickKm: 8, fold: 0.9, seed: 4.1 },
  { hours: [-1.35, 0.75], share: [0.36, 0.56], light: 0.7, thickKm: 8, fold: 1.25, seed: 7.7 },
  { hours: [-0.8, 0.3], share: [0.58, 0.8], light: 0.5, thickKm: 9, fold: 1.4, seed: 2.6 },
  { hours: [-2.2, -0.5], share: [0.66, 0.5], light: 0.6, thickKm: 9, fold: 0.7, seed: 9.2 },
  { hours: [0.3, 2.4], share: [0.7, 0.55], light: 0.55, thickKm: 9, fold: 0.8, seed: 5.4 },
  { hours: [0.9, 2.8], share: [0.22, 0.34], light: 0.45, thickKm: 10, fold: 0.5, seed: 3.3 },
];

export const RING_KEV = 3.5;
const RING_LIGHT = { storm: 1.75, night: 1.5 } as const;
const DAY_LIGHT = 0.02;
const BRIGHTEST_AT = -0.35;
const NIGHT_POWER = 3;
const LIVELY_HOURS = 1.1;

export const ringLight = ({ night, strength }: Ring): number =>
  strength * (night ? RING_LIGHT.night : RING_LIGHT.storm);

export const nightShare = (hour: number): number =>
  lerp(DAY_LIGHT, 1, ((1 + Math.cos(hour - BRIGHTEST_AT)) / 2) ** NIGHT_POWER);

const livelyAt = (hour: number): number => Math.exp(-(((hour - BRIGHTEST_AT) / LIVELY_HOURS) ** 2));

const chance = (cell: number, seed: number): number => {
  const value = Math.sin(cell * 127.1 + seed * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

function drift(at: number, seed: number): number {
  const cell = Math.floor(at);
  return lerp(chance(cell, seed), chance(cell + 1, seed), smoothstep(at - cell));
}

const GRID = { hours: 96, shares: [-0.4, 0, 0.5, 1, 1.6] } as const;

export type NorthAt = (hour: number, share: number) => number;

function gridOf(ring: Ring): NorthAt {
  const { hours, shares } = GRID;
  const rows = shares.map((share) =>
    Array.from({ length: hours + 1 }, (_, step) => {
      const hour = (step / hours - 0.5) * FULL_TURN;
      return toRadians(dipoleOf(placeAt(ringPlace(ring, share, hour))).latitude);
    }),
  );
  return (hour, share) => {
    const step = clamp((hour / FULL_TURN + 0.5) * hours, 0, hours);
    const cell = Math.min(Math.floor(step), hours - 1);
    const row = Math.max(
      shares.findLastIndex((from, index) => share >= from && index < shares.length - 1),
      0,
    );
    const across = (share - shares[row]) / (shares[row + 1] - shares[row]);
    const at = (values: readonly number[]) => lerp(values[cell], values[cell + 1], step - cell);
    return lerp(at(rows[row]), at(rows[row + 1]), across);
  };
}

const grids = new WeakMap<Ring, NorthAt>();

export function northOf(ring: Ring): NorthAt {
  const grid = grids.get(ring) ?? gridOf(ring);
  grids.set(ring, grid);
  return grid;
}

const WANDER = [
  { cells: 1.6, much: 0.3 },
  { cells: 5, much: 0.13 },
] as const;
const FOLDS = [
  { cells: 17, much: 0.045, back: 0.02 },
  { cells: 41, much: 0.016, back: 0.009 },
] as const;
const FOLDED = { cells: 3.4, from: 0.38, full: 0.75 } as const;

export function layRing(ring: Ring, strand: number, into: Track): void {
  const { hours, share, fold, seed } = RING_STRANDS[strand];
  const north = northOf(ring);
  const midnight = toRadians(ring.midnightTurnDeg);
  const last = into.north.length - 1;
  for (let index = 0; index <= last; index += 1) {
    const hour = lerp(...hours, index / last);
    const lively = lerp(0.25, 1, livelyAt(hour)) * fold;
    const open = smoothstep(drift(hour * FOLDED.cells, seed + 5), FOLDED.from, FOLDED.full);
    let [across, along] = [lerp(...share, index / last), hour];
    WANDER.forEach(({ cells, much }, size) => {
      across += much * (drift(hour * cells + seed, seed + size) - 0.5);
    });
    FOLDS.forEach(({ cells, much, back }, size) => {
      const phase = hour * cells + 5 * drift(hour * cells * 0.21, seed + size + 2);
      across += lively * open * much * Math.sin(phase);
      along += lively * open * back * Math.sin(2 * phase);
    });
    into.north[index] = north(along, across);
    into.turn[index] = midnight + along;
  }
}

export const leanOfDipole = (north: number): number => 1 / (2 * Math.tan(north));

const ENDS = { least: 0.08, most: 0.3 } as const;
const CLUMPS = { cells: 4.5, from: 0.22, full: 0.72 } as const;
const RAYS = [
  { cells: 14, much: 0.75 },
  { cells: 47, much: 0.9 },
  { cells: 130, much: 0.9 },
] as const;

export function layRingRays({ light, soft, keen, tall }: RayStrip, strand: number): void {
  const { hours, seed } = RING_STRANDS[strand];
  const last = light.length - 1;
  keen.fill(0);
  tall.fill(1);
  for (let column = 0; column <= last; column += 1) {
    const share = column / last;
    const hour = lerp(...hours, share);
    const ends = smoothstep(share, 0, ENDS.most) * smoothstep(1 - share, 0, ENDS.most);
    const clump = smoothstep(drift(hour * CLUMPS.cells, seed + 8), CLUMPS.from, CLUMPS.full);
    const lively = livelyAt(hour);
    const rays = RAYS.reduce(
      (much, { cells, much: by }, size) =>
        much * (1 + lively * by * (2 * drift(hour * cells, seed + size + 11) - 1)),
      1,
    );
    const lit = nightShare(hour) * ends * lerp(ENDS.least, 1, clump) * rays;
    light[column] = lit;
    soft[column] = lit;
  }
}
