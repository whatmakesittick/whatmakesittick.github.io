import { clamp } from '@core/math';
import type { BurstOutcome } from '../ids';
import { MM_PER_M, TRAVEL_AFTER, TRAVEL_IN_TUBE } from './geometry';
import { GRAVITY } from './starMotion';

export const LAUNCH_SPEED = 88;
export const FALL_SPEED = 53.16;
export const FUSE = { min: 2, max: 9, step: 0.1, default: 5.5 } as const;
export const NEAR_TOP_SPEED = 10;

const TRAVEL_IN_TUBE_M = TRAVEL_IN_TUBE / MM_PER_M;
const TRAVEL_AFTER_M = TRAVEL_AFTER / MM_PER_M;
const TURN_RATE = GRAVITY / FALL_SPEED;
const HEIGHT_SCALE = FALL_SPEED ** 2 / GRAVITY;

export const TUBE_EXIT_AT = (2 * TRAVEL_IN_TUBE_M) / LAUNCH_SPEED;
export const TUBE_CLEAR_AT = TUBE_EXIT_AT + TRAVEL_AFTER_M / LAUNCH_SPEED;
export const TOP_AT = TUBE_EXIT_AT + Math.atan(LAUNCH_SPEED / FALL_SPEED) / TURN_RATE;
export const TOP_HEIGHT = (HEIGHT_SCALE / 2) * Math.log(1 + (LAUNCH_SPEED / FALL_SPEED) ** 2);

export function tubeTravel(seconds: number): number {
  const pushed = clamp(seconds, 0, TUBE_EXIT_AT);
  const coasting = clamp(seconds, TUBE_EXIT_AT, TUBE_CLEAR_AT) - TUBE_EXIT_AT;
  const share = (pushed / TUBE_EXIT_AT) ** 2;
  return (share * TRAVEL_IN_TUBE_M + coasting * LAUNCH_SPEED) * MM_PER_M;
}

export function heightAt(seconds: number): number {
  if (seconds <= TUBE_EXIT_AT) return 0;
  const turn = (seconds - TOP_AT) * TURN_RATE;
  const below = turn < 0 ? -Math.log(Math.cos(turn)) : Math.log(Math.cosh(turn));
  return TOP_HEIGHT - HEIGHT_SCALE * below;
}

export function climbSpeedAt(seconds: number): number {
  if (seconds <= TUBE_EXIT_AT) return (LAUNCH_SPEED * Math.max(seconds, 0)) / TUBE_EXIT_AT;
  const turn = (seconds - TOP_AT) * TURN_RATE;
  return -FALL_SPEED * (turn < 0 ? Math.tan(turn) : Math.tanh(turn));
}

export function burstOutcome(fuse: number): BurstOutcome {
  const speed = climbSpeedAt(fuse);
  if (Math.abs(speed) <= NEAR_TOP_SPEED) return 'near';
  return speed > 0 ? 'early' : 'late';
}
