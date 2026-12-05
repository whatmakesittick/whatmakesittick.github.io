import type { PhaseId } from '../ids';
import { CYCLE_UNITS, wrapUnits } from './playback';

export const SURFACE_S = 540;
export const DESCENT_S = 540;
export const HUNT_S = 1680;
export const ASCENT_S = 480;
export const CYCLE_S = SURFACE_S + DESCENT_S + HUNT_S + ASCENT_S;

export const PHASE_SECONDS: Readonly<Record<PhaseId, { start: number; end: number }>> = {
  breathe: { start: 0, end: SURFACE_S },
  descend: { start: SURFACE_S, end: SURFACE_S + DESCENT_S },
  hunt: { start: SURFACE_S + DESCENT_S, end: SURFACE_S + DESCENT_S + HUNT_S },
  ascend: { start: SURFACE_S + DESCENT_S + HUNT_S, end: CYCLE_S },
};

export const PHASE_RANGES: Readonly<Record<PhaseId, { start: number; end: number }>> = {
  breathe: { start: 0, end: 150 },
  descend: { start: 150, end: 400 },
  hunt: { start: 400, end: 800 },
  ascend: { start: 800, end: CYCLE_UNITS },
};

const ORDER: readonly PhaseId[] = ['breathe', 'descend', 'hunt', 'ascend'];

export function phaseAt(units: number): PhaseId {
  const wrapped = wrapUnits(units);
  return ORDER.find((id) => wrapped < PHASE_RANGES[id].end) ?? 'ascend';
}

export function realSeconds(units: number): number {
  const wrapped = wrapUnits(units);
  const id = phaseAt(wrapped);
  const units_ = PHASE_RANGES[id];
  const seconds = PHASE_SECONDS[id];
  const share = (wrapped - units_.start) / (units_.end - units_.start);
  return seconds.start + share * (seconds.end - seconds.start);
}

export function unitsAtSeconds(seconds: number): number {
  const wrapped = ((seconds % CYCLE_S) + CYCLE_S) % CYCLE_S;
  const id = ORDER.find((phase) => wrapped < PHASE_SECONDS[phase].end) ?? 'ascend';
  const units = PHASE_RANGES[id];
  const real = PHASE_SECONDS[id];
  const share = (wrapped - real.start) / (real.end - real.start);
  return units.start + share * (units.end - units.start);
}

export function timeLapseFactor(id: PhaseId): number {
  const units = PHASE_RANGES[id];
  const real = PHASE_SECONDS[id];
  return (real.end - real.start) / (units.end - units.start);
}
