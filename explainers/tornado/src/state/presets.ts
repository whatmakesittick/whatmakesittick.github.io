import type { ScenePreset } from '@core/scene/presetBinder';
import type { CameraView, PartId, PresetId, TornadoInputs, ViewOptions } from '../ids';
import { OPENING } from '../model/assemblyState';
import { HELD_PRESETS, REST_UNITS, SPEED_RANGE } from '../model/clock';
import { VIEW_LABELS } from '../model/marks';

export type ChapterView = Omit<ViewOptions, 'labels'>;
export type ChapterSetup = Omit<TornadoInputs, 'preset' | 'view' | 'rides'>;

export interface Preset extends ScenePreset<PartId, CameraView> {
  readonly view: ChapterView;
  readonly speed: number;
  readonly startAt: number;
  readonly setup: ChapterSetup;
}

const ONLY_CLOUDS: ChapterView = { clouds: true, air: false, radar: false };
const ONLY_AIR: ChapterView = { clouds: false, air: true, radar: false };
const CLOUDS_AND_AIR: ChapterView = { clouds: true, air: true, radar: false };
const ONLY_RADAR: ChapterView = { clouds: false, air: false, radar: true };

function setupOf(id: PresetId): ChapterSetup {
  const { shearMs, ringM, spreadC, swirl, stand, record, gustKmh, radarKm, signal } = OPENING;
  return {
    held: HELD_PRESETS.includes(id),
    ...{ shearMs, ringM, spreadC, swirl, stand, record, gustKmh, radarKm, signal },
  };
}

function presetOf(id: PresetId, camera: CameraView, view: ChapterView): Preset {
  return {
    camera,
    view,
    highlight: [],
    labels: VIEW_LABELS[camera].wide,
    speed: SPEED_RANGE.default,
    startAt: REST_UNITS[id],
    setup: setupOf(id),
  };
}

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  storm: presetOf('storm', 'whole', ONLY_CLOUDS),
  spin: presetOf('spin', 'ring', ONLY_AIR),
  funnel: presetOf('funnel', 'funnel', CLOUDS_AND_AIR),
  inside: presetOf('inside', 'inside', ONLY_CLOUDS),
  house: presetOf('house', 'house', ONLY_CLOUDS),
  end: presetOf('end', 'rope', CLOUDS_AND_AIR),
  radar: presetOf('radar', 'radar', ONLY_RADAR),
};
