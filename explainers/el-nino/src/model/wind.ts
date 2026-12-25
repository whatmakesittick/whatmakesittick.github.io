import { KM_PER_DEGREE, OCEAN_WIDTH_DEG } from './scale';

export const NORMAL_TRADE_MS = 6;
export const TRADE_RANGE = { min: 0, max: 7, step: 0.5 } as const;

const AIR_DENSITY = 1.2;
const DRAG = 0.0012;
const SEA_DENSITY = 1025;
const REDUCED_GRAVITY = 9.81 * 0.006;
const LAYER_DEPTH_M = 120;
const METRES_PER_KM = 1000;
const OCEAN_WIDTH_M = OCEAN_WIDTH_DEG * KM_PER_DEGREE * METRES_PER_KM;

const CM_PER_METRE = 100;
const SEEN_LEVEL_TILT_M = 0.46;
const SEEN_LAYER_TILT_M = 120;

export const LEVEL_CM_PER_LAYER_METRE = (SEEN_LEVEL_TILT_M / SEEN_LAYER_TILT_M) * CM_PER_METRE;
export const WAVE_LEVEL_CM_PER_METRE = 0.6;

export function tiltForWind(tradeMs: number): number {
  const stress = AIR_DENSITY * DRAG * tradeMs ** 2;
  return (stress * OCEAN_WIDTH_M) / (SEA_DENSITY * REDUCED_GRAVITY * LAYER_DEPTH_M);
}
