import { toRadians } from '@core/math';
import { SUN_KM } from '../../model';

export const SOLAR_NORTH = toRadians(11.22);
export const SOLAR_TILT = toRadians(5.84);
export const LUNAR_NORTH = toRadians(14.01);

export const PLANE_SIZE = 80;

export const CORONA_MAP = {
  reach: 9,
  strips: 8,
  full: { width: 4096, height: 512 },
  small: { width: 2048, height: 384 },
  software: { width: 1024, height: 192 },
} as const;

export const FACE_MAP = { strips: 4, room: 1.02, full: 1024, software: 384 } as const;

export const RIM_LIGHT = { depth: 2500 / SUN_KM, thicker: 2, thickerBelow: 4 } as const;

export const EXPOSURE = {
  middle: 6,
  corona: 2.2,
  latitude: { shorter: 0.9, longer: 0.66 },
  skyLatitude: 0.25,
  whitens: { from: 5, to: 11 },
  earthshine: { from: 6, to: 10 },
} as const;

export const IRIS = { light: 7e-6, power: 0.52 } as const;

export const GLARE = {
  light: 1.8e-5,
  power: 0.075,
  growth: 0.12,
  clean: 0.3,
  star: 1.3,
  starReach: 0.36,
} as const;

export const SLIVER = { from: 0.97, to: 0.995, glow: 0.3 } as const;

export const CLOSENESS = { distance: 11.5, power: 1.28, least: 0.03, most: 1.5 } as const;

export const OUTLINE = 0.8;

export const EASE_S = { filter: 0.35, exposure: 0.2 } as const;
