import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { AssemblyState, FlightReading } from '../ids';
import { flightAt } from '../model';
import type { AirTaxiState } from './store';

export type LiveSource = Pick<AirTaxiState, 'phase' | 'propellers' | 'earlyTilt'>;

export type AssemblySource = LiveSource & Pick<AirTaxiState, 'playing' | 'view'>;

export type LiveReader = (source: LiveSource) => FlightReading;

export function createLiveReader(): LiveReader {
  let last: (LiveSource & { reading: FlightReading }) | null = null;
  return ({ phase, propellers, earlyTilt }) => {
    if (last?.phase !== phase || last.propellers !== propellers || last.earlyTilt !== earlyTilt) {
      last = { phase, propellers, earlyTilt, reading: flightAt(phase, propellers, earlyTilt) };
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
  target.flight = read(source);
  Object.assign(target.view, source.view);
  return target;
}

export function createAssemblyState(
  source: AssemblySource,
  read: LiveReader = liveReading,
  scheme: Scheme = activeScheme(),
): AssemblyState {
  return {
    phase: source.phase,
    playing: source.playing,
    flight: read(source),
    view: { ...source.view },
    scheme,
  };
}
