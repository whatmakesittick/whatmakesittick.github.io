import { clamp, lerp, toRadians } from '@core/math';
import type { Point } from '../../../ids';
import { TIP_POD, V_TAIL, WING, wingChordY } from '../../../model/layout';

const NACA = [0.2969, -0.126, -0.3516, 0.2843, -0.1015] as const;
const NACA_SPREAD = 5;
const CAMBER = 0.022;
const CAMBER_AT = 0.4;
const FIT_MARGIN_M = 0.006;
const FIT_SAMPLES = 64;
const TIP_ROUND_M = 0.06;
const GULL_BLEND_M = 0.3;
const TAIL_THICKNESS_RATIO = 0.1;
const TAIL_ROOT_TRIM_M = 0.14;

export const WING_TIP_Z = TIP_POD.hinge[2] - TIP_POD.radius + TIP_ROUND_M;
export const TAIL_TIP_Z = 2.2;

export interface ChordPoint {
  readonly chord: number;
  readonly side: number;
}

export function halfThickness(chord: number): number {
  const c = clamp(chord, 0, 1);
  const [a, b, d, e, f] = NACA;
  return NACA_SPREAD * (a * Math.sqrt(c) + b * c + d * c * c + e * c ** 3 + f * c ** 4);
}

export function camberAt(chord: number): number {
  const c = clamp(chord, 0, 1);
  if (c < CAMBER_AT) return (CAMBER / CAMBER_AT ** 2) * (2 * CAMBER_AT * c - c * c);
  return (CAMBER / (1 - CAMBER_AT) ** 2) * (1 - 2 * CAMBER_AT + 2 * CAMBER_AT * c - c * c);
}

export function chordAround(around: number): ChordPoint {
  const turn = around - Math.floor(around);
  return { chord: (1 + Math.cos(2 * Math.PI * turn)) / 2, side: turn < 0.5 ? 1 : -1 };
}

const SAMPLE_CHORDS = Array.from({ length: FIT_SAMPLES + 1 }, (_, i) => i / FIT_SAMPLES);

const EXTREMES = new Map<number, readonly [number, number]>();
const RATIO_STEP = 1e4;

function foilExtremes(ratio: number): readonly [low: number, high: number] {
  const key = Math.round(ratio * RATIO_STEP);
  const known = EXTREMES.get(key);
  if (known) return known;
  let low = 0;
  let high = 0;
  SAMPLE_CHORDS.forEach((c) => {
    high = Math.max(high, camberAt(c) + ratio * halfThickness(c));
    low = Math.min(low, camberAt(c) - ratio * halfThickness(c));
  });
  EXTREMES.set(key, [low, high]);
  return [low, high];
}

export function tipRounding(span: number, tip: number): number {
  const share = clamp((span - (tip - TIP_ROUND_M)) / TIP_ROUND_M, 0, 1);
  return Math.sqrt(1 - share * share);
}

function softMin(a: number, b: number, blend: number): number {
  const h = Math.max(blend - Math.abs(a - b), 0) / blend;
  return Math.min(a, b) - (h * h * blend) / 4;
}

export function gullY(absZ: number): number {
  const inner = softMin(absZ, WING.breakZ, GULL_BLEND_M);
  return (
    WING.rootY +
    inner * Math.tan(toRadians(WING.innerDihedralDeg)) +
    (absZ - inner) * Math.tan(toRadians(WING.outerDihedralDeg))
  );
}

export interface WingStation {
  readonly leadingEdge: number;
  readonly chord: number;
  readonly y: number;
  readonly ratio: number;
  readonly scale: number;
  readonly shift: number;
}

export function wingStation(absZ: number): WingStation {
  const share = absZ / WING.tipZ;
  const leadingEdge = lerp(WING.rootLeadingEdge, WING.tipLeadingEdge, share);
  const chord = leadingEdge - WING.trailingEdge;
  const ratio = lerp(WING.rootThickness, WING.tipThickness, Math.min(share, 1));
  const [low, high] = foilExtremes(ratio);
  const y = gullY(absZ);
  const sag = wingChordY(absZ) - y;
  const scale = (ratio - (2 * (FIT_MARGIN_M + sag)) / chord) / (high - low);
  const shift = (-(high + low) / 2) * scale;
  return { leadingEdge, chord, y, ratio, scale, shift };
}

function stationOffset(station: WingStation, chord: number, side: number): number {
  const foil = camberAt(chord) + side * station.ratio * halfThickness(chord);
  return station.chord * (station.scale * foil + station.shift);
}

export function wingSurfaceY(x: number, absZ: number, side: number): number {
  const station = wingStation(absZ);
  const chord = clamp((station.leadingEdge - x) / station.chord, 0, 1);
  return station.y + stationOffset(station, chord, side);
}

export function wingPoint(z: number, around: number): Point {
  const absZ = Math.abs(z);
  const station = wingStation(absZ);
  const { chord, side } = chordAround(around);
  const rounding = tipRounding(absZ, WING_TIP_Z);
  const offset = stationOffset(station, chord, side) * rounding;
  return [station.leadingEdge - chord * station.chord, station.y + offset, z];
}

const TAIL_TAN = Math.tan(toRadians(V_TAIL.dihedralDeg));
const TAIL_COS = Math.cos(toRadians(V_TAIL.dihedralDeg));
const TAIL_SIN = Math.sin(toRadians(V_TAIL.dihedralDeg));

export function tailPoint(span: number, around: number): Point {
  const absZ = Math.abs(span);
  const sign = Math.sign(span) || 1;
  const share = Math.max(0, (absZ - V_TAIL.rootZ) / (V_TAIL.tipZ - V_TAIL.rootZ));
  const leadingEdge = lerp(V_TAIL.rootLeadingEdge, V_TAIL.tipLeadingEdge, share);
  const trailingEdge = lerp(
    V_TAIL.rootTrailingEdge + TAIL_ROOT_TRIM_M,
    V_TAIL.tipTrailingEdge,
    share,
  );
  const length = leadingEdge - trailingEdge;
  const { chord, side } = chordAround(around);
  const offset =
    side * TAIL_THICKNESS_RATIO * halfThickness(chord) * length * tipRounding(absZ, TAIL_TIP_Z);
  const y = V_TAIL.rootY + (absZ - V_TAIL.rootZ) * TAIL_TAN;
  return [leadingEdge - chord * length, y + offset * TAIL_COS, span - sign * offset * TAIL_SIN];
}
