export const METRE = 0.01;
export const GRAVITY = 9.81;
export const TALLEST_M = 395;

export const LAYERS = { sky: 5, glass: 1, halo: 2, cloud: 3, marks: 4 } as const;

export const FADE_S = {
  look: 1.1,
  plain: 0.6,
  ground: 0.5,
  laid: 0.6,
  hung: 0.8,
  column: 1.5,
  torn: 0.5,
} as const;

export const OUTER = 1500;

export const SLOPE = { step: 0.004, gain: 2, level: 128 / 255 } as const;

export const FOCUS = { west: -6, east: 28, north: -14, south: 8 } as const;
