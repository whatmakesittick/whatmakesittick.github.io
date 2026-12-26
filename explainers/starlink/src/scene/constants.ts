export const LAYERS = {
  stars: -12,
  sunGlow: -11,
  dome: -10,
  sea: -2,
  air: 1,
  cities: 2,
  wake: 3,
  circles: 4,
  web: 5,
  net: 6,
  cones: 7,
  links: 8,
  waves: 9,
  trails: 10,
  glow: 11,
  message: 12,
} as const;

export const TIMES_S = {
  fade: 0.25,
  ashore: 1.2,
  tripHides: 0.3,
  earthTurns: 1.2,
  skySettles: 0.2,
  skyJump: 20,
  linksFade: 0.2,
  skyGlides: 0.8,
  heightSettles: 0.25,
  aimSettles: 0.12,
} as const;

export const LINE_LIFT = 0.1;
