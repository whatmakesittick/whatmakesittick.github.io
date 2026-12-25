import type { ScenePreset } from '@core/scene/presetBinder';
import type {
  CameraView,
  LinkId,
  OceanChoices,
  PartId,
  PlaceId,
  PresetId,
  ViewOptions,
  YearId,
} from '../ids';
import { MOMENTS } from '../model/calendar';
import { ONE_WAVE_SPAN } from '../model/waves';

export type ChapterView = Omit<ViewOptions, 'labels'>;

export interface ChapterSetup extends OceanChoices {
  link: LinkId | null;
  place: PlaceId | null;
}

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ChapterView;
  speed: number;
  setup: ChapterSetup;
  smallLabels: readonly PartId[];
}

export const OPENING_MONTH = 0.5;

const FULL_SPEED = 1;
const HALF_SPEED = 0.5;

const LOOP_START = 4;
const STORMS_START = 9;
const ENDING_START = 12.25;

const EVERYTHING_SHOWN: ChapterView = {
  wind: true,
  clouds: true,
  temperature: true,
  trueShape: false,
};

const ALL_BRIGHT: Pick<Preset, 'highlight' | 'view'> = { highlight: [], view: EVERYTHING_SHOWN };

function setupFor(year: YearId = 'el-nino'): ChapterSetup {
  return { year, waves: 'series', wind: null, link: null, place: null };
}

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  tilt: {
    camera: 'tank',
    speed: FULL_SPEED,
    pauseAt: OPENING_MONTH,
    setup: setupFor(),
    labels: ['warmLayer', 'thermocline', 'coldWater', 'tradeWind', 'indonesia', 'southAmerica'],
    smallLabels: ['warmLayer', 'coldWater', 'thermocline', 'tradeWind'],
    ...ALL_BRIGHT,
  },
  cold: {
    camera: 'coast',
    speed: FULL_SPEED,
    pauseAt: MOMENTS.peak,
    setup: setupFor('normal'),
    labels: ['anchoveta', 'upwelling', 'southAmerica'],
    smallLabels: ['anchoveta', 'upwelling', 'southAmerica'],
    ...ALL_BRIGHT,
  },
  wave: {
    camera: 'crossing',
    speed: HALF_SPEED,
    startAt: ONE_WAVE_SPAN.start,
    setup: setupFor(),
    labels: ['windBurst', 'kelvinWave', 'floats', 'thermocline', 'southAmerica'],
    smallLabels: ['windBurst', 'kelvinWave', 'floats', 'thermocline'],
    ...ALL_BRIGHT,
  },
  loop: {
    camera: 'sky',
    speed: HALF_SPEED,
    startAt: LOOP_START,
    setup: setupFor(),
    labels: ['tradeWind', 'stormClouds', 'airLoop', 'thermometer', 'coldWater', 'upwelling'],
    smallLabels: ['tradeWind', 'stormClouds', 'thermometer', 'coldWater'],
    ...ALL_BRIGHT,
  },
  storms: {
    camera: 'storms',
    speed: HALF_SPEED,
    startAt: STORMS_START,
    setup: setupFor(),
    labels: ['stormClouds', 'airLoop', 'warmLayer', 'indonesia', 'southAmerica'],
    smallLabels: ['stormClouds', 'airLoop', 'southAmerica'],
    ...ALL_BRIGHT,
  },
  ending: {
    camera: 'watch',
    speed: HALF_SPEED,
    startAt: ENDING_START,
    setup: setupFor(),
    labels: ['buoys', 'argo', 'satellite', 'rossbyWave', 'kelvinWave', 'thermocline'],
    smallLabels: ['buoys', 'argo', 'satellite', 'rossbyWave', 'kelvinWave'],
    ...ALL_BRIGHT,
  },
};
