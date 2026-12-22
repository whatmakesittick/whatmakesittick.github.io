import { FULL_TURN } from '@core/math';
import type { CentrePoint, PairPath, TrapOutcome } from '../ids';

export const STEPS_PER_LAP = 200;
export const HELD_LAPS = 12;
export const KINK_TWIST = 1;

const START: CentrePoint = { outward: 0.3, up: 0 };
const DRIFT_PER_LAP = 0.35;
const PUSH_PER_LAP = 0.6;
const SHORTED_TWIST = 0.1;
const KINK_GROWTH = 0.2;
const TWIST_STEPS = 200;

const cache = new Map<number, PairPath>();

function velocity({ outward, up }: CentrePoint, twist: number): CentrePoint {
  const winding = FULL_TURN * twist;
  const push = PUSH_PER_LAP * 2 * Math.abs(up) * Math.max(0, 1 - twist / SHORTED_TWIST);
  return { outward: push - winding * up, up: winding * outward + DRIFT_PER_LAP };
}

function moved(from: CentrePoint, by: CentrePoint, laps: number): CentrePoint {
  return { outward: from.outward + by.outward * laps, up: from.up + by.up * laps };
}

function advanced(centre: CentrePoint, twist: number): CentrePoint {
  const step = 1 / STEPS_PER_LAP;
  const middle = moved(centre, velocity(centre, twist), step / 2);
  return moved(centre, velocity(middle, twist), step);
}

function buckled({ outward, up }: CentrePoint, lap: number): CentrePoint {
  const shift = KINK_GROWTH * lap * lap;
  const angle = FULL_TURN * lap;
  return { outward: outward + shift * Math.cos(angle), up: up + shift * Math.sin(angle) };
}

function atWall({ outward, up }: CentrePoint): boolean {
  return Math.hypot(outward, up) >= 1;
}

function trace(twist: number): PairPath {
  const kinks = twist >= KINK_TWIST;
  const escaped: TrapOutcome = kinks ? 'kink' : 'lost';
  const centres: CentrePoint[] = [START];
  let centre = START;
  for (let step = 1; step <= HELD_LAPS * STEPS_PER_LAP; step += 1) {
    const lap = step / STEPS_PER_LAP;
    centre = advanced(centre, twist);
    const drawn = kinks ? buckled(centre, lap) : centre;
    centres.push(drawn);
    if (atWall(drawn)) return { outcome: escaped, laps: lap, centres };
  }
  return { outcome: 'held', laps: HELD_LAPS, centres };
}

export function followPair(twist: number): PairPath {
  const key = Math.round(twist * TWIST_STEPS);
  const known = cache.get(key);
  if (known) return known;
  const path = trace(key / TWIST_STEPS);
  cache.set(key, path);
  return path;
}
