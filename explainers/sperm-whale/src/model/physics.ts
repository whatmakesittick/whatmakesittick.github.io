import { clamp, smoothstep } from '@core/math';

export const PRESSURE_STEP_M = 10.06;
export const SOUND_SPEED_MS = 1500;
export const LUNG_AIR_SURFACE_L = 400;
export const RIB_FOLD_RANGE_M = { start: 30, end: 100 } as const;
export const RED_LIGHT_FOLD_M = 10;
export const BUZZ_START_RANGE_M = 9;
export const USUAL_CLICK_GAP_S = 1;
export const BUZZ_CLICK_GAP_S = 0.02;

export const OXYGEN_STORES = {
  whale: { lungs: 0.1, blood: 0.58, muscle: 0.34, mlPerKg: 77 },
  human: { lungs: 0.24, blood: 0.57, muscle: 0.15, mlPerKg: 20 },
} as const;

export function pressureAtm(depthM: number): number {
  return 1 + Math.max(0, depthM) / PRESSURE_STEP_M;
}

export function airShare(depthM: number): number {
  return 1 / pressureAtm(depthM);
}

export function ribFoldShare(depthM: number): number {
  return smoothstep(depthM, RIB_FOLD_RANGE_M.start, RIB_FOLD_RANGE_M.end);
}

export function redLightShare(depthM: number): number {
  return Math.exp(-Math.max(0, depthM) / RED_LIGHT_FOLD_M);
}

const DAYLIGHT_NODES: readonly (readonly [depthM: number, share: number])[] = [
  [0, 1],
  [10, 0.4],
  [100, 0.01],
  [200, 0.0005],
];
const DAYLIGHT_END_M = 1000;

export function daylightShare(depthM: number): number {
  const depth = Math.max(0, depthM);
  const last = DAYLIGHT_NODES[DAYLIGHT_NODES.length - 1];
  if (depth >= DAYLIGHT_END_M) return 0;
  if (depth >= last[0]) return last[1] * (1 - (depth - last[0]) / (DAYLIGHT_END_M - last[0]));
  const index = DAYLIGHT_NODES.findIndex(([nodeDepth]) => depth < nodeDepth);
  const [d0, s0] = DAYLIGHT_NODES[index - 1] ?? DAYLIGHT_NODES[0];
  const [d1, s1] = DAYLIGHT_NODES[index];
  const share = (depth - d0) / (d1 - d0);
  return Math.exp(Math.log(s0) + share * (Math.log(s1) - Math.log(s0)));
}

export function echoDelayS(rangeM: number): number {
  return (2 * rangeM) / SOUND_SPEED_MS;
}

export function clickGapS(rangeM: number): number {
  if (rangeM > BUZZ_START_RANGE_M) return Math.max(USUAL_CLICK_GAP_S, echoDelayS(rangeM));
  return Math.max(BUZZ_CLICK_GAP_S, echoDelayS(rangeM));
}

export function clicksPerSecond(gapS: number): number {
  return 1 / clamp(gapS, BUZZ_CLICK_GAP_S, Number.POSITIVE_INFINITY);
}

export function oxygenTotalLitres(subject: keyof typeof OXYGEN_STORES, massKg: number): number {
  return (OXYGEN_STORES[subject].mlPerKg * massKg) / 1000;
}
