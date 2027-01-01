export const FOOT_KM = 100;
export const BEND_KM = 108;
export const TOP_KM = 420;
export const NEAR_KM = 130;
export const BEYOND_KM = 330;
export const BREAKUP_UNIT = 52;

export const PROFILES = {
  full: { core: 561, every: 4, ring: 720, rays: 2048, moments: 4, share: 2, leastPx: 1.3 },
  small: { core: 361, every: 4, ring: 720, rays: 1024, moments: 4, share: 2, leastPx: 1.3 },
  software: { core: 265, every: 3, ring: 360, rays: 1024, moments: 2, share: 3, leastPx: 1 },
} as const;

export const SMEAR_UNITS = 2.4;

export const EASE_S = { light: 0.3, capture: 0.6 } as const;
export const FAINTEST = 0.004;
