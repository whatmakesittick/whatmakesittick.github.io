import { GORGE, PADS, WATER_Y } from '../../../model/layout';

export type Span = readonly [number, number];

const TAKE_OFF = PADS.takeOff;
const LANDING = PADS.landing;

export const TERRACE_Y = GORGE.toeTerraceY;

export const APRON = {
  x: [TAKE_OFF.centre[0] - TAKE_OFF.length / 2, TAKE_OFF.centre[0] + TAKE_OFF.length / 2] as Span,
  z: [TAKE_OFF.centre[1] - TAKE_OFF.width / 2, TAKE_OFF.centre[1] + TAKE_OFF.width / 2] as Span,
  thickness: 0.3,
  bevel: 0.05,
  lights: { radius: 0.07, height: 0.03, inset: 0.25 },
} as const;

export const JETTY = {
  head: { x: [-5.7, 5.7] as Span, z: [-4.7, 4.7] as Span },
  neck: { x: [-2.2, 2.2] as Span, z: [4.7, 36] as Span },
  top: -0.12,
  base: -3.4,
  kerb: { width: 0.32, height: 0.24, from: 6.5 },
  bollards: { from: 9, to: 31, spacing: 5.5, radius: 0.09, height: 0.8, cap: 0.1 },
  cutwater: { length: 1.6, width: 1.2 },
} as const;

export const PLATFORM = {
  x: [LANDING.centre[0] - LANDING.length / 2, LANDING.centre[0] + LANDING.length / 2] as Span,
  z: [LANDING.centre[1] - LANDING.width / 2, LANDING.centre[1] + LANDING.width / 2] as Span,
  deck: 0.14,
  stringers: { z: [-2.7, 2.7], depth: 0.4, width: 0.22 },
  crossBeams: { x: [-4.7, -1.6, 1.6, 4.7], depth: 0.32, width: 0.18 },
  piles: { x: [-4.3, 0, 4.3], z: [-3.2, 3.2], radius: 0.26, bottom: WATER_Y - 3.4, cap: 0.12 },
  guides: { radius: 0.3, top: 1.4 },
  trim: 0.16,
  rail: { height: 1.1, radius: 0.028, spacing: 1.25, mid: 0.55, inset: 0.08 },
  walkway: { x: [273.4, 275.2] as Span, z: [4, 35] as Span, deck: 0.1, piles: 6 },
  lamps: { height: 2.4, radius: 0.05, head: 0.12 },
  approachLights: 5,
} as const;

export const STAIR = {
  x: [3, 13] as Span,
  z: [36.3, 39.7] as Span,
  foot: 0.85,
  base: 0.2,
  steps: 28,
  landing: { x: [13, 15.8] as Span, z: [36.3, 40.6] as Span },
  wall: 0.25,
} as const;

export const CENTRE = {
  x: [17, 41] as Span,
  z: [47, 59] as Span,
  height: 4.4,
  plinth: 0.35,
  roof: { thickness: 0.4, overhang: 1.4 },
  glass: { from: 0.7, to: 3.6, mullion: 2.4, frame: 0.12 },
  wing: { x: [41, 47] as Span, z: [50, 59] as Span, height: 3.4 },
  rail: { z: 41, from: 8, to: 62, height: 1.05 },
} as const;

export const PAVING = [
  { x: [8, 64] as Span, z: [40.6, 47] as Span },
  { x: [42, 64] as Span, z: [47, 62] as Span },
  { x: [13, 17] as Span, z: [47, 62] as Span },
] as const;

export const ROAD = { z: [62, 68] as Span, lift: 0.03 } as const;

export const LAMPS = {
  from: -140,
  to: 440,
  spacing: 34,
  z: 61.2,
  height: 5.2,
  arm: 0.9,
  radius: 0.06,
} as const;

export const RIVER_MAP = { x: [-200, 500] as Span, halfWidth: 32 } as const;

export const WATER_EDGE = 30.4;
