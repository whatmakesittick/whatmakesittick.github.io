export const EYE = { small: 1.6 } as const;
export const SHRINK = 1e-2;
export const STARS_M = 12_000;
export const NOISE_TILE = 128;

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
  { azimuthDeg: 15, metres: 9, wide: 4.6, deep: 5.4 },
  { azimuthDeg: 5, metres: 25, wide: 9, deep: 9 },
  { azimuthDeg: 31, metres: 36, wide: 13, deep: 12 },
  { azimuthDeg: 17, metres: 90, wide: 34, deep: 32 },
] as const;

export const CLOCK_WRAP_S = 3600;
export const EASE_S = { stand: 0.25, eye: 0.6, lines: 0.3 } as const;
