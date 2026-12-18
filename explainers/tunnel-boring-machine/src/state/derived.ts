import type { AssemblyState, RunReading } from '../ids';
import { runAt } from '../model';
import { cutOf } from './presets';
import type { TunnelState } from './store';

export type LiveSource = Pick<TunnelState, 'phase' | 'soil' | 'supportShare'>;

export type AssemblySource = Pick<
  TunnelState,
  'phase' | 'playing' | 'view' | 'preset' | 'soil' | 'supportShare'
>;

export type LiveReader = (source: LiveSource) => RunReading;

interface LiveEntry extends LiveSource {
  reading: RunReading;
}

function matches(entry: LiveEntry | null, source: LiveSource): entry is LiveEntry {
  return (
    entry !== null &&
    entry.phase === source.phase &&
    entry.soil === source.soil &&
    entry.supportShare === source.supportShare
  );
}

export function createLiveReader(): LiveReader {
  let last: LiveEntry | null = null;
  return (source) => {
    if (!matches(last, source)) {
      const { phase, soil, supportShare } = source;
      last = { phase, soil, supportShare, reading: runAt(phase, soil, supportShare) };
    }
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
  target.cut = cutOf(source.preset);
  target.soil = source.soil;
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
    cut: cutOf(source.preset),
    soil: source.soil,
  };
}
