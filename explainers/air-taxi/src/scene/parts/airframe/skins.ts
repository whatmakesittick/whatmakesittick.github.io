import { clamp, lerp, smoothstep } from '@core/math';
import type { BufferGeometry } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { Point } from '../../../ids';
import { INBOARD_NACELLE, WING } from '../../../model/layout';
import {
  TAIL_TIP_Z,
  WING_TIP_Z,
  chordAround,
  tailPoint,
  wingPoint,
  wingStation,
  wingSurfaceY,
} from './foil';
import { NOSE_CAP, TAIL_CAP, bodyPoint, filletWeight } from './shape';
import { surfaceGeometry } from './surface';
import type { SurfaceSpec } from './surface';

export interface Detail {
  readonly bodyRows: number;
  readonly bodyColumns: number;
  readonly wingRows: number;
  readonly wingColumns: number;
  readonly tailRows: number;
}

export const FULL_DETAIL: Detail = {
  bodyRows: 168,
  bodyColumns: 112,
  wingRows: 64,
  wingColumns: 56,
  tailRows: 64,
};

export const SOFT_DETAIL: Detail = {
  bodyRows: 84,
  bodyColumns: 64,
  wingRows: 32,
  wingColumns: 32,
  tailRows: 32,
};

const BODY_DENSITY = 0.55;
const GLASS = { back: -0.55, front: 2.66, around: 0.08, offset: 0.0025 } as const;
const UNDER_WING = { reach: 0.5, depth: 0.5 } as const;
const CREASE = { reach: 0.12, depth: 0.32 } as const;
const WING_ROOT = {
  upper: 0.75,
  lower: 1.2,
  upperDepth: 0.3,
  lowerDepth: 0.5,
  start: 0.45,
} as const;
const NACELLE_SHADE = { near: 0.2, far: 0.55, depth: 0.32 } as const;
const TAIL_ROOT = { near: 0.15, far: 0.55, depth: 0.35 } as const;

function bodyX(u: number): number {
  const share = u - (BODY_DENSITY * Math.sin(2 * Math.PI * u)) / (2 * Math.PI);
  return lerp(TAIL_CAP.end, NOSE_CAP.end, share);
}

function angleOf(v: number): number {
  return (v - 0.5) * 2 * Math.PI;
}

export function bodyShade([x, y, z]: Point): number {
  const absZ = Math.abs(z);
  const along = clamp(x, WING.trailingEdge, wingStation(absZ).leadingEdge);
  const near = filletWeight(x, absZ);
  const gap = wingSurfaceY(along, absZ, -1) - y;
  const under = gap > 0 ? 1 - smoothstep(gap, 0, UNDER_WING.reach) : 0;
  const crease = 1 - smoothstep(Math.abs(y - wingSurfaceY(along, absZ, 1)), 0, CREASE.reach);
  return 1 - near * Math.max(under * UNDER_WING.depth, crease * CREASE.depth);
}

export function wingShade(absZ: number, side: number): number {
  const reach = side > 0 ? WING_ROOT.upper : WING_ROOT.lower;
  const depth = side > 0 ? WING_ROOT.upperDepth : WING_ROOT.lowerDepth;
  const root = 1 - smoothstep(absZ, WING_ROOT.start, reach);
  const nacelle =
    1 - smoothstep(Math.abs(absZ - INBOARD_NACELLE.z), NACELLE_SHADE.near, NACELLE_SHADE.far);
  return 1 - Math.max(root * depth, nacelle * NACELLE_SHADE.depth);
}

function bodySpec(detail: Detail): SurfaceSpec {
  return {
    rows: detail.bodyRows,
    columns: detail.bodyColumns,
    flip: true,
    point: (u, v) => bodyPoint(bodyX(u), angleOf(v)),
    chart: (u, v) => [bodyX(u), (v - 0.5) * 2],
    shade: (_u, _v, point) => bodyShade(point),
  };
}

function glassSpec(detail: Detail): SurfaceSpec {
  const x = (u: number) => lerp(GLASS.back, GLASS.front, u);
  const around = (v: number) => lerp(GLASS.around, 1 - GLASS.around, v);
  return {
    rows: Math.round(detail.bodyRows / 3),
    columns: Math.round(detail.bodyColumns / 2),
    flip: true,
    offset: GLASS.offset,
    point: (u, v) => bodyPoint(x(u), angleOf(around(v))),
    chart: (u, v) => [x(u), (around(v) - 0.5) * 2],
    shade: () => 1,
  };
}

function wingSpec(
  detail: Detail,
  from: number,
  to: number,
  rows: number,
  ease: boolean,
): SurfaceSpec {
  const z = (u: number) => lerp(from, to, ease ? 1 - (1 - u) ** 2 : u);
  return {
    rows,
    columns: detail.wingColumns,
    flip: to < from,
    point: (u, v) => wingPoint(z(u), v),
    chart: (u, v) => [chordAround(v).chord, z(u)],
    shade: (u, v) => wingShade(Math.abs(z(u)), chordAround(v).side),
  };
}

function tailSpec(detail: Detail): SurfaceSpec {
  const span = (u: number) => TAIL_TIP_Z * Math.sin(Math.PI * (u - 0.5));
  return {
    rows: detail.tailRows,
    columns: Math.round(detail.wingColumns * 0.75),
    point: (u, v) => tailPoint(span(u), v),
    chart: (u, v) => [chordAround(v).chord, span(u)],
    shade: (u) =>
      1 - TAIL_ROOT.depth * (1 - smoothstep(Math.abs(span(u)), TAIL_ROOT.near, TAIL_ROOT.far)),
  };
}

export interface Skins {
  readonly body: BufferGeometry;
  readonly glass: BufferGeometry;
  readonly innerWing: BufferGeometry;
  readonly outerWings: readonly BufferGeometry[];
  readonly tail: BufferGeometry;
}

export function* buildSkins(detail: Detail): Steps<Skins> {
  const body = yield* surfaceGeometry(bodySpec(detail));
  const glass = yield* surfaceGeometry(glassSpec(detail));
  const innerWing = yield* surfaceGeometry(
    wingSpec(detail, -WING.breakZ, WING.breakZ, detail.wingRows, false),
  );
  const outerRows = Math.round(detail.wingRows * 0.75);
  const outerWings = [
    yield* surfaceGeometry(wingSpec(detail, -WING.breakZ, -WING_TIP_Z, outerRows, true)),
    yield* surfaceGeometry(wingSpec(detail, WING.breakZ, WING_TIP_Z, outerRows, true)),
  ];
  const tail = yield* surfaceGeometry(tailSpec(detail));
  return { body, glass, innerWing, outerWings, tail };
}
