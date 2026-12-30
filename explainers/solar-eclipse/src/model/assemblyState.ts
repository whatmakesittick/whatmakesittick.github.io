import type { AssemblyState, Inputs } from '../ids';
import { runOf, secondsAt } from './clock';
import { groundAt } from './ground';
import { EXPOSURE_RANGE } from './scale';
import { spaceAt } from './space';
import { sunAt } from './sun';
import { spaceViewOf, viewOf } from './views';

export const OPENING: Inputs = {
  sight: 'space',
  event: 'aug2',
  place: 'tarifa',
  pinned: false,
  moonKm: null,
  distance: 'near',
  probeKm: null,
  gaze: 'sky',
  exposure: EXPOSURE_RANGE.default,
  preset: 'shadow',
  view: { track: false, glasses: false, labels: true },
};

export function assemblyStateOf(inputs: Inputs, unit: number): AssemblyState {
  const { sight } = inputs;
  const run = runOf(inputs);
  const ut = secondsAt(unit, run);
  return {
    run,
    unit,
    ut,
    sight,
    view: viewOf(inputs, unit, ut),
    space: sight === 'space' ? spaceAt(inputs, ut, spaceViewOf(inputs, ut)) : null,
    ground: sight === 'ground' ? groundAt(ut, inputs.view.glasses) : null,
    sun: sight === 'sun' ? sunAt(inputs, ut) : null,
  };
}
