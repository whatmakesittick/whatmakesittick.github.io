import { clamp } from '@core/math';

export const EARTH_KM = 6378.137;
export const EARTH_POLE = 0.99664719;
export const MOON_KM = 1737.4;
export const MOON_RADIUS = 0.27238;
export const SUN_KM = 696_000;
export const MOON_DISTANCE_SHRINK = 10;
export const TILT_TOP = 5.41;
export const OBLIQUITY_DEG = 23.436;
export const NOON_LUX = 100_000;
export const TWILIGHT = 5e-5;

export const SHRINK_S = 1.8;

export function drawnDistance(distance: number, shareTrue: number): number {
  return distance / MOON_DISTANCE_SHRINK ** (1 - clamp(shareTrue, 0, 1));
}

export const PROBE_RANGE = { min: 0, max: 3500, step: 50 } as const;
export const MOON_RANGE = { min: 357_000, max: 407_000, step: 1000 } as const;
export const MONTH_RANGE = { min: 0, max: 12, step: 1 } as const;
export const COUNTDOWN_RANGE = { min: 0, max: 100, step: 1 } as const;
export const EXPOSURE_RANGE = { min: 0, max: 10, step: 1, default: 6 } as const;
