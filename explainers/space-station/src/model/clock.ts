import type { ClockKind, ClockReading } from '../ids';
import { interpolateKnots } from './knots';
import type { Knot } from './knots';
import { CYCLE_UNITS, PUMP_STOPS } from './phases';

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const COUNT_MINUTES_BELOW = 2 * MINUTES_PER_HOUR;
const COUNT_HOURS_BELOW = 2 * MINUTES_PER_DAY;

export interface WalkSpan {
  readonly start: number;
  readonly end: number;
}

export const WALKS: readonly WalkSpan[] = [
  { start: 75, end: 92 },
  { start: 95, end: 113 },
];

const CLOCK_KNOTS: readonly Knot[] = [
  [PUMP_STOPS, 0],
  [51, 10],
  [55, 120],
  [60, 240],
  [66, 720],
  [70, 3 * MINUTES_PER_DAY],
  [75, 10 * MINUTES_PER_DAY],
  [92, 10 * MINUTES_PER_DAY + 328],
  [95, 13 * MINUTES_PER_DAY],
  [113, 13 * MINUTES_PER_DAY + 450],
  [115, 13 * MINUTES_PER_DAY + 540],
  [CYCLE_UNITS, 14 * MINUTES_PER_DAY],
];

function clockKind(phase: number, minutes: number, isOutside: boolean): ClockKind {
  if (phase < PUMP_STOPS) return 'before';
  if (isOutside) return 'walk';
  if (minutes < COUNT_MINUTES_BELOW) return 'minutes';
  return minutes < COUNT_HOURS_BELOW ? 'hours' : 'day';
}

export function repairClock(phase: number): ClockReading {
  const minutes = interpolateKnots(CLOCK_KNOTS, phase);
  const walk = WALKS.find(({ start, end }) => phase >= start && phase < end);
  return {
    kind: clockKind(phase, minutes, walk !== undefined),
    minutes,
    day: Math.floor(minutes / MINUTES_PER_DAY),
    outside: walk ? minutes - interpolateKnots(CLOCK_KNOTS, walk.start) : 0,
  };
}
