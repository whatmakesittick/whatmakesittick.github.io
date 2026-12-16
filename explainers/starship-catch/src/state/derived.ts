import type { AssemblyState, RunReading } from '../ids';
import { runAt } from '../model';
import type { StarshipCatchState } from './store';

export type LiveSource = Pick<StarshipCatchState, 'phase'>;

export type AssemblySource = Pick<StarshipCatchState, 'phase' | 'playing' | 'view'>;

export type LiveReader = (source: LiveSource) => RunReading;

export function createLiveReader(): LiveReader {
  let last: { phase: number; reading: RunReading } | null = null;
  return ({ phase }) => {
    if (last?.phase !== phase) last = { phase, reading: runAt(phase) };
    return last.reading;
  };
}

export const liveReading: LiveReader = createLiveReader();

export function writeAssemblyState(
  target: AssemblyState,
  source: AssemblySource,
  read: LiveReader = liveReading,
): AssemblyState {
  target.phase = source.phase;
  target.playing = source.playing;
  target.run = read(source);
  Object.assign(target.view, source.view);
  return target;
}

export function createAssemblyState(
  source: AssemblySource,
  read: LiveReader = liveReading,
): AssemblyState {
  return {
    phase: source.phase,
    playing: source.playing,
    run: read(source),
    view: { ...source.view },
  };
}
