import type { AssemblyState } from '../ids';
import { deriveAssemblyState } from '../scene/assemblyState';
import type { WhaleStoreState } from './store';

export function assemblyStateOf(state: WhaleStoreState, phase = state.phase): AssemblyState {
  return deriveAssemblyState({
    phase,
    playing: state.playing,
    body: state.body,
    view: state.view,
    probeDepthM: state.probeDepthM,
    noseStep: state.noseStep,
  });
}
