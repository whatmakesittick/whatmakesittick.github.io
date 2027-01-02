import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '@core/math';
import type { Point } from '../../../ids';

const OUTLINE: readonly (readonly [x: number, z: number])[] = [
  [0, 2.79],
  [0.3, 2.785],
  [0.6, 2.76],
  [0.79, 2.7],
  [0.89, 2.59],
  [0.94, 2.42],
  [0.965, 2.1],
  [0.978, 1.6],
  [0.985, 0.8],
  [0.985, 0],
  [0.982, -0.8],
  [0.978, -1.7],
  [0.968, -2.3],
  [0.958, -2.62],
  [0.93, -2.74],
  [0.86, -2.79],
  [0.6, -2.8],
  [0.3, -2.8],
  [0, -2.8],
];
const SAMPLES = 900;
const ROLL = [
  [0, 0.1],
  [0.012, 0.062],
  [0.03, 0.036],
  [0.06, 0.016],
  [0.1, 0.005],
  [0.16, 0],
] as const;
const TUCK = [
  [0.34, 0.085],
  [0.4, 0.052],
  [0.5, 0.022],
  [0.6, 0.006],
  [0.72, 0],
] as const;
const SHOULDER = [
  [-2.8, 1.2],
  [-1.12, 1.2],
  [-1.08, 1.17],
  [1, 1.168],
  [2, 1.15],
  [2.5, 1.118],
  [2.8, 1.085],
] as const;
const SILL = { side: 0.38, front: 0.46, rear: 0.5 } as const;
const AXLES = [1.72, -1.72] as const;
const ARCH = { radiusM: 0.475, upM: 0.415 } as const;

interface Station {
  readonly s: number;
  readonly x: number;
  readonly z: number;
  readonly outX: number;
  readonly outZ: number;
}

function onTable(rows: readonly (readonly [number, number])[], at: number): number {
  const next = rows.findIndex(([from]) => from >= at);
  if (next < 0) return rows[rows.length - 1][1];
  if (next === 0) return rows[0][1];
  const [low, high] = [rows[next - 1], rows[next]];
  return lerp(low[1], high[1], (at - low[0]) / (high[0] - low[0]));
}

function walked(): readonly Station[] {
  const curve = new CatmullRomCurve3(OUTLINE.map(([x, z]) => new Vector3(x, 0, z)));
  const spots = curve.getPoints(SAMPLES);
  let s = 0;
  return spots.map((spot, index) => {
    const [before, after] = [spots[Math.max(0, index - 1)], spots[Math.min(SAMPLES, index + 1)]];
    if (index > 0) s += spot.distanceTo(before);
    const way = after.clone().sub(before).normalize();
    return { s, x: spot.x, z: spot.z, outX: -way.z, outZ: way.x };
  });
}

const STATIONS = walked();
const LONGEST = STATIONS[SAMPLES].s;

function between(
  test: (station: Station) => boolean,
  value: (station: Station) => number,
  at: number,
) {
  const index = STATIONS.findIndex(test);
  if (index <= 0) return index < 0 ? LONGEST : 0;
  const [low, high] = [STATIONS[index - 1], STATIONS[index]];
  const share = clamp((at - value(low)) / (value(high) - value(low) || 1), 0, 1);
  return lerp(low.s, high.s, share);
}

export function alongZ(z: number): number {
  return between(
    (station) => station.z <= z,
    (station) => station.z,
    z,
  );
}

export function alongX(x: number): number {
  return between(
    (station) => station.x >= x,
    (station) => station.x,
    x,
  );
}

function stationAt(s: number): Station {
  const way = clamp(Math.abs(s), 0, LONGEST);
  const index = clamp(Math.ceil((way / LONGEST) * SAMPLES), 1, SAMPLES);
  const from = STATIONS.findIndex((station, at) => at > 0 && station.s >= way);
  const high = STATIONS[from < 0 ? index : from];
  const low = STATIONS[(from < 0 ? index : from) - 1];
  const share = (way - low.s) / (high.s - low.s || 1);
  const mix = (key: keyof Station) => lerp(low[key], high[key], share);
  return { s: way, x: mix('x'), z: mix('z'), outX: mix('outX'), outZ: mix('outZ') };
}

export function shoulderM(s: number): number {
  return onTable(SHOULDER, stationAt(s).z);
}

function lowestAt(s: number): number {
  const { z } = stationAt(s);
  const sill = lerp(
    lerp(SILL.side, SILL.front, smoothstep(z, 2.25, 2.5)),
    SILL.rear,
    smoothstep(-z, 2.3, 2.6),
  );
  const near = AXLES.find((axle) => Math.abs(z - axle) <= ARCH.radiusM);
  if (near === undefined) return sill;
  return Math.max(sill, ARCH.upM + Math.sqrt(ARCH.radiusM ** 2 - (z - near) ** 2));
}

export function hullPoint(s: number, y: number, offM = 0): Point {
  const { x, z, outX, outZ } = stationAt(s);
  const inset = onTable(ROLL, shoulderM(s) - y) + onTable(TUCK, y) - offM;
  return [Math.sign(s || 1) * Math.max(0, x - outX * inset), y, z - outZ * inset];
}

export const HULL = {
  longM: LONGEST,
  axles: AXLES,
  archM: ARCH.radiusM,
  archUpM: ARCH.upM,
  railM: 1.2,
  lowestAt,
} as const;
