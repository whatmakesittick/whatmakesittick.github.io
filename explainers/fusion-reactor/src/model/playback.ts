import type { EndingId, MomentId } from '../ids';
import { DISRUPTION_MOMENT_IDS, MOMENT_IDS } from '../ids';
import { MOMENTS, realTimeRate } from './phases';

export const SPEED_RANGE = { min: 0.1, max: 2, step: 0.05, default: 1 } as const;

const MOMENT_TOLERANCE = 0.05;
const ROUNDING_SLACK = 1e-9;
const MS_PER_SECOND = 1000;

export function rate(speed: number): number {
  return speed;
}

export function realMillisecondsPerSecond(phase: number, ending: EndingId, speed: number): number {
  return realTimeRate(phase, ending) * rate(speed) * MS_PER_SECOND;
}

export function isDisruptionMoment(moment: MomentId): boolean {
  return (DISRUPTION_MOMENT_IDS as readonly MomentId[]).includes(moment);
}

export function momentAt(phase: number, ending: EndingId): MomentId | undefined {
  return MOMENT_IDS.find(
    (moment) =>
      Math.abs(MOMENTS[moment] - phase) <= MOMENT_TOLERANCE + ROUNDING_SLACK &&
      (ending === 'disruption' || !isDisruptionMoment(moment)),
  );
}
