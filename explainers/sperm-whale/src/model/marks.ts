import { depthAt } from './profile';
import { deepestSeconds } from './moments';
import { PHASE_SECONDS, unitsAtSeconds } from './timeMap';

export const DEPTH_MARK_IDS = ['freediver', 'tower', 'deepest'] as const;

export type DepthMarkId = (typeof DEPTH_MARK_IDS)[number];

export const FREEDIVER_DEPTH_M = 253;
export const TOWER_DEPTH_M = 828;

const SEARCH_STEP_S = 1;
const BISECTION_ROUNDS = 24;

export function depthMarkM(id: DepthMarkId): number {
  if (id === 'freediver') return FREEDIVER_DEPTH_M;
  if (id === 'tower') return TOWER_DEPTH_M;
  return depthAt(deepestSeconds());
}

function firstSecondAtOrBelow(depthM: number): number {
  const end = deepestSeconds();
  for (let seconds = PHASE_SECONDS.descend.start; seconds < end; seconds += SEARCH_STEP_S) {
    if (depthAt(seconds) >= depthM) return seconds;
  }
  return end;
}

export function secondsAtDepth(depthM: number): number {
  const found = firstSecondAtOrBelow(depthM);
  let low = Math.max(PHASE_SECONDS.descend.start, found - SEARCH_STEP_S);
  let high = found;
  for (let round = 0; round < BISECTION_ROUNDS; round += 1) {
    const middle = (low + high) / 2;
    if (depthAt(middle) >= depthM) high = middle;
    else low = middle;
  }
  return high;
}

export function unitsAtDepth(depthM: number): number {
  return unitsAtSeconds(secondsAtDepth(depthM));
}
