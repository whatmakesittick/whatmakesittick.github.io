import { diveAt } from '../model/dive';
import { airShare, daylightShare, ribFoldShare } from '../model/physics';
import type { AssemblyState, BodyId, NoseStepId, ViewOptions } from '../ids';

export interface AssemblyInputs {
  phase: number;
  playing: boolean;
  body: BodyId;
  view: ViewOptions;
  probeDepthM: number | null;
  noseStep: NoseStepId | null;
}

export function deriveAssemblyState(inputs: AssemblyInputs): AssemblyState {
  const dive = diveAt(inputs.phase);
  const lungDepthM = inputs.probeDepthM ?? dive.depthM;
  return {
    phase: inputs.phase,
    playing: inputs.playing,
    dive,
    body: inputs.body,
    view: inputs.view,
    chase: dive.chase,
    lungDepthM,
    lungShare: airShare(lungDepthM),
    ribFold: ribFoldShare(lungDepthM),
    daylight: daylightShare(dive.depthM),
    noseStep: inputs.noseStep,
  };
}
