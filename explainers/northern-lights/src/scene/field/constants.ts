export const LAYERS = {
  stars: 1,
  earth: 2,
  wind: 3,
  shells: 4,
  sides: 5,
  lines: 6,
  arrows: 7,
  jet: 8,
  spark: 9,
  craft: 10,
} as const;

export const EASE_S = { lines: 0.3, weather: 0.6, craft: 0.9 } as const;

export const POINTS = 96;
export const SIDE_POINTS = 64;
export const SIDE_PLANES_RE = [-13, -6.5, 6.5, 13] as const;
export const FAN_RE = 9;
export const TRAVELLERS = 10;
