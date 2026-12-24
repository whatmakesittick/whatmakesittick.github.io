import { MOMENT_IDS } from '../ids';
import type { MomentId } from '../ids';
import { MOMENT_SPANS } from './phases';

export const SPEED_RANGE = { min: 0.1, max: 2, step: 0.05, default: 1 } as const;

export function rate(speed: number): number {
  return speed;
}

export function momentAt(phase: number): MomentId | undefined {
  return MOMENT_IDS.find((id) => {
    const { start, end } = MOMENT_SPANS[id];
    return phase >= start && phase < end;
  });
}
