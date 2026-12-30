export const ANISOTROPY = 8;

export const WEATHER_MAP = {
  first: { full: { width: 1024, strips: 4 }, software: { width: 512, strips: 1 } },
  dressed: { full: { width: 2048, strips: 16 }, software: { width: 1024, strips: 2 } },
} as const;

export const AIR = { shell: 1.1, perDistance: 0.0012, least: 0.0028, most: 0.006 } as const;

export const LAYERS = {
  stars: 1,
  earth: 2,
  moon: 3,
  air: 4,
  tracks: 5,
  ghosts: 6,
  cones: 7,
  lines: 8,
  pins: 9,
} as const;

export const EASE_S = { month: 0.35, mark: 0.25, track: 0.3, dress: 0.5 } as const;

export const PAST_THE_EARTH = -6;
export const DRIFT = { reach: 0.004, perSecond: 0.02 } as const;
