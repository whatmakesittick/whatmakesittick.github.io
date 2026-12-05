import type { Vector3 } from 'three';

export const SUBMERGED_FADE_PER_M = 0.7;
export const SUBMERGED_MIN_RISE = 0.12;
export const SEE_THROUGH_CLEAR_M = 1;
export const SEE_THROUGH_FADE_PER_M = 0.35;
export const SEE_THROUGH_WATERLINE_M = 0.12;
export const LABEL_HIDDEN_FADE = 0.15;

const FROM_AIR_DEEP = 0.7;

export type Fade = (pathM: number) => number;

export const FROM_AIR_GLSL = /* glsl */ `
const float SUBMERGED_FADE_PER_M = ${SUBMERGED_FADE_PER_M.toFixed(2)};
const float SUBMERGED_MIN_RISE = ${SUBMERGED_MIN_RISE.toFixed(2)};
const float SEE_THROUGH_CLEAR_M = ${SEE_THROUGH_CLEAR_M.toFixed(2)};
const float SEE_THROUGH_FADE_PER_M = ${SEE_THROUGH_FADE_PER_M.toFixed(2)};
const float SEE_THROUGH_WATERLINE_M = ${SEE_THROUGH_WATERLINE_M.toFixed(2)};
const float FROM_AIR_DEEP = ${FROM_AIR_DEEP.toFixed(2)};

float pathFromAir(vec3 ray, float depthM) {
  return max(depthM, 0.0) / max(-ray.y, SUBMERGED_MIN_RISE);
}

float seeThroughClear(float pathM) {
  return exp(-max(pathM - SEE_THROUGH_CLEAR_M, 0.0) * SEE_THROUGH_FADE_PER_M);
}

vec3 waterFromAir(vec3 ray) {
  return waterColor(refract(ray, vec3(0.0, 1.0, 0.0), 0.75)) * FROM_AIR_DEEP;
}
`;

export function submergedPathM(depthM: number, viewRise: number): number {
  return Math.max(depthM, 0) / Math.max(viewRise, SUBMERGED_MIN_RISE);
}

export function submergedFade(pathM: number): number {
  return Math.exp(-Math.max(pathM, 0) * SUBMERGED_FADE_PER_M);
}

export function seeThroughFade(pathM: number): number {
  return Math.exp(-Math.max(pathM - SEE_THROUGH_CLEAR_M, 0) * SEE_THROUGH_FADE_PER_M);
}

export function hiddenFromAbove(
  point: Vector3,
  camera: Vector3,
  fade: Fade = submergedFade,
): boolean {
  if (camera.y <= 0 || point.y >= 0) return false;
  const reach = point.distanceTo(camera);
  const rise = (camera.y - point.y) / Math.max(reach, 1e-6);
  return fade(submergedPathM(-point.y, rise)) < LABEL_HIDDEN_FADE;
}

export function coveredFromAbove(point: Vector3, camera: Vector3): boolean {
  return camera.y > 0 && point.y > 0;
}
