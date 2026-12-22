import { FULL_TURN, lerp, toRadians } from '@core/math';
import type { Point } from '../ids';

export type Span = readonly [from: number, to: number];

export interface RingCoil {
  readonly radius: Span;
  readonly height: Span;
}

export const PLASMA = {
  majorRadius: 1.85,
  minorRadius: 0.57,
  elongation: 1.97,
  coreElongation: 1.6,
  triangularity: 0.54,
} as const;

export const X_POINT = { radius: 1.5, height: 1.1 } as const;

export const MAGNET_COUNT = 18;
export const MAGNETS_PER_HALF = MAGNET_COUNT / 2;

const MAGNET_SPACING_DEG = 20;
const FIRST_MAGNET_DEG = 10;

export const MAGNET = {
  innerLeg: [0.735, 1.055],
  outerLeg: [3.4, 3.73],
  straightHeight: 1.25,
  crownRadius: 1.7,
  crownHeight: [1.84, 2.16],
  thickness: 0.26,
} as const satisfies Record<string, Span | number>;

export const SOLENOID = {
  radius: [0.4, 0.67],
  spans: [
    [0.05, 0.88],
    [0.98, 1.39],
    [1.49, 1.91],
  ],
} as const;

export const RING_COILS: readonly RingCoil[] = [
  { radius: [0.73, 1.06], height: [2.08, 2.52] },
  { radius: [1.4, 1.9], height: [2.23, 2.55] },
  { radius: [2.44, 2.86], height: [2.09, 2.37] },
  { radius: [3.56, 3.94], height: [1.11, 1.49] },
];

export const DIVERTOR_COILS: readonly RingCoil[] = [
  { radius: [1.99, 2.15], height: [1.37, 1.52] },
  { radius: [1.99, 2.15], height: [1.19, 1.34] },
];

export const VESSEL = {
  innerRadius: 1.17,
  outerRadius: 2.73,
  halfHeight: 1.72,
  innerWall: 0.07,
} as const;

export const WALL_RADIUS: Span = [1.27, 2.43];

export const CRYOSTAT = { radius: 4.7, footRadius: 3.65 } as const;

export const FLOOR_Y = -3.1;

export const PERSON = { height: 1.75, position: [-4.2, FLOOR_Y, 4.2] } as const;

export const HALF_TRAVEL_M = 2.45;

export const NEAR_MAGNET_ANGLES: readonly number[] = Array.from(
  { length: MAGNETS_PER_HALF },
  (_, index) => toRadians(FIRST_MAGNET_DEG + index * MAGNET_SPACING_DEG),
);

export function cylinderPoint(radius: number, y: number, phi: number): Point {
  return [radius * Math.sin(phi), y, radius * Math.cos(phi)];
}

export interface SectionPoint {
  radius: number;
  y: number;
}

export function sectionPoint(rho: number, theta: number): SectionPoint {
  const { majorRadius, minorRadius, elongation, coreElongation, triangularity } = PLASMA;
  const tilt = Math.asin(triangularity * Math.min(rho, 1)) * Math.sin(theta);
  const reach = minorRadius * rho;
  return {
    radius: majorRadius + reach * Math.cos(theta + tilt),
    y: lerp(coreElongation, elongation, Math.min(rho, 1)) * reach * Math.sin(theta),
  };
}

export function ringPoint(rho: number, theta: number, phi: number): Point {
  const { radius, y } = sectionPoint(rho, theta);
  return cylinderPoint(radius, y, phi);
}

export function toroidalAngle([x, , z]: Point): number {
  return (Math.atan2(x, z) + FULL_TURN) % FULL_TURN;
}

export function axisDistance([x, , z]: Point): number {
  return Math.hypot(x, z);
}
