import { toRadians } from '@core/math';

export const WING_FULL_KT = 72;
export const CRUISE_DRAG_SHARE = 0.1;
export const MIN_SPLIT_TILT_DEG = 1;
export const FORCE_M_PER_WEIGHT = 4;

export interface PropellerPush {
  readonly up: number;
  readonly forward: number;
  readonly total: number;
}

export function wingShareAt(knots: number): number {
  return Math.min(1, (Math.max(knots, 0) / WING_FULL_KT) ** 2);
}

export function propellerPush(propUp: number, tiltDeg: number): PropellerPush {
  const tilt = toRadians(tiltDeg);
  const split = tiltDeg >= MIN_SPLIT_TILT_DEG ? propUp / Math.tan(tilt) : 0;
  const forward = Math.max(split, CRUISE_DRAG_SHARE * (1 - propUp));
  return { up: propUp, forward, total: Math.hypot(propUp, forward) };
}

export function thrustAlongAxis(propUp: number, tiltDeg: number): number {
  if (tiltDeg < MIN_SPLIT_TILT_DEG || propUp <= 0) return propellerPush(propUp, tiltDeg).total;
  return propUp / Math.sin(toRadians(tiltDeg));
}
