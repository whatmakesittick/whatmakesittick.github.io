import { lerp, smoothstep } from '@core/math';
import { bump } from './waves';

export const BOUNDARY_C = 20;
export const DEEP_C = 4;
export const WARM_POOL_C = 28;

const MIXED_FADE_M = 25;
const BELOW_FADE_M = 120;
const OFF_EQUATOR = { warmC: 28, from: 5, to: 13 } as const;

export function waterTemperature(depthM: number, layerM: number, surfaceC: number): number {
  if (depthM >= layerM) {
    const share = Math.exp((layerM - depthM) / BELOW_FADE_M);
    return lerp(DEEP_C, Math.min(BOUNDARY_C, surfaceC), share);
  }
  const reach = 1 - Math.exp(-layerM / MIXED_FADE_M);
  const share = (1 - Math.exp((depthM - layerM) / MIXED_FADE_M)) / reach;
  return lerp(Math.min(BOUNDARY_C, surfaceC), surfaceC, share);
}

export function surfaceAcross(equatorC: number, latN: number): number {
  const warm = Math.max(equatorC, OFF_EQUATOR.warmC);
  return lerp(equatorC, warm, smoothstep(latN, OFF_EQUATOR.from, OFF_EQUATOR.to));
}

export function rainAt(lonE: number, stormsE: number, halfWidthDeg: number): number {
  return bump((lonE - stormsE) / halfWidthDeg);
}
