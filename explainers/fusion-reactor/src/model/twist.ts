import type { TrapOutcome } from '../ids';
import { followPair } from './pairPath';

export const TWIST_AT_FULL_POWER = 1 / 3.4;
export const TWIST_SLIDER = { min: 0, max: 1, step: 0.01, atFullPower: 0.5 } as const;

const MAX_TWIST = 2;
const TWIST_EXPONENT =
  Math.log(TWIST_AT_FULL_POWER / MAX_TWIST) / Math.log(TWIST_SLIDER.atFullPower);

export function fieldTwist(slider: number): number {
  return MAX_TWIST * Math.pow(slider, TWIST_EXPONENT);
}

export function sliderForTwist(twist: number): number {
  return Math.pow(twist / MAX_TWIST, 1 / TWIST_EXPONENT);
}

export function trapOutcome(twist: number): TrapOutcome {
  return followPair(twist).outcome;
}
