export const LIGHTNING_PLACES: readonly (readonly [x: number, z: number])[] = [
  [-78, -55],
  [84, -45],
  [66, 68],
];

export const LAYERS = {
  dome: 10,
  sea: 13,
  chutes: 15,
  stars: 11,
  ghosts: 14,
  trail: 16,
  smoke: 20,
  plume: 24,
  glow: 28,
} as const;

export const FAR = { m: 4000 } as const;

const DEGREE = Math.PI / 180;

export const CORE_CUT = { from: -60 * DEGREE, to: 30 * DEGREE, tunnel: -80 * DEGREE } as const;
export const BOOSTER_CUT = { from: -64 * DEGREE, to: 26 * DEGREE } as const;
export const CABIN_CUT = { from: -50 * DEGREE, to: 40 * DEGREE } as const;

export const MOUND = {
  height: 9,
  halfX: 66,
  halfZ: 78,
  slope: 36,
  corner: 30,
  reach: 150,
} as const;
