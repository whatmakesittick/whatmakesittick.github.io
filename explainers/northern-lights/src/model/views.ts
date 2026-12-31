import type { CameraView, Inputs } from '../ids';

export type ViewInputs = Pick<
  Inputs,
  'sight' | 'preset' | 'kp' | 'turned' | 'energyStep' | 'filter'
>;

function orbitViewOf({ preset, kp, turned, energyStep, filter }: ViewInputs): CameraView {
  if (kp !== null || turned) return 'ring';
  if (preset === 'colours' || energyStep !== null || filter !== 'all') return 'curtain';
  return preset === 'ring' ? 'ring' : 'bay';
}

export function viewOf(inputs: ViewInputs): CameraView {
  if (inputs.sight === 'ground') return 'sky';
  if (inputs.sight === 'orbit') return orbitViewOf(inputs);
  return inputs.preset === 'tail' ? 'tail' : 'whole';
}
