import type { AssemblyState } from '../ids';
import { posesAt } from '../model/brew';
import type { CoffeeState } from './store';

export function assemblyStateOf(state: CoffeeState, phase = state.phase): AssemblyState {
  return { phase, machine: state.machine, view: state.view, ...posesAt(phase) };
}
