export const FOOT_KM = 100;
export const BEND_KM = 108;
export const TOP_KM = 420;
export const NEAR_KM = 130;
export const BEYOND_KM = 330;
export const BREAKUP_UNIT = 52;

export const COUNT = {
  full: { core: 720, veil: 220, ring: 720, rays: 2048, moments: 4 },
  software: { core: 320, veil: 140, ring: 360, rays: 1024, moments: 2 },
} as const;

export const SMEAR_UNITS = 2.4;

export const PICTURE_SHARE = { full: 2, software: 3 } as const;
export const LEAST_WIDE_PX = { full: 1.3, software: 1 } as const;

export const EASE_S = { light: 0.3, capture: 0.6 } as const;
export const FAINTEST = 0.004;
