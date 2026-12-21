import type { FitReading, GripId, GripReading } from '../ids';
import { PART } from './layout';
import { FIT_KEYS } from './phases';
import { GRAVITY } from './scale';

export const PART_WEIGHT_N = PART.massKg * GRAVITY;
export const FRICTION = 0.6;
export const GRIP_FACES = 2;
export const HOLD_NEED_N = PART_WEIGHT_N / (GRIP_FACES * FRICTION);
export const LIFT_ACCEL = 3;
export const LIFT_SECONDS = 1;
export const GRIP_MARGINS: Readonly<Record<GripId, number>> = { light: 1.1, right: 1.5 };
export const GRIP_SQUEEZE_N: Readonly<Record<GripId, number>> = {
  light: GRIP_MARGINS.light * HOLD_NEED_N,
  right: GRIP_MARGINS.right * HOLD_NEED_N,
};

const LIFT_END = FIT_KEYS.reachStart + LIFT_SECONDS;

function isHeld({ place }: FitReading): boolean {
  return place === 'hand' || place === 'path';
}

function fingersStillClosed({ place }: FitReading, seconds: number): boolean {
  return place === 'fitted' && seconds < FIT_KEYS.fingersOpen;
}

function isGripped(seconds: number, fit: FitReading): boolean {
  return isHeld(fit) || fingersStillClosed(fit, seconds);
}

export function liftAccelAt(seconds: number): number {
  if (seconds <= FIT_KEYS.reachStart || seconds >= LIFT_END) return 0;
  return LIFT_ACCEL * Math.sin((Math.PI * (seconds - FIT_KEYS.reachStart)) / LIFT_SECONDS);
}

export function gripNeedAt(seconds: number): number {
  return HOLD_NEED_N * (1 + liftAccelAt(seconds) / GRAVITY);
}

export function gripAt(seconds: number, grip: GripId, fit: FitReading): GripReading {
  if (!isGripped(seconds, fit))
    return { holding: false, squeeze: 0, need: 0, slipping: false, partWeight: PART_WEIGHT_N };
  const squeeze = GRIP_SQUEEZE_N[grip];
  const need = gripNeedAt(seconds);
  return { holding: true, squeeze, need, slipping: squeeze < need, partWeight: PART_WEIGHT_N };
}
