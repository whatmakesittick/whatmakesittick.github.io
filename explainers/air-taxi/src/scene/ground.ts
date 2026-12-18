import { clamp } from '@core/math';

export const MAX_POLAR_ANGLE = 1.75;
export const MIN_CAMERA_CLEARANCE_M = 2;
export const FLOOR_PROBE_M = 4;

const NEAR_PER_DISTANCE = 1 / 40;
const NEAR_RANGE = { min: 0.2, max: 2 } as const;
const NEAR_CHANGE_SHARE = 0.05;
const MIN_DISTANCE_M = 1;

export type HeightAt = (x: number, z: number) => number;

const PROBES: readonly (readonly [number, number])[] = [
  [0, 0],
  [FLOOR_PROBE_M, 0],
  [-FLOOR_PROBE_M, 0],
  [0, FLOOR_PROBE_M],
  [0, -FLOOR_PROBE_M],
];

export function floorUnder(x: number, z: number, heightAt: HeightAt): number {
  return PROBES.reduce((floor, [dx, dz]) => Math.max(floor, heightAt(x + dx, z + dz)), 0);
}

export function cameraPolarLimit(targetHeight: number, distance: number, floor: number): number {
  const lowest =
    (floor + MIN_CAMERA_CLEARANCE_M - targetHeight) / Math.max(distance, MIN_DISTANCE_M);
  return Math.min(MAX_POLAR_ANGLE, Math.acos(clamp(lowest, -1, 1)));
}

export function nearPlaneFor(distance: number): number {
  return clamp(distance * NEAR_PER_DISTANCE, NEAR_RANGE.min, NEAR_RANGE.max);
}

export function nearPlaneChanged(current: number, next: number): boolean {
  return Math.abs(next - current) > current * NEAR_CHANGE_SHARE;
}
