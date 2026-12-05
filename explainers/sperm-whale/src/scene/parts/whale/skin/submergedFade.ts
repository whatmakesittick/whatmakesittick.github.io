export const SUBMERGED_FADE_PER_M = 0.7;
export const SUBMERGED_MIN_RISE = 0.12;

export function submergedPathM(depthM: number, viewRise: number): number {
  return Math.max(depthM, 0) / Math.max(viewRise, SUBMERGED_MIN_RISE);
}

export function submergedFade(pathM: number): number {
  return Math.exp(-Math.max(pathM, 0) * SUBMERGED_FADE_PER_M);
}
