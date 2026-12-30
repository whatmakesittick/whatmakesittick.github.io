import { toRadians } from '@core/math';
import { STANDPOINT, curveDropM, seaHorizonM } from '../../model';

export const HORIZON_M = seaHorizonM(STANDPOINT.eyeM);
export const CURVE_PER_M = curveDropM(1);
export const DOME_M = 100_000;
const SUN_RADIUS_DEG = 0.2625;
export const DRAWN_SUN = Math.tan(toRadians(SUN_RADIUS_DEG * STANDPOINT.sunEnlarged));
export const TRUE_SUN = Math.tan(toRadians(SUN_RADIUS_DEG));

export const SKY_MAP = {
  full: { columns: 256, sky: 80, near: 16, steps: 26 },
  software: { columns: 128, sky: 40, near: 8, steps: 14 },
  farKm: 120,
} as const;

export const NOISE_TILE = 256;

export const LAYERS = { floor: 1, solids: 2, island: 3, land: 4, dome: 5 } as const;

export const FLOOR_M = STANDPOINT.eyeM - STANDPOINT.terraceEyeM;

export const TERRACE = {
  turn: toRadians(9),
  east: 6.1,
  west: 7.6,
  north: 6.4,
  south: 6.8,
  wall: { height: 1.02, thick: 0.38 },
} as const;

export const LAMP = {
  periodS: 10,
  flashes: [0, 1.7, 3.4],
  flashS: 0.16,
  resting: 0.45,
} as const;

export const CORONA = 0.0125;
export const CREST_CELL_M = { full: 0.047, plain: 0.056 } as const;
export const ISLAND_COLUMNS = { full: 300, plain: 168 } as const;
export const SWAY = { rollPerS: 1.1, pitchPerS: 0.83, pitch: 0.5 } as const;

export const CLOCK_WRAP_S = 3600;
export const GLASSES_S = 0.35;
