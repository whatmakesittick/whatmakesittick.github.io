import { lerp, smoothstep, toRadians } from '@core/math';
import { SWAY_PERIOD_S } from './constants';
import { integrateDescent, sideStepAngle, swayAt, thrustLean } from './descent';
import type { DescentProfile, SideStep } from './descent';
import { fromKmh } from './scale';

export const SHIP_RUN = { start: -30, end: 8 } as const;
export const SHIP_STEPS = {
  burn: -18,
  flipStart: -17,
  upright: -12,
  settled: -10,
  two: -8,
  one: -1,
} as const;
export const SHIP_FLOP_KMH = 338;
export const SHIP_FLIP_END_KMH = 67;
export const ARRIVAL_EXPONENT = 1.5;
export const FLIP_OVERSHOOT = toRadians(6);
export const SHIP_SIDE_STEP: SideStep = { max: toRadians(40), start: -12, end: -2 };

const FLOP_SPEED = fromKmh(SHIP_FLOP_KMH);
const FLIP_END_SPEED = fromKmh(SHIP_FLIP_END_KMH);
const BELLY_DOWN = -Math.PI / 2;

export function shipSpeedAt(time: number): number {
  if (time >= 0) return 0;
  if (time <= SHIP_STEPS.burn) return FLOP_SPEED;
  if (time <= SHIP_STEPS.settled) {
    const share = (time - SHIP_STEPS.burn) / (SHIP_STEPS.settled - SHIP_STEPS.burn);
    return lerp(FLOP_SPEED, FLIP_END_SPEED, share);
  }
  return FLIP_END_SPEED * (time / SHIP_STEPS.settled) ** ARRIVAL_EXPONENT;
}

export function shipDecelAt(time: number): number {
  if (time >= 0 || time <= SHIP_STEPS.burn) return 0;
  if (time <= SHIP_STEPS.settled)
    return (FLOP_SPEED - FLIP_END_SPEED) / (SHIP_STEPS.settled - SHIP_STEPS.burn);
  const share = time / SHIP_STEPS.settled;
  return (
    (FLIP_END_SPEED * ARRIVAL_EXPONENT * share ** (ARRIVAL_EXPONENT - 1)) / -SHIP_STEPS.settled
  );
}

export const SHIP_PROFILE: DescentProfile = {
  start: SHIP_RUN.start,
  speedAt: shipSpeedAt,
  angleAt: (time) => sideStepAngle(time, SHIP_SIDE_STEP),
};

export const SHIP_DESCENT = integrateDescent(SHIP_PROFILE);

export function flapsAt(time: number): number {
  return smoothstep(time, SHIP_STEPS.flipStart, SHIP_STEPS.upright);
}

function flipTiltAt(time: number): number {
  if (time <= SHIP_STEPS.flipStart) return BELLY_DOWN;
  if (time <= SHIP_STEPS.upright)
    return lerp(
      BELLY_DOWN,
      FLIP_OVERSHOOT,
      smoothstep(time, SHIP_STEPS.flipStart, SHIP_STEPS.upright),
    );
  return FLIP_OVERSHOOT * (1 - smoothstep(time, SHIP_STEPS.upright, SHIP_STEPS.settled));
}

export function shipTiltAt(time: number): number {
  if (time >= 0) return swayAt(time, SWAY_PERIOD_S.ship);
  if (time <= SHIP_STEPS.upright) return flipTiltAt(time);
  return flipTiltAt(time) + thrustLean(SHIP_PROFILE, time);
}
