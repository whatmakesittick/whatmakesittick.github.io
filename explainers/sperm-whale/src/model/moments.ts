import type { MomentId } from '../ids';
import { CHASES } from './chases';
import { FIRST_BLOW_REL_S, FLUKE_UP_AFTER_START_S } from './dive';
import { depthAt } from './profile';
import { FIRST_CLICK_S, LAST_CLICK_S } from './sound';
import { CYCLE_S, HUNT_S, PHASE_SECONDS, unitsAtSeconds } from './timeMap';

const DEEPEST_SEARCH_STEP_S = 1;

export function deepestSeconds(): number {
  const { start } = PHASE_SECONDS.hunt;
  let best = start;
  for (let step = 0; step <= HUNT_S / DEEPEST_SEARCH_STEP_S; step += 1) {
    const seconds = start + step * DEEPEST_SEARCH_STEP_S;
    if (depthAt(seconds) > depthAt(best)) best = seconds;
  }
  return best;
}

export const MOMENT_SECONDS: Readonly<Record<MomentId, number>> = {
  flukeUp: PHASE_SECONDS.descend.start + FLUKE_UP_AFTER_START_S,
  firstClick: FIRST_CLICK_S,
  firstBuzz: CHASES[0].buzzStartS,
  deepest: deepestSeconds(),
  lastClick: LAST_CLICK_S,
  firstBlow: CYCLE_S + FIRST_BLOW_REL_S,
};

export const MOMENTS: Readonly<Record<MomentId, number>> = Object.fromEntries(
  Object.entries(MOMENT_SECONDS).map(([id, seconds]) => [id, Math.round(unitsAtSeconds(seconds))]),
) as Record<MomentId, number>;
