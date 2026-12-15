import { FULL_TURN, clamp, smoothstep } from '@core/math';
import type { MotorsChoice } from '../../../../ids';
import {
  CYCLE_SECONDS,
  MOTOR_STOP_S,
  SPIN_DOWN_S,
  SPIN_SIGNS,
  STOPPED_MOTOR,
  flightAt,
} from '../../../../model';

export interface SpinMoment {
  phase: number;
  riderKg: number;
  motors: MotorsChoice;
}

export const SLOW_REV_S = 4;
export const GHOST_REV_S = 3;
const DENSE_REV_S = 40;
const SPREAD_GAIN = 3;
const SPREAD_LIMIT = 0.4;
const LOAD = { base: 0.55, gain: 3, min: 0.12 };
const SIMPSON_STEPS = 16;
const STOP_ANCHOR_S = MOTOR_STOP_S + SPIN_DOWN_S;

export function turnSign(index: number): number {
  return -SPIN_SIGNS[index];
}

export function bladeLead(index: number): number {
  return -turnSign(index);
}

function anchorOf(index: number, moment: SpinMoment): number {
  if (moment.motors === 'oneOut' && index === STOPPED_MOTOR && moment.phase >= MOTOR_STOP_S)
    return STOP_ANCHOR_S;
  return moment.phase < CYCLE_SECONDS / 2 ? 0 : CYCLE_SECONDS;
}

export function revolutionsBetween(
  indices: readonly number[],
  from: number,
  to: number,
  moment: SpinMoment,
): number[] {
  const step = (to - from) / SIMPSON_STEPS;
  const totals = indices.map(() => 0);
  if (step === 0) return totals;
  for (let sample = 0; sample <= SIMPSON_STEPS; sample += 1) {
    const weight = sample === 0 || sample === SIMPSON_STEPS ? 1 : sample % 2 === 1 ? 4 : 2;
    const rates = flightAt(from + sample * step, moment.riderKg, moment.motors).propRevPerSecond;
    indices.forEach((index, slot) => (totals[slot] += weight * rates[index]));
  }
  return totals.map((total) => (total * step) / 3);
}

export function crispAngles(
  indices: readonly number[],
  rest: readonly number[],
  moment: SpinMoment,
): Map<number, number> {
  const angles = new Map<number, number>();
  const byAnchor = new Map<number, number[]>();
  indices.forEach((index) => {
    const anchor = anchorOf(index, moment);
    if (anchor === STOP_ANCHOR_S && moment.phase >= anchor) angles.set(index, rest[index]);
    else byAnchor.set(anchor, [...(byAnchor.get(anchor) ?? []), index]);
  });
  byAnchor.forEach((group, anchor) => {
    const turns = revolutionsBetween(group, anchor, moment.phase, moment);
    group.forEach((index, slot) =>
      angles.set(index, rest[index] + turnSign(index) * FULL_TURN * turns[slot]),
    );
  });
  return angles;
}

export function meanSpinning(
  values: readonly number[],
  revs: readonly number[],
  stopped: number | null,
): number {
  const spinning = values.filter((_, index) => index !== stopped && revs[index] >= SLOW_REV_S);
  return spinning.length === 0
    ? 0
    : spinning.reduce((sum, value) => sum + value, 0) / spinning.length;
}

export function spread(value: number, mean: number): number {
  if (mean <= 0) return 1;
  return clamp(1 + SPREAD_GAIN * (value / mean - 1), 1 - SPREAD_LIMIT, 1 + SPREAD_LIMIT);
}

export function ghostRate(rev: number, mean: number, stopped: boolean): number {
  return Math.min(rev, GHOST_REV_S) * (stopped ? 1 : spread(rev, mean));
}

export function discDensity(rev: number, mean: number, stopped: boolean): number {
  return smoothstep(rev, SLOW_REV_S, DENSE_REV_S) * (stopped ? 1 : spread(rev, mean));
}

export function tipLoad(thrust: number, mean: number): number {
  if (thrust <= 0 || mean <= 0) return 0;
  return clamp(LOAD.base + LOAD.gain * (thrust / mean - 1), LOAD.min, 1);
}
