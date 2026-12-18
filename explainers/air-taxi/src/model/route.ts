import { clamp, smoothstep } from '@core/math';
import { cumulativeIntegral } from './curve';
import {
  CRUISE_END_S,
  CRUISE_START_S,
  TOTAL_DISTANCE_M,
  cruiseBump,
  distanceAt,
  motionAt,
  timeLapseAt,
} from './motion';
import { DECK_VDX_M, DECK_VMR_M, METRES_PER_SECOND_PER_KNOT, ROUTE_WORLD_M } from './scale';

const CRUISE_TABLE_STEP_S = 0.01;
const CRUISE_LENGTH_S = CRUISE_END_S - CRUISE_START_S;
const SEARCH_STEPS = 40;

const DISTANCE_BEFORE_CRUISE = distanceAt(CRUISE_START_S);
const DISTANCE_AFTER_CRUISE = distanceAt(CRUISE_END_S);
const CRUISE_REAL_M = DISTANCE_AFTER_CRUISE - DISTANCE_BEFORE_CRUISE;

export const CRUISE_WORLD_LENGTH_M = ROUTE_WORLD_M - (TOTAL_DISTANCE_M - CRUISE_REAL_M);

const screenSpeed = (offset: number): number => {
  const phase = CRUISE_START_S + offset;
  return motionAt(phase).knots * METRES_PER_SECOND_PER_KNOT * timeLapseAt(phase);
};

const PLAIN = cumulativeIntegral(
  (offset) => {
    const phase = CRUISE_START_S + offset;
    return motionAt(phase).knots * METRES_PER_SECOND_PER_KNOT;
  },
  CRUISE_LENGTH_S,
  CRUISE_TABLE_STEP_S,
);

const BUMPED = cumulativeIntegral(
  (offset) => {
    const phase = CRUISE_START_S + offset;
    return motionAt(phase).knots * METRES_PER_SECOND_PER_KNOT * cruiseBump(phase);
  },
  CRUISE_LENGTH_S,
  CRUISE_TABLE_STEP_S,
);

export const WORLD_SPEED_PEAK = 1 + (CRUISE_WORLD_LENGTH_M - PLAIN.total) / BUMPED.total;

export function worldSpeedFactor(phase: number): number {
  if (phase <= CRUISE_START_S || phase >= CRUISE_END_S) return 1;
  return 1 + (WORLD_SPEED_PEAK - 1) * cruiseBump(phase);
}

export function worldX(phase: number): number {
  if (phase <= CRUISE_START_S) return distanceAt(phase);
  if (phase >= CRUISE_END_S) return distanceAt(phase) - CRUISE_REAL_M + CRUISE_WORLD_LENGTH_M;
  const offset = phase - CRUISE_START_S;
  return DISTANCE_BEFORE_CRUISE + PLAIN.at(offset) + (WORLD_SPEED_PEAK - 1) * BUMPED.at(offset);
}

export function screenSpeedAt(phase: number): number {
  if (phase <= CRUISE_START_S || phase >= CRUISE_END_S)
    return motionAt(phase).knots * METRES_PER_SECOND_PER_KNOT;
  return (screenSpeed(phase - CRUISE_START_S) / timeLapseAt(phase)) * worldSpeedFactor(phase);
}

export function worldAlong(realDistance: number): number {
  if (realDistance <= DISTANCE_BEFORE_CRUISE) return realDistance;
  if (realDistance >= DISTANCE_AFTER_CRUISE)
    return realDistance - CRUISE_REAL_M + CRUISE_WORLD_LENGTH_M;
  let low = CRUISE_START_S;
  let high = CRUISE_END_S;
  for (let i = 0; i < SEARCH_STEPS; i += 1) {
    const middle = (low + high) / 2;
    if (distanceAt(middle) < realDistance) low = middle;
    else high = middle;
  }
  return worldX((low + high) / 2);
}

export function deckAt(phase: number): number {
  const share = smoothstep(clamp((phase - CRUISE_START_S) / CRUISE_LENGTH_S, 0, 1));
  return DECK_VDX_M + (DECK_VMR_M - DECK_VDX_M) * share;
}
