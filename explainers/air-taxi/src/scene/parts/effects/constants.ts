import { FORCE_M_PER_WEIGHT } from '../../../model/forces';
import { TIP_POD } from '../../../model/layout';

export const COLUMN_BASE: readonly [number, number, number] = [0, 0, 0];
export const NEAR_SIDE_M = 0.78;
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
  shaftHalf: 0.17,
  headHalf: 0.4,
  headLength: 0.56,
  minPx: 5.5,
};
export const SHORTFALL_SHAPE: ArrowShape = {
  shaftHalf: 0.34,
  headHalf: 0.34,
  headLength: 0,
  minPx: 10,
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

export const NODE = { radius: 0.17, minPx: 5, gapM: 0.3, thicknessPx: 4.5 } as const;
export const RING = { radiusX: 0.78, radiusY: 0.22, thicknessPx: 6, minPx: 17 } as const;
export const DASH_M = { shortfall: 0.24, component: 0.22 } as const;
export const ARROW_LOOK = { outlinePx: 1.6, padPx: 10, glowPx: 3, xray: 0.42 } as const;

export const RENDER_ORDER = {
  shadow: 1,
  streams: 3,
  xray: 19,
  ringBack: 20,
  arrows: 21,
  ringFront: 22,
  centre: 23,
} as const;

export const AIR = {
  linesPerDisc: 3,
  radiusFraction: 0.72,
  angleOffset: 0.2,
  upstreamM: 1.4,
  downstreamM: 12,
  segments: 56,
  hoverInducedMs: 14,
  visualScale: 0.25,
  calmSpeedMs: 14,
  minAxialShare: 0.12,
  cruiseShare: 0.15,
  minSpeedMs: 5,
  handover: { from: 0.35, to: 0.8 },
} as const;

export const WING_AIR = {
  stations: [3, 4.4],
  offsets: [-0.62, -0.3, 0.14, 0.44, 0.76],
  bendDeg: 12,
  topLead: 0.35,
  minWing: 0.05,
  fullWing: 0.3,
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
