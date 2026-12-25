export const TOWERS = 7;

export const LAYERS = {
  room: -10,
  shadows: 0.5,
  rainBehind: 1,
  clouds: 2,
  loop: 2.5,
  waves: 3,
  thermocline: 4,
  mooring: 5,
  thermometer: 6,
  rising: 7,
  wind: 8,
  glow: 10,
  edge: 11,
} as const;

export const SEAM = { half: 0.04 } as const;

export const WATER_FADE = { mixedM: 25, belowM: 120 } as const;

export const KEY_DIRECTION = [-0.66, 0.66, 0.42] as const;

export const RIM_DIRECTION = [0.35, 0.42, -0.9] as const;
export const CLOUD_KEY_DIRECTION = [-0.86, 0.5, -0.06] as const;

export const WAVE_TONES = { kelvin: '#2ef2dc', rossby: '#b45cff' } as const;
