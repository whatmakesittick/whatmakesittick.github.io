import { Vector3 } from 'three';
import { EYE_M } from '../../model';

export const EYE = new Vector3(0, EYE_M, 0);
export const SHRINK = 1e-2;
export const STARS_M = 12_000;
export const NOISE_TILE = 128;
export const SHARP = { full: 8, software: 1 } as const;
export const UPRIGHT = { most: 0.88, from: 0.62, none: 0.93 } as const;
export const DOTS = { high: 560, most: 2.4 } as const;

export const FIELD_LINES = {
  count: 45,
  apartKm: 28,
  lowKm: 76,
  highKm: 900,
  hush: 0.35,
} as const;

export const RED_TOPS = { near: 0.62, far: 1.1, fromKm: 120, fullKm: 280 } as const;

export const LAYERS = {
  solids: 1,
  trees: 2,
  land: 3,
  dome: 4,
  stars: 5,
  lines: 6,
  haze: 7,
} as const;

export interface Spot {
  readonly azimuthDeg: number;
  readonly metres: number;
}

export const CABIN = { azimuthDeg: 352, metres: 46, turn: 0.32, lift: 0.75 } as const;
export const TRIPOD = { azimuthDeg: 38, metres: 3.2 } as const;

export const LAKE = {
  shore: { nearest: 285, swing: 70 },
  cabin: { azimuthDeg: 347, metres: 62, wide: 34, deep: 21, turn: 0.2 },
  point: { azimuthDeg: 66, metres: 15.5, wide: 11.5, deep: 6.6, turn: 0.5 },
  behind: { azimuthDeg: 200, metres: 52, wide: 60, deep: 38, turn: -0.2 },
} as const;

export const CLEAR_ICE = [
  { azimuthDeg: 12, metres: 8.4, wide: 6.2, deep: 5.2 },
  { azimuthDeg: 6, metres: 23, wide: 11, deep: 11 },
  { azimuthDeg: 31, metres: 36, wide: 13, deep: 12 },
  { azimuthDeg: 17, metres: 90, wide: 34, deep: 32 },
] as const;

export const CLOCK_WRAP_S = 3600;
export const EASE_S = { stand: 0.25, eye: 0.6, lines: 0.3 } as const;

export const SHADOWS = [
  { azimuthDeg: 352, metres: 46, wide: 3.4, long: 13 },
  { azimuthDeg: 66, metres: 16, wide: 1.1, long: 14 },
  { azimuthDeg: 56, metres: 9.4, wide: 1, long: 2.6 },
  { azimuthDeg: 38, metres: 3.2, wide: 0.2, long: 2.6 },
] as const;

export const SMOKE = { puffs: 26, blownM: 9, risesM: 2.6 } as const;

export const MIRROR = {
  wide: 1.9,
  high: 0.75,
  streak: 0.85,
  full: { width: 420, height: 64, taps: 24 },
  software: { width: 200, height: 32, taps: 12 },
} as const;
