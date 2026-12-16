import { clamp } from '@core/math';

export const METRES_PER_SECOND_TO_KMH = 3.6;
export const MIN_CAMERA_HEIGHT_M = 3;
export const MAX_POLAR_ANGLE = Math.PI - 0.15;

export function metres(value: number): number {
  return value;
}

export function toKmh(metresPerSecond: number): number {
  return metresPerSecond * METRES_PER_SECOND_TO_KMH;
}

export function fromKmh(kmh: number): number {
  return kmh / METRES_PER_SECOND_TO_KMH;
}

export function cameraPolarLimit(targetHeight: number, distance: number): number {
  const lowest = clamp((MIN_CAMERA_HEIGHT_M - targetHeight) / Math.max(distance, 1), -1, 1);
  return Math.min(MAX_POLAR_ANGLE, Math.acos(lowest));
}
