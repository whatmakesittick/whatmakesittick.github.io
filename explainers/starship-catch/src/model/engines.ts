import { clamp } from '@core/math';
import type { VehicleId } from '../ids';
import { BOOSTER_STEPS } from './booster';
import {
  BOOSTER_ENGINES,
  ENGINE_RAMP_DOWN_S,
  ENGINE_RAMP_UP_S,
  LIT_THROTTLE,
  SHIP_SEA_LEVEL_ENGINES,
} from './constants';
import { SHIP_STEPS } from './ship';

export interface Burn {
  readonly on: number;
  readonly off: number;
}

const CENTRE_COUNT = 3;
const LANDING_COUNT = 13;
const KEPT_MIDDLE = [3, 8] as const;
const CATCH_TIME = 0;

function range(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index);
}

export const BOOSTER_ENGINE_SETS = {
  thirteen: range(LANDING_COUNT),
  five: [...range(CENTRE_COUNT), ...KEPT_MIDDLE],
  three: range(CENTRE_COUNT),
} as const;

function boosterBurn(index: number): Burn | null {
  if (index < CENTRE_COUNT) return { on: BOOSTER_STEPS.relight, off: CATCH_TIME };
  if ((KEPT_MIDDLE as readonly number[]).includes(index))
    return { on: BOOSTER_STEPS.relight, off: BOOSTER_STEPS.three };
  if (index < LANDING_COUNT) return { on: BOOSTER_STEPS.relight, off: BOOSTER_STEPS.five };
  return null;
}

const SHIP_OFF_TIMES = [CATCH_TIME, SHIP_STEPS.one, SHIP_STEPS.two] as const;

function shipBurn(index: number): Burn {
  return { on: SHIP_STEPS.burn, off: SHIP_OFF_TIMES[index] };
}

function throttle(burn: Burn | null, time: number): number {
  if (!burn) return 0;
  const rise = clamp((time - burn.on) / ENGINE_RAMP_UP_S, 0, 1);
  const fall = time < burn.off ? 1 : clamp(1 - (time - burn.off) / ENGINE_RAMP_DOWN_S, 0, 1);
  return rise * fall;
}

export const ENGINE_BURNS: Readonly<Record<VehicleId, readonly (Burn | null)[]>> = {
  booster: range(BOOSTER_ENGINES).map(boosterBurn),
  ship: range(SHIP_SEA_LEVEL_ENGINES).map(shipBurn),
};

function throttlesAt(vehicle: VehicleId, time: number): number[] {
  return ENGINE_BURNS[vehicle].map((burn) => throttle(burn, time));
}

export function boosterThrottlesAt(time: number): number[] {
  return throttlesAt('booster', time);
}

export function shipThrottlesAt(time: number): number[] {
  return throttlesAt('ship', time);
}

export function litCount(throttles: readonly number[]): number {
  return throttles.filter((value) => value >= LIT_THROTTLE).length;
}
