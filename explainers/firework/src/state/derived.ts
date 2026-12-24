import type { AssemblyState, CameraView, ShowReading } from '../ids';
import { beatAt } from '../model/phases';
import { readShow } from '../model/reading';
import { viewFor } from '../model/shots';
import type { FireworkState } from './store';

export type ShowSource = Pick<FireworkState, 'phase' | 'packing' | 'fuse' | 'air'>;
export type AssemblySource = ShowSource & Pick<FireworkState, 'angle' | 'view'>;
export type ViewSource = Pick<FireworkState, 'preset' | 'phase' | 'air'>;

export type ShowReader = (source: ShowSource) => ShowReading;

export function createShowReader(): ShowReader {
  let last: (ShowSource & { reading: ShowReading }) | null = null;
  return ({ phase, packing, fuse, air }) => {
    if (
      last?.phase !== phase ||
      last.packing !== packing ||
      last.fuse !== fuse ||
      last.air !== air
    ) {
      last = { phase, packing, fuse, air, reading: readShow(phase, { packing, fuse, air }) };
    }
    return last.reading;
  };
}

export const liveShow: ShowReader = createShowReader();

export function viewOf({ preset, phase, air }: ViewSource): CameraView {
  return viewFor(preset, beatAt(phase), air);
}

function readings(source: AssemblySource): Omit<AssemblyState, 'view'> {
  const { phase, packing, fuse, air, angle } = source;
  return { phase, packing, fuse, air, angle, reading: liveShow(source) };
}

export function writeAssemblyState(target: AssemblyState, source: AssemblySource): AssemblyState {
  Object.assign(target.view, source.view);
  return Object.assign(target, readings(source));
}

export function createAssemblyState(source: AssemblySource): AssemblyState {
  return { ...readings(source), view: { ...source.view } };
}
