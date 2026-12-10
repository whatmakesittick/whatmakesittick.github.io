import { lerp } from '@core/math';
import { MACHINE_IDS, PHASE_IDS } from '../ids';
import type { MachineId, PhaseId } from '../ids';
import { rampShare } from './curve';
import { CYCLE_UNITS, wrapUnits } from './playback';
import { DRIP_FLOW_GPS, DRIP_HELD_G, DRIP_RECIPE, ESPRESSO_RECIPE, MOKA_RECIPE } from './recipes';

export interface Span {
  start: number;
  end: number;
}

export type PhaseSpans = Readonly<Record<PhaseId, Span>>;

export const PHASE_RANGES: PhaseSpans = {
  build: { start: 0, end: 220 },
  rise: { start: 220, end: 420 },
  brew: { start: 420, end: 860 },
  end: { start: 860, end: CYCLE_UNITS },
};

const ESPRESSO_SOAK_S = 3;

export const DRIP_BED_SOAKED_S = Math.round(DRIP_RECIPE.warmUpS + DRIP_HELD_G / DRIP_FLOW_GPS);
export const DRIP_FIRST_DROP_S = Math.round(
  DRIP_RECIPE.warmUpS + (DRIP_HELD_G + DRIP_RECIPE.poolG) / DRIP_FLOW_GPS,
);
export const DRIP_EMPTY_S = Math.round(DRIP_RECIPE.warmUpS + DRIP_RECIPE.waterG / DRIP_FLOW_GPS);
export const DRIP_END_S = DRIP_EMPTY_S + DRIP_RECIPE.drainS;

function spans(edges: readonly [number, number, number, number, number]): PhaseSpans {
  const [start, rise, brew, end, last] = edges;
  return {
    build: { start, end: rise },
    rise: { start: rise, end: brew },
    brew: { start: brew, end },
    end: { start: end, end: last },
  };
}

export const MACHINE_PHASE_SECONDS: Readonly<Record<MachineId, PhaseSpans>> = {
  moka: spans([
    0,
    MOKA_RECIPE.firstFlowS,
    MOKA_RECIPE.coffeeAtTopS,
    MOKA_RECIPE.regularEndS,
    MOKA_RECIPE.endS,
  ]),
  drip: spans([0, DRIP_RECIPE.warmUpS, DRIP_FIRST_DROP_S, DRIP_EMPTY_S, DRIP_END_S]),
  espresso: spans([
    0,
    ESPRESSO_SOAK_S,
    ESPRESSO_RECIPE.firstDropS,
    ESPRESSO_RECIPE.pumpStopS,
    ESPRESSO_RECIPE.endS,
  ]),
};

export function phaseAt(units: number): PhaseId {
  const wrapped = wrapUnits(units);
  return PHASE_IDS.find((id) => wrapped < PHASE_RANGES[id].end) ?? 'end';
}

export function machineSeconds(machine: MachineId, units: number): number {
  const wrapped = wrapUnits(units);
  const phase = phaseAt(wrapped);
  const range = PHASE_RANGES[phase];
  const seconds = MACHINE_PHASE_SECONDS[machine][phase];
  return lerp(seconds.start, seconds.end, rampShare(wrapped, range.start, range.end));
}

function phaseAtSeconds(machine: MachineId, seconds: number): PhaseId {
  const table = MACHINE_PHASE_SECONDS[machine];
  return PHASE_IDS.find((id) => seconds < table[id].end) ?? 'end';
}

export function unitsAtSeconds(machine: MachineId, seconds: number): number {
  const phase = phaseAtSeconds(machine, seconds);
  const span = MACHINE_PHASE_SECONDS[machine][phase];
  const range = PHASE_RANGES[phase];
  return lerp(range.start, range.end, rampShare(seconds, span.start, span.end));
}

export function brewSeconds(machine: MachineId): number {
  return MACHINE_PHASE_SECONDS[machine].end.end;
}

export const BREW_SECONDS: Readonly<Record<MachineId, number>> = Object.fromEntries(
  MACHINE_IDS.map((machine) => [machine, brewSeconds(machine)]),
) as Record<MachineId, number>;
