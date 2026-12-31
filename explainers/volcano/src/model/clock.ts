import { clamp } from '@core/math';
import type { MomentId, PhaseId, PresetId, TimedWatchId } from '../ids';
import { inverse, valueAt } from './tables';
import type { Knots } from './tables';

export const CYCLE = 100;
export const MINUTES_PER_DAY = 1440;
export const START_UTC_MS = Date.UTC(2026, 1, 15, 23, 50);
export const HAWAII_OFFSET_MINUTES = -600;

const MINUTE_MS = 60_000;
const START_AFTER_MIDNIGHT = (START_UTC_MS / MINUTE_MS + HAWAII_OFFSET_MINUTES) % MINUTES_PER_DAY;

export type Span = readonly [from: number, to: number];

export const PHASE_SPANS: Readonly<Record<PhaseId, Span>> = {
  refill: [0, 32],
  overflow: [32, 48],
  fountain: [48, 88],
  stop: [88, CYCLE],
};

export const SPEED_RANGE = { min: 0.25, max: 3, step: 0.25, default: 1 } as const;
export const SCRUBBER = { step: 0.1, fine: 0.5, coarse: 5 } as const;

export const PAUSE_DAYS = 22;
export const PAUSE_START = -31_341;

const THREE_IN_THE_MORNING = 790;

const CLOCK_KNOTS: Knots = [
  [0, PAUSE_START],
  [32, -1485],
  [33, -1483],
  [33.8, -1277],
  [36, -1257],
  [36.8, -1200],
  [38.6, -1182],
  [40.6, -604],
  [42, -580],
  [42.6, -480],
  [44, -370],
  [44.6, -105],
  [46, -84],
  [46.5, -44],
  [48, 0],
  [55, 70],
  [62, 150],
  [70, 250],
  [78, 370],
  [88, 583],
  [94, 589],
  [96, 609],
  [99.5, THREE_IN_THE_MORNING],
  [CYCLE, THREE_IN_THE_MORNING + 0.5],
];

const UNIT_KNOTS = inverse(CLOCK_KNOTS);

const MORNING = -1970;
const LIGHT_KNOTS: Knots = [
  [0, MORNING],
  [3, MORNING + 30],
  [6, MORNING + 105],
  [9, MORNING + 210],
  [14, -1485],
];

export const MOMENTS: Readonly<Record<MomentId, number>> = {
  firstOverflow: -1485,
  secondOverflow: -1269,
  start: 0,
  northTop: 64,
  peak: 70,
  southTop: 121,
  channelTurns: 150,
  sunset: 270,
  dusk: 280,
  collapse: 585,
  out: 588,
};

export interface Watch {
  readonly span: Span;
  readonly from: number;
  readonly still: number;
}

export const WATCHES: Readonly<Record<TimedWatchId, Watch>> = {
  overflow: { span: [32.8, 50], from: 33.9, still: 35.2 },
  stop: { span: [86.5, 97], from: 86.8, still: 90 },
};

export function rate(speed: number): number {
  return speed;
}

export function minutesAt(unit: number): number {
  return valueAt(CLOCK_KNOTS, unit);
}

export function unitAt(minutes: number): number {
  return valueAt(UNIT_KNOTS, minutes);
}

export function unitOf(moment: MomentId): number {
  return unitAt(MOMENTS[moment]);
}

export const RIDE_FROM = 67;

export const REST_UNITS: Readonly<Record<PresetId, number>> = {
  reservoir: unitOf('dusk'),
  gas: unitOf('peak'),
  height: unitOf('southTop'),
  fallout: unitOf('peak'),
  forecast: WATCHES.stop.still,
  others: unitOf('dusk'),
};

export function lightMinutesAt(unit: number): number {
  return unit < PHASE_SPANS.overflow[0] ? valueAt(LIGHT_KNOTS, unit) : minutesAt(unit);
}

export function isWithin([from, to]: Span, unit: number): boolean {
  return unit >= from && unit < to;
}

export function phaseAt(unit: number): PhaseId {
  if (unit < PHASE_SPANS.overflow[0]) return 'refill';
  if (unit < PHASE_SPANS.fountain[0]) return 'overflow';
  return unit < PHASE_SPANS.stop[0] ? 'fountain' : 'stop';
}

export function isFountaining(unit: number): boolean {
  return isWithin(PHASE_SPANS.fountain, unit);
}

export function minutesOfDay(day: number): number {
  return Math.max(PAUSE_START, (day - PAUSE_DAYS) * MINUTES_PER_DAY);
}

export function pauseDay(minutes: number): number {
  const midnights = Math.floor((minutes + START_AFTER_MIDNIGHT) / MINUTES_PER_DAY);
  return clamp(midnights + PAUSE_DAYS, 0, PAUSE_DAYS);
}

export function isPauseOver(minutes: number): boolean {
  return minutes > 0;
}
