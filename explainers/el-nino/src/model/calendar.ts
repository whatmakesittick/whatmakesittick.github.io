import type { MomentId, PhaseId } from '../ids';

export const MONTHS_PER_YEAR = 12;
export const CYCLE_MONTHS = 24;
export const FIRST_YEAR = 1997;
export const DAYS_PER_MONTH = 30.4375;

const MONTHS_PER_SECOND = 0.5;

export const SPEED_RANGE = { min: 0.25, max: 3, step: 0.25, default: 1 } as const;

export interface PhaseSpan {
  readonly id: PhaseId;
  readonly start: number;
  readonly end: number;
}

export const BURSTS_FROM = 2;
export const GROWING_FROM = 4;
export const PEAK_FROM = 9;
export const DRAINING_FROM = 13;
export const SNAP_FROM = 16.5;

export const PHASES: readonly PhaseSpan[] = [
  { id: 'tilted', start: 0, end: BURSTS_FROM },
  { id: 'bursts', start: BURSTS_FROM, end: GROWING_FROM },
  { id: 'growing', start: GROWING_FROM, end: PEAK_FROM },
  { id: 'peak', start: PEAK_FROM, end: DRAINING_FROM },
  { id: 'draining', start: DRAINING_FROM, end: SNAP_FROM },
  { id: 'snapBack', start: SNAP_FROM, end: CYCLE_MONTHS },
];

export const MOMENTS: Readonly<Record<MomentId, number>> = {
  peak: 10.5,
  layerThin: 12.5,
  tradesReturn: SNAP_FROM,
  laNina: 22.5,
};

export interface CalendarMonth {
  readonly year: number;
  readonly month: number;
}

export function rate(speed: number): number {
  return speed * MONTHS_PER_SECOND;
}

export function phaseAt(month: number): PhaseId {
  return (PHASES.find(({ end }) => month < end) ?? PHASES[PHASES.length - 1]).id;
}

export function calendarAt(month: number): CalendarMonth {
  const index = Math.min(Math.floor(month), CYCLE_MONTHS - 1);
  return { year: Math.floor(index / MONTHS_PER_YEAR), month: index % MONTHS_PER_YEAR };
}
