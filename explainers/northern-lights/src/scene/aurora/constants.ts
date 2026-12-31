export const FOOT_KM = 100;
export const BEND_KM = 108;
export const TOP_KM = 420;
export const NEAR_KM = 130;
export const BEYOND_KM = 330;
export const BREAKUP_UNIT = 52;

export const COUNT = {
  full: { core: 720, veil: 220, ring: 720, rays: 2048 },
  software: { core: 460, veil: 140, ring: 360, rays: 1024 },
} as const;

export const SMEAR = { moments: 4, units: 2.4 } as const;

export const PICTURE_SHARE = { full: 2, software: 3 } as const;
export const LEAST_WIDE_PX = 1.1;

export const EASE_S = { light: 0.3, capture: 0.6 } as const;
export const FAINTEST = 0.004;
