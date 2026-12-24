import { MOMENT_IDS } from '../ids';
import type { MomentId } from '../ids';
import { MOMENTS, realTimeRate } from './phases';
import type { Timing } from './phases';

export const SPEED_RANGE = { min: 0.1, max: 2, step: 0.05, default: 1 } as const;

const MOMENT_TOLERANCE = 0.05;
const ROUNDING_SLACK = 1e-9;
const MS_PER_SECOND = 1000;

export function rate(speed: number): number {
  return speed;
}

export function realMillisecondsPerSecond(
  phase: number,
  timing: Timing,
  speed: number,
): number | null {
  const realSeconds = realTimeRate(phase, timing);
  return realSeconds === null ? null : realSeconds * rate(speed) * MS_PER_SECOND;
}

export function momentAt(phase: number, moments = MOMENTS): MomentId | undefined {
  return MOMENT_IDS.find(
    (moment) => Math.abs(moments[moment] - phase) <= MOMENT_TOLERANCE + ROUNDING_SLACK,
  );
}
