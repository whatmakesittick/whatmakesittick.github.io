import { FULL_TURN } from '@core/math';
import {
  DIVERTOR_COILS,
  FLOOR_Y,
  HALF_TRAVEL_M,
  MAGNET as MODEL_MAGNET,
  MAGNETS_PER_HALF,
  MAGNET_COUNT,
  PLASMA as MODEL_PLASMA,
  RING_COILS as MODEL_COILS,
  SOLENOID as MODEL_SOLENOID,
  X_POINT,
} from '../model/geometry';
import type { RingCoil as ModelCoil, Span } from '../model/geometry';

export const HALF_SWEEP = Math.PI;

export const MAGNET = {
  count: MAGNET_COUNT,
  perHalf: MAGNETS_PER_HALF,
  spacing: FULL_TURN / MAGNET_COUNT,
  innerLeg: {
    inside: MODEL_MAGNET.innerLeg[0],
    outside: MODEL_MAGNET.innerLeg[1],
    straight: MODEL_MAGNET.straightHeight,
  },
  crown: {
    r: MODEL_MAGNET.crownRadius,
    outside: MODEL_MAGNET.crownHeight[1],
    inside: MODEL_MAGNET.crownHeight[0],
  },
  outerLeg: { inside: MODEL_MAGNET.outerLeg[0], outside: MODEL_MAGNET.outerLeg[1] },
  halfThickness: MODEL_MAGNET.thickness / 2,
  wedgeUntil: 1.75,
  wedgeGap: 0.004,
} as const;

export const SOLENOID = {
  bore: 0.27,
  core: 0.385,
  inside: MODEL_SOLENOID.radius[0],
  outside: MODEL_SOLENOID.radius[1],
  spans: MODEL_SOLENOID.spans,
  top: 2.42,
} as const;

export interface RingCoil {
  readonly r: Span;
  readonly z: Span;
  readonly cased: boolean;
}

const ringCoil =
  (cased: boolean) =>
  (coil: ModelCoil): RingCoil => ({
    r: coil.radius,
    z: coil.height,
    cased,
  });

export const RING_COILS: readonly RingCoil[] = [
  ...MODEL_COILS.map(ringCoil(true)),
  ...DIVERTOR_COILS.map(ringCoil(false)),
];

export const VESSEL = {
  skin: 0.024,
  wallInboard: 0.07,
  wallOutboard: 0.13,
  outline: [
    [1.095, 0],
    [1.095, 1.72],
    [1.93, 1.72],
    [1.93, 1.1],
    [2.38, 1.0],
    [2.73, 0.5],
    [2.73, 0],
  ],
  corners: [0, 0.2, 0.2, 0.1, 0.25, 0.3, 0],
} as const;

export const PORT = {
  halfWidth: 0.27,
  halfHeight: 0.625,
  end: 4.12,
  wall: 0.035,
  tilt: (38 * Math.PI) / 180,
  tiltedStart: [2.42, 0.86],
  tiltedLength: 1.42,
  tiltedHalfHeight: 0.13,
  tiltedHalfWidth: 0.19,
} as const;

export const WALL = {
  outline: [
    [1.235, 0],
    [1.235, 1.36],
    [1.31, 1.58],
    [1.74, 1.62],
    [1.79, 1.4],
    [1.73, 1.18],
    [2.06, 0.99],
    [2.24, 0.82],
  ],
  corners: [0, 0.18, 0.12, 0.1, 0.12, 0.08, 0.08, 0],
  tile: 0.088,
  ribHalfWidth: 0.085,
  ribDepth: 0.085,
  ribOffset: 0.142,
} as const;

export const PLASMA = {
  major: MODEL_PLASMA.majorRadius,
  minor: MODEL_PLASMA.minorRadius,
  inboard: 1.28,
  outboard: 2.42,
  cross: { r: X_POINT.radius, z: X_POINT.height },
  innerTarget: [1.275, 1.43],
  outerTarget: [1.755, 1.5],
} as const;

export const KINK_CONTACT_PHI = 0.75;

export const FLOOR_LEVEL = FLOOR_Y;
export const OPEN_DISTANCE = HALF_TRAVEL_M;
