import { FORCE_M_PER_WEIGHT } from '../../../model/forces';
import { TIP_POD } from '../../../model/layout';

export const COLUMN_BASE: readonly [number, number, number] = [4.1, 0, 0];
export const RING_HEIGHT_M = FORCE_M_PER_WEIGHT;
export const PUSH_M_PER_WEIGHT = 2;
export const PUSH_HIDE_TILT_DEG = { full: 82, gone: 88 } as const;
export const PUSH_STATION_INDEX = 3;
export const PUSH_CLEARANCE_M = TIP_POD.noseAhead + 0.12;

export interface ArrowShape {
  readonly shaftHalf: number;
  readonly headHalf: number;
  readonly headLength: number;
  readonly minPx: number;
}

export const COLUMN_SHAPE: ArrowShape = {
  shaftHalf: 0.2,
  headHalf: 0.46,
  headLength: 0.62,
  minPx: 5,
};
export const PUSH_SHAPE: ArrowShape = {
  shaftHalf: 0.1,
  headHalf: 0.27,
  headLength: 0.4,
  minPx: 3,
};
export const COMPONENT_SHAPE: ArrowShape = {
  shaftHalf: 0.055,
  headHalf: 0.17,
  headLength: 0.28,
  minPx: 2,
};

export const CENTRE_MARK = { radius: 0.26, minPx: 7, gapM: 0.3 } as const;
export const RING = { radiusX: 0.7, radiusY: 0.2, thicknessPx: 5.5, minPx: 14 } as const;
export const DASH_M = { shortfall: 0.3, component: 0.22 } as const;
export const ARROW_LOOK = { outlinePx: 1.6, padPx: 10, glowPx: 4 } as const;

export const RENDER_ORDER = {
  shadow: 1,
  downwash: 2,
  streams: 3,
  ringBack: 20,
  arrows: 21,
  ringFront: 22,
  centre: 23,
} as const;

export const STREAM = {
  linesPerDisc: 12,
  segments: 44,
  upstreamM: 1.6,
  downstreamM: 6,
  hoverInducedMs: 14,
  visualScale: 0.25,
  calmSpeedMs: 14,
  periodS: 1.1,
  duty: 0.5,
  widthPx: 2.4,
  maxTimeS: 0.55,
  groundLiftM: 0.12,
  minAxialShare: 0.12,
  radiusFractions: [0.45, 0.75, 0.95],
} as const;

export const WING_STREAM = {
  stations: [3.2, 4.3],
  offsets: [-0.55, -0.28, -0.12, 0.1, 0.22, 0.4, 0.66],
  segments: 48,
  aheadChords: 1.6,
  behindChords: 3.6,
  bendDeg: 9,
  visualSpeedMs: 4.2,
  periodS: 0.9,
  duty: 0.45,
  minWing: 0.05,
  fullWing: 0.3,
  topLead: 0.35,
} as const;

export const DOWNWASH = {
  puffs: 300,
  reachM: 25,
  lifeS: 3.2,
  startRadiusM: 1.5,
  endRadiusM: 13,
  curlM: 1.7,
  sizeM: { start: 1.4, end: 4.6 },
  maxPointPx: 160,
  sectors: 16,
  sampleRadiiM: [4, 8, 12, 16],
  edgeStepM: 0.3,
  spinRpm: 650,
} as const;

export const SHADOW = {
  maxHeightM: 60,
  quadM: 22,
  ambientM: 9,
  minSunElevationDeg: 8,
  flatToleranceM: 0.3,
  liftM: 0.04,
  sampleReachM: 7,
  contactGapM: 0.35,
} as const;

export const NOISE_TILE_PX = 128;
export const SOFTWARE_SHARE = 0.5;
