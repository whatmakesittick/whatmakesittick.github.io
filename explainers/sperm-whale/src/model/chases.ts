import { smoothstep, toRadians } from '@core/math';
import type { ChaseReading } from '../ids';
import { BUZZ_START_RANGE_M } from './physics';
import { HUNT_S, PHASE_SECONDS } from './timeMap';

export const CHASE_COUNT = 18;
export const APPROACH_S = 30;
export const APPROACH_START_RANGE_M = 45;
export const FIRST_BUZZ_OFFSET_S = 30;
export const LAST_BUZZ_MARGIN_S = 40;
export const BUZZ_MIN_S = 6;
export const BUZZ_MAX_S = 12;
export const RECOVER_S = 10;
export const BURST_LEAD_S = 12;
export const ROLL_RISE_S = 3;
export const PRESENCE_FADE_S = 4;
export const CAPTURE_FADE_S = 1.5;
export const CHASE_ROLL_DEG = 110;
export const HUNT_ROLL_DEG = 10;

const HUNT_START_S = PHASE_SECONDS.hunt.start;
const SPACING_S =
  (HUNT_S - FIRST_BUZZ_OFFSET_S - LAST_BUZZ_MARGIN_S - BUZZ_MAX_S) / (CHASE_COUNT - 1);
const GOLDEN = 0.618;

export interface ChaseSchedule {
  index: number;
  approachStartS: number;
  buzzStartS: number;
  captureS: number;
}

function fraction(value: number): number {
  return value - Math.floor(value);
}

export function buzzLengthS(index: number): number {
  return BUZZ_MIN_S + (BUZZ_MAX_S - BUZZ_MIN_S) * fraction((index + 1) * GOLDEN);
}

export const CHASES: readonly ChaseSchedule[] = Array.from({ length: CHASE_COUNT }, (_, index) => {
  const buzzStartS = HUNT_START_S + FIRST_BUZZ_OFFSET_S + index * SPACING_S;
  return {
    index,
    approachStartS: buzzStartS - APPROACH_S,
    buzzStartS,
    captureS: buzzStartS + buzzLengthS(index),
  };
});

export function squidBearing(index: number): { azimuthRad: number; elevationRad: number } {
  const side = index % 2 === 0 ? -1 : 1;
  return {
    azimuthRad: side * toRadians(6 + ((index * 7) % 12)),
    elevationRad: toRadians(-8 + ((index * 5) % 11)),
  };
}

function easeTo(from: number, to: number, share: number): number {
  return from + (to - from) * smoothstep(share);
}

export function buzzDistanceM(chase: ChaseSchedule, seconds: number): number {
  const progress = (seconds - chase.buzzStartS) / (chase.captureS - chase.buzzStartS);
  return easeTo(BUZZ_START_RANGE_M, 0, progress);
}

export function chaseAt(seconds: number): ChaseReading | null {
  const chase = CHASES.find(
    (item) => seconds >= item.approachStartS && seconds < item.captureS + CAPTURE_FADE_S,
  );
  if (!chase) return null;
  const bearing = squidBearing(chase.index);
  const base = { index: chase.index, ...bearing };
  if (seconds < chase.buzzStartS) {
    const elapsed = seconds - chase.approachStartS;
    return {
      ...base,
      stage: 'approach',
      presence: smoothstep(elapsed, 0, PRESENCE_FADE_S),
      distanceM: easeTo(APPROACH_START_RANGE_M, BUZZ_START_RANGE_M, elapsed / APPROACH_S),
      buzzProgress: 0,
    };
  }
  if (seconds < chase.captureS) {
    const progress = (seconds - chase.buzzStartS) / (chase.captureS - chase.buzzStartS);
    return {
      ...base,
      stage: 'buzz',
      presence: 1,
      distanceM: buzzDistanceM(chase, seconds),
      buzzProgress: progress,
    };
  }
  return {
    ...base,
    stage: 'recover',
    presence: 1 - smoothstep(seconds - chase.captureS, 0, CAPTURE_FADE_S),
    distanceM: 0,
    buzzProgress: 1,
  };
}

export function inBuzz(seconds: number): boolean {
  return CHASES.some((chase) => seconds >= chase.buzzStartS && seconds < chase.captureS);
}

export function burstAt(seconds: number): number {
  const chase = CHASES.find(
    (item) => seconds >= item.buzzStartS - BURST_LEAD_S && seconds < item.captureS + RECOVER_S,
  );
  if (!chase) return 0;
  const rise = smoothstep(seconds, chase.buzzStartS - BURST_LEAD_S, chase.buzzStartS);
  const fall = smoothstep(seconds, chase.captureS, chase.captureS + RECOVER_S);
  return rise * (1 - fall);
}

export function chaseRollShare(seconds: number): number {
  const chase = CHASES.find(
    (item) => seconds >= item.buzzStartS && seconds < item.captureS + RECOVER_S,
  );
  if (!chase) return 0;
  const rise = smoothstep(seconds, chase.buzzStartS, chase.buzzStartS + ROLL_RISE_S);
  const fall = smoothstep(seconds, chase.captureS, chase.captureS + RECOVER_S);
  return rise * (1 - fall);
}
