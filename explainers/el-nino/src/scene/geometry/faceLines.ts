import { lerp } from '@core/math';
import type { Point } from '../../ids';
import { BAY, SLAB, eastCoastX, westCoastX } from '../../model/layout';
import { zToLat } from '../../model/scale';

export interface FaceLine {
  readonly from: readonly [x: number, z: number];
  readonly to: readonly [x: number, z: number];
  readonly normal: Point;
  readonly steps: number;
}

export interface FacePoint {
  readonly x: number;
  readonly z: number;
  readonly normal: Point;
  readonly corner: number;
}

const STEP = 0.1;
const FAR_FROM_CORNER = 100;
export const UNDER_THE_LAND = 0.26;

export const WATER_WEST_X = westCoastX(0) - UNDER_THE_LAND;
export const BAY_COAST_X = eastCoastX(zToLat(BAY.south));

function line(from: FaceLine['from'], to: FaceLine['to'], normal: Point): FaceLine {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return { from, to, normal, steps: Math.round(length / STEP) };
}

const SOUTH = line([WATER_WEST_X, SLAB.south], [BAY.west, SLAB.south], [0, 0, 1]);
const BAY_WEST = line([BAY.west, SLAB.south], [BAY.west, BAY.south], [-1, 0, 0]);
const BAY_SOUTH = line([BAY.west, BAY.south], [BAY_COAST_X + UNDER_THE_LAND, BAY.south], [0, 0, 1]);
const NORTH = line(
  [eastCoastX(zToLat(SLAB.north)) + UNDER_THE_LAND, SLAB.north],
  [SLAB.west, SLAB.north],
  [0, 0, -1],
);

export const FRONT_LINES: readonly FaceLine[] = [SOUTH, BAY_WEST, BAY_SOUTH];
export const ALL_LINES: readonly FaceLine[] = [...FRONT_LINES, NORTH];

function cornerDistance(x: number, z: number): number {
  return x < BAY.west || z < SLAB.south ? FAR_FROM_CORNER : Math.hypot(x - BAY.west, z - BAY.south);
}

export function pointsOf({ from, to, normal, steps }: FaceLine): FacePoint[] {
  return Array.from({ length: steps + 1 }, (_, step) => {
    const x = lerp(from[0], to[0], step / steps);
    const z = lerp(from[1], to[1], step / steps);
    return { x, z, normal, corner: cornerDistance(x, z) };
  });
}
