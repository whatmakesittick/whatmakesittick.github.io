import type { AssemblyState, TornadoInputs } from '../ids';
import { assemblyStateOf } from '../model/assemblyState';

export type Moment = TornadoInputs & { readonly phase: number };

export function pictureOf(moment: Moment, ride: number | null = null): AssemblyState {
  const state = assemblyStateOf(moment, moment.phase, ride);
  return ride === null ? state : { ...state, air: { ...state.air, ladder: false } };
}
