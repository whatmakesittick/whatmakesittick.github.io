import type { Run, ThrustReading } from '../ids';
import { climbAt } from './climb';
import { cumulative, line, pchip } from './curve';
import type { Node, Row } from './curve';
import { MOMENTS } from './moments';
import { BOOSTER } from './scale';

const BOOSTER_KN: readonly Row[] = [
  [0, 16_014],
  [25, 16_000],
  [68, 12_455],
  [88, 14_679],
  [96, 14_000],
  [110, 8600],
  [120, 2900],
  [126, 500],
  [129, 0],
];
export const BOOSTER_PEAK_KN = 16_014;
const BOOSTER_AIR_KN = 1335;

const ENGINE_COUNT = 4;
const ENGINE_KN = 2279;
const ENGINE_AIR_KN = 420;
const AIR_SCALE_KM = 7.5;

export const FULL_FLOW = 2.055;
const FLOW: readonly Node[] = [
  [0, FULL_FLOW],
  [122, FULL_FLOW],
  [123, 1.602],
  [131, 1.602],
  [132, FULL_FLOW],
  [421, FULL_FLOW],
  [476, 1.52],
  [476.01, 1.263],
  [482, 1.263],
];

export const CORE_BURN_T = 968.5;
const FLOW_SAMPLES = 1928;
const IMPULSE_SAMPLES = 258;

const boosterKn = pchip(BOOSTER_KN);
const impulse = cumulative(boosterKn, MOMENTS.liftoff, MOMENTS.boosters, IMPULSE_SAMPLES);
const flow = line(FLOW);
const drunk = cumulative(flow, MOMENTS.liftoff, MOMENTS.cutoff, FLOW_SAMPLES);

export function airShare(heightKm: number): number {
  return Math.exp(-heightKm / AIR_SCALE_KM);
}

export function boosterLeft(seconds: number): number {
  return 1 - impulse(seconds) / impulse(MOMENTS.boosters);
}

export function boosterThrottle(seconds: number): number {
  const burning = seconds >= MOMENTS.liftoff && seconds < MOMENTS.boosters;
  return burning ? boosterKn(seconds) / BOOSTER_PEAK_KN : 0;
}

export function hollowRadius(seconds: number): number {
  const { propellantRadius: outer, hollowRadius: inner } = BOOSTER;
  return Math.sqrt(outer ** 2 - boosterLeft(seconds) * (outer ** 2 - inner ** 2));
}

export function coreFlow(seconds: number): number {
  return seconds < MOMENTS.liftoff || seconds > MOMENTS.cutoff ? 0 : flow(seconds);
}

export function coreBurnt(seconds: number): number {
  return (CORE_BURN_T * drunk(seconds)) / drunk(MOMENTS.cutoff);
}

export function thrustReading(seconds: number, run: Run): ThrustReading {
  const air = airShare(climbAt(seconds, run.kind === 'kept').heightKm);
  const pair = 2 * (boosterThrottle(seconds) * BOOSTER_PEAK_KN - BOOSTER_AIR_KN * air);
  const boostersKn = boosterThrottle(seconds) > 0 ? Math.max(0, pair) : 0;
  const throttle = coreFlow(seconds) / FULL_FLOW;
  const coreKn = ENGINE_COUNT * (ENGINE_KN - ENGINE_AIR_KN * air) * throttle;
  const total = boostersKn + coreKn;
  return { boostersKn, coreKn, share: total === 0 ? 0 : boostersKn / total };
}
