import { smoothstep, toRadians } from '@core/math';
import { SWAY_PERIOD_S } from './constants';
import { monotoneCubic } from './curve';
import type { Sample } from './curve';
import { integrateDescent, sideStepAngle, swayAt, thrustLean } from './descent';
import type { DescentProfile, SideStep } from './descent';
import { fromKmh } from './scale';

export const BOOSTER_SPEED_SAMPLES_KMH: readonly Sample[] = [
  [-118, 2874],
  [-58, 4367.5],
  [-48, 3434],
  [-38, 1997],
  [-28, 1299],
  [-26, 1206],
  [-23, 742.5],
  [-20, 248.5],
  [-13, 127],
  [-8, 48.5],
  [-3, 4.5],
  [0, 0],
];

export const BOOSTER_RUN = { start: -58, end: 10 } as const;
export const BOOSTER_STEPS = { relight: -26, five: -20, three: -15 } as const;
export const FALL_ANGLE = { max: toRadians(30), holdUntil: -46, zeroAt: -28 } as const;
export const BOOSTER_SIDE_STEP: SideStep = { max: toRadians(30), start: -15, end: -3 };

const speedCurve = monotoneCubic(BOOSTER_SPEED_SAMPLES_KMH);

export function boosterSpeedAt(time: number): number {
  if (time >= 0) return 0;
  return Math.max(0, fromKmh(speedCurve.valueAt(time)));
}

export function boosterDecelAt(time: number): number {
  if (time >= 0) return 0;
  return -fromKmh(speedCurve.slopeAt(time));
}

export function fallAngleAt(time: number): number {
  if (time >= FALL_ANGLE.zeroAt) return 0;
  return FALL_ANGLE.max * (1 - smoothstep(time, FALL_ANGLE.holdUntil, FALL_ANGLE.zeroAt));
}

export function boosterPathAngleAt(time: number): number {
  return fallAngleAt(time) + sideStepAngle(time, BOOSTER_SIDE_STEP);
}

export const BOOSTER_PROFILE: DescentProfile = {
  start: BOOSTER_RUN.start,
  speedAt: boosterSpeedAt,
  angleAt: boosterPathAngleAt,
};

export const BOOSTER_DESCENT = integrateDescent(BOOSTER_PROFILE);

export function boosterTiltAt(time: number): number {
  if (time >= 0) return swayAt(time, SWAY_PERIOD_S.booster);
  if (time < BOOSTER_STEPS.relight) return -fallAngleAt(time);
  return thrustLean(BOOSTER_PROFILE, time);
}
