import { unshiftedZ } from './cliff';
import { G } from './constants';
import { WATER_Y, terrainHeightAt } from './layout';

export const METRES_PER_SECOND_TO_KMH = 3.6;
export const MIN_CAMERA_CLEARANCE_M = 1.5;

export function toKmh(metresPerSecond: number): number {
  return metresPerSecond * METRES_PER_SECOND_TO_KMH;
}

export function toKgf(newtons: number): number {
  return newtons / G;
}

export function fromKgf(kgf: number): number {
  return kgf * G;
}

export function cameraFloor(x: number, z: number): number {
  return Math.max(terrainHeightAt(x, unshiftedZ(x, z)), WATER_Y) + MIN_CAMERA_CLEARANCE_M;
}
