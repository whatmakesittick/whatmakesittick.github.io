import type { LookId, MomentId, PhaseId } from '../ids';

export const CYCLE_UNITS = 126;
export const PUMP_STOPS = 48;
export const LOOP_RETURNS = 120;

export interface PhaseSpan {
  readonly id: PhaseId;
  readonly start: number;
  readonly end: number;
}

export const PHASES: readonly PhaseSpan[] = [
  { id: 'steady', start: 0, end: PUMP_STOPS },
  { id: 'trip', start: PUMP_STOPS, end: 55 },
  { id: 'shift', start: 55, end: 75 },
  { id: 'remove', start: 75, end: 95 },
  { id: 'install', start: 95, end: 115 },
  { id: 'restart', start: 115, end: CYCLE_UNITS },
];

export interface MomentSpan {
  readonly start: number;
  readonly end: number;
  readonly look?: LookId;
}

export const MOMENT_SPANS: Readonly<Record<MomentId, MomentSpan>> = {
  dayPass: { start: 1, end: 7, look: 'normal' },
  nightfall: { start: 7, end: 8.5, look: 'normal' },
  nightPass: { start: 8.5, end: 14.4, look: 'normal' },
  sunrise: { start: 14.4, end: 16.5, look: 'normal' },
  pumpStops: { start: PUMP_STOPS, end: 51 },
  equipmentOff: { start: 51.5, end: 58 },
  heatMoved: { start: 60, end: 66 },
  linesOff: { start: 76.6, end: 78.7, look: 'normal' },
  pumpOut: { start: 78.9, end: 82.4, look: 'normal' },
  spareIn: { start: 98, end: 101.5, look: 'normal' },
  flowReturns: { start: LOOP_RETURNS, end: 124 },
};

const LIGHT_REPEATS = 20;
const RUNNING_FROM = 5;

export function phaseAt(phase: number): PhaseId {
  const span = PHASES.find(({ end }) => phase < end) ?? PHASES[PHASES.length - 1];
  return span.id;
}

export function isLoopStopped(phase: number): boolean {
  return phase >= PUMP_STOPS && phase < LOOP_RETURNS;
}

export function sameLightRunning(phase: number): number {
  const turn = (phase - RUNNING_FROM) % LIGHT_REPEATS;
  return RUNNING_FROM + (turn < 0 ? turn + LIGHT_REPEATS : turn);
}
