import type { CameraView, GroundView, Inputs, SpaceView, SunView } from '../ids';
import { runOf } from './clock';
import { circumstancesOf } from './local';
import { EVENTS } from './months';
import { spotAt } from './shadow';

const SUN_VIEWS: readonly (readonly [view: SunView, end: number])[] = [
  ['disc', 29],
  ['edge', 39],
  ['crown', 61],
  ['edge', 71],
];

export function spaceViewOf(inputs: Inputs, ut: number): SpaceView {
  const { distance, preset, event, probeKm, pinned, view } = inputs;
  if (distance === 'true') return 'far';
  if (preset === 'months' || EVENTS[event].result === 'miss') return 'months';
  if (probeKm !== null) return 'probe';
  if (pinned) return 'place';
  if (preset !== 'track' && !view.track) return 'shadow';
  return spotAt(event, ut) === null ? 'globe' : 'spot';
}

export function groundViewOf({ gaze }: Inputs): GroundView {
  return gaze === 'floor' ? 'floor' : 'horizon';
}

export function sunViewOf(inputs: Inputs, unit: number): SunView {
  const { event, place, moonKm } = runOf(inputs);
  const { kind } = circumstancesOf(event, place, moonKm);
  if (inputs.preset === 'discs' || moonKm !== null || kind !== 'total') return 'disc';
  return SUN_VIEWS.find(([, end]) => unit < end)?.[0] ?? 'disc';
}

export function viewOf(inputs: Inputs, unit: number, ut: number): CameraView {
  if (inputs.sight === 'space') return spaceViewOf(inputs, ut);
  return inputs.sight === 'ground' ? groundViewOf(inputs) : sunViewOf(inputs, unit);
}
