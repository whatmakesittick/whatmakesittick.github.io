import type { SoilId } from '../ids';

export const WATER_KPA_PER_M = 9.81;
export const SLURRY_KPA_PER_M = 10.5;
export const CUT_DIAMETER_M = 15.4;
export const CUT_RADIUS_M = CUT_DIAMETER_M / 2;
export const FACE_AREA_M2 = Math.PI * CUT_RADIUS_M ** 2;
export const SKIN_DIAMETER_M = 15.35;
export const SHIELD_LENGTH_M = 15.8;
export const SKIN_AREA_M2 = Math.PI * SKIN_DIAMETER_M * SHIELD_LENGTH_M;
export const MACHINE_LENGTH_M = 128;
export const MACHINE_MASS_T = 4000;
export const RING = {
  outer: 14.8,
  inner: 13.5,
  thickness: 0.65,
  width: 2,
  segments: 10,
  massT: 144,
} as const;
export const PORTAL_DIAMETER_M = 15.7;
export const JACK_COUNT = 56;
export const JACK_PAIRS = 28;
export const MAX_THRUST_MN = 266;
export const DESIGN_PRESSURE_KPA = 1200;
export const DEEPEST_INVERT_M = 89;
export const RINGS_MADE = 6999;
export const DRIVE_M = { river: 11325, land: 1875 } as const;
export const PACE_M_PER_DAY = { river: 13.8, land: 20.4 } as const;
export const OVERHAUL_DAYS = 41;
export const INTO_SHAFT_HOURS = 7.5;
export const DAUB = { water: 1.05, earth: 1.5, cover: 0.9 } as const;
export const GRAVITY = 9.81;

export const UNIT_WEIGHT_KN_M3 = 19;
export const BUOYANT_KN_M3 = 9;
export const EARTH_K: Readonly<Record<SoilId, number>> = { sand: 0.43, silt: 0.58, clay: 0.22 };
export const WORKING_SHARE = 0.3;
export const SUPPORT_SHARE_RANGE = {
  min: -0.5,
  max: 1.5,
  step: 0.02,
  default: WORKING_SHARE,
} as const;
export const PRESSURE_SHARES = { low: -0.4, right: WORKING_SHARE, high: 1.4 } as const;
export const RESPONSE_SPAN = 0.5;
export const FRICTION_FACTOR = 0.06;
export const CUTTING_MN = 6;
export const ADVANCE_MM_PER_MIN = 40;
export const LAST_SPEEDS = { far: 30, near: 20, wall: 10 } as const;
export const NEAR_WALL_M = 10;
export const INTO_SHAFT_MM_PER_MIN = (SHIELD_LENGTH_M * 1000) / (INTO_SHAFT_HOURS * 60);
export const HEAD_RPM = { drive: 1.8, last: 1.2, wall: 0.6 } as const;
export const BUILD = {
  segmentMin: 3.6,
  keyApproachMin: 3,
  keySlideS: 10,
  keyPressMin: 1,
  keySlideM: 1,
} as const;
export const BUILD_MINUTES =
  (RING.segments - 1) * BUILD.segmentMin +
  BUILD.keyApproachMin +
  BUILD.keySlideS / 60 +
  BUILD.keyPressMin;
export const BULGE_M = 0.35;
export const HEAP_M = { width: 8, reach: 5, height: 2.5 } as const;
