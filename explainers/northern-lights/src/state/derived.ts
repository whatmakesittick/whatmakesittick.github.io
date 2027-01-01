import type { AssemblyState, EventId, Inputs } from '../ids';
import {
  assemblyStateOf,
  burstAt,
  dropAt,
  eventAt,
  ionisationOf,
  secondsAt,
  stopKm,
} from '../model';

export type MomentSource = Pick<Inputs, 'imf'> & { readonly phase: number };

export function isSouth({ imf }: Pick<Inputs, 'imf'>): boolean {
  return imf === 'south';
}

export function liveEvent(state: MomentSource): EventId {
  return eventAt(secondsAt(state.phase), isSouth(state));
}

export function liveDrop(state: MomentSource): number {
  return dropAt(secondsAt(state.phase), isSouth(state));
}

export function liveBrightness(state: MomentSource): number {
  return burstAt(state.phase, isSouth(state)).kilorayleigh;
}

const TENTHS = 10;
const NEARBY_TENTHS = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];

export function brightestKm(keV: number): number {
  const ionisation = ionisationOf(keV);
  const middle = Math.round(stopKm(keV) * TENTHS);
  const heights = NEARBY_TENTHS.map((tenths) => (middle + tenths) / TENTHS);
  return heights.reduce((best, km) => (ionisation(km) > ionisation(best) ? km : best));
}

export function createAssemblyState(
  state: Inputs & { readonly phase: number; readonly playing: boolean },
): AssemblyState {
  return assemblyStateOf(state, state.phase, state.playing);
}
