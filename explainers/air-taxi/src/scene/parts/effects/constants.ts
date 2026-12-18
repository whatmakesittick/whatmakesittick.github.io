import type { StationId } from '../../../ids';

export interface ArrowStyle {
  shaft: number;
  head: number;
  headLength: number;
}

export const ARROW_STYLES = {
  main: { shaft: 0.055, head: 0.15, headLength: 0.42 },
  propeller: { shaft: 0.024, head: 0.072, headLength: 0.21 },
  part: { shaft: 0.018, head: 0.055, headLength: 0.16 },
} as const satisfies Record<string, ArrowStyle>;

export const FORCES = {
  propellerGain: 2,
  spinnerStretchM: 0.08,
  partStation: 4 satisfies StationId,
  partFadeM: { from: 0.35, to: 0.6 },
  minShortfall: 0.004,
  dash: 0.16,
  gap: 0.1,
  shown: 0.01,
} as const;

export const ARROW_EDGE = { shade: 0.3, from: 0.25, to: 0.8 } as const;

export const ARROW_FINISH = {
  color: '#ffffff',
  emissive: '#ffffff',
  emissiveIntensity: 0.45,
  roughness: 0.45,
  metalness: 0.05,
  transparent: true,
  depthTest: false,
  depthWrite: false,
} as const;

export const RENDER_ORDER = {
  shadow: 1,
  streams: 3,
  shafts: 21,
  heads: 22,
} as const;

export const AIR = {
  linesPerDisc: 3,
  radiusFraction: 0.72,
  angleOffset: 0.2,
  upstreamM: 1.4,
  columnM: 6,
  spreadM: 3.5,
  calmCut: 0.4,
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
  minSunElevationDeg: 8,
  flatToleranceM: 0.3,
  liftM: 0.04,
  sampleReachM: 7,
  contactGapM: 0.35,
} as const;
