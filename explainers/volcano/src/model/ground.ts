import type { Point } from '../ids';
import { LIFT_SOURCE, UEKAHUNA, VENTS } from './layout';
import { toMetres, toUnits } from './scale';

export const LIFT_STRETCH = 1000;

const CM_PER_M = 100;
const MICRO = 1e-6;
const SOURCE_DEPTH_M = -toMetres(LIFT_SOURCE[1]);
const SHAPE = { lift: -1.5, slope: -2.5 } as const;

function distanceM(x: number, z: number): number {
  return toMetres(Math.hypot(x - LIFT_SOURCE[0], z - LIFT_SOURCE[2]));
}

function spread(metres: number): number {
  return 1 + (metres / SOURCE_DEPTH_M) ** 2;
}

function slopePerMetreOfLift(metres: number): number {
  return ((3 * metres) / SOURCE_DEPTH_M ** 2) * spread(metres) ** SHAPE.slope;
}

const LIFT_M_PER_URAD = MICRO / slopePerMetreOfLift(distanceM(UEKAHUNA[0], UEKAHUNA[2]));

export function liftCm(x: number, z: number, tiltUrad: number): number {
  return CM_PER_M * tiltUrad * LIFT_M_PER_URAD * spread(distanceM(x, z)) ** SHAPE.lift;
}

export function liftUnits(x: number, z: number, tiltUrad: number): number {
  return toUnits((liftCm(x, z, tiltUrad) / CM_PER_M) * LIFT_STRETCH);
}

function liftAt([x, , z]: Point, tiltUrad: number): number {
  return liftCm(x, z, tiltUrad);
}

export function rimLiftCm(tiltUrad: number): number {
  return liftAt(VENTS.south, tiltUrad);
}
