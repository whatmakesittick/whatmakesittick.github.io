import type { Vector3 } from 'three';

export const SUBMERGED_FADE_PER_M = 0.7;
export const SUBMERGED_MIN_RISE = 0.12;
export const LABEL_HIDDEN_FADE = 0.15;

export function submergedPathM(depthM: number, viewRise: number): number {
  return Math.max(depthM, 0) / Math.max(viewRise, SUBMERGED_MIN_RISE);
}

export function submergedFade(pathM: number): number {
  return Math.exp(-Math.max(pathM, 0) * SUBMERGED_FADE_PER_M);
}

export function hiddenFromAbove(point: Vector3, camera: Vector3): boolean {
  if (camera.y <= 0 || point.y >= 0) return false;
  const reach = point.distanceTo(camera);
  const rise = (camera.y - point.y) / Math.max(reach, 1e-6);
  return submergedFade(submergedPathM(-point.y, rise)) < LABEL_HIDDEN_FADE;
}
