import type { AssemblyState, CameraView, StationId } from '../ids';
import { speechAt } from '../model/speech';
import { PRESETS } from './presets';
import type { PipeOrganState } from './store';

const SECTION_CAMERAS: ReadonlySet<CameraView> = new Set<CameraView>(['wind', 'chest']);

function stationOf(camera: CameraView): StationId {
  return camera === 'mouth' || camera === 'bench' ? camera : 'organ';
}

export function assemblyStateOf(state: PipeOrganState, phase = state.phase): AssemblyState {
  const { note, stops, blower, windMm, view } = state;
  const { camera } = PRESETS[state.preset];
  return {
    ...speechAt({ phase, note, stops, blower }),
    phase,
    note,
    stops,
    blower,
    windMm,
    view,
    station: stationOf(camera),
    section: view.cutaway && SECTION_CAMERAS.has(camera),
  };
}
