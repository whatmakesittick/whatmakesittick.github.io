import type { ScenePreset } from '@core/scene/presetBinder';
import type { CameraView, PartId, PresetId, TornadoInputs, ViewOptions } from '../ids';
import { OPENING } from '../model/assemblyState';
import { REST_UNITS, SPEED_RANGE } from '../model/clock';
import { VIEW_LABELS } from '../model/marks';

export type ChapterView = Omit<ViewOptions, 'labels'>;
export interface ChapterSetup extends Omit<TornadoInputs, 'preset' | 'view' | 'rides'> {
  readonly gusting: boolean;
}

export interface Preset extends ScenePreset<PartId, CameraView> {
  readonly view: ChapterView;
  readonly speed: number;
  readonly pauseAt: number;
  readonly setup: ChapterSetup;
}

const ONLY_CLOUDS: ChapterView = { clouds: true, air: false, radar: false };
const ONLY_AIR: ChapterView = { clouds: false, air: true, radar: false };
const CLOUDS_AND_AIR: ChapterView = { clouds: true, air: true, radar: false };
const NOTHING_MORE: ChapterView = { clouds: false, air: false, radar: false };

const { shearMs, ringM, spreadC, swirl, stand, record, gustKmh, radarKm, signal } = OPENING;
const SETUP: ChapterSetup = {
  held: true,
  gusting: false,
  ...{ shearMs, ringM, spreadC, swirl, stand, record, gustKmh, radarKm, signal },
};

function presetOf(id: PresetId, camera: CameraView, view: ChapterView): Preset {
  return {
    camera,
    view,
    highlight: [],
    labels: VIEW_LABELS[camera].wide,
    speed: SPEED_RANGE.default,
    pauseAt: REST_UNITS[id],
    setup: SETUP,
  };
}

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  storm: presetOf('storm', 'whole', ONLY_CLOUDS),
  spin: presetOf('spin', 'ring', ONLY_AIR),
  funnel: presetOf('funnel', 'funnel', CLOUDS_AND_AIR),
  inside: presetOf('inside', 'inside', ONLY_CLOUDS),
  house: presetOf('house', 'house', ONLY_CLOUDS),
  end: presetOf('end', 'rope', ONLY_CLOUDS),
  radar: presetOf('radar', 'radar', NOTHING_MORE),
};
