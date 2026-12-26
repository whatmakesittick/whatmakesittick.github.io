import type { ScenePreset } from '@core/scene/presetBinder';
import type {
  AntennasId,
  CameraView,
  NetId,
  PartId,
  PresetId,
  RaceId,
  RouteId,
  ViewOptions,
} from '../ids';
import { PHASES, SPEED_RANGE, STAGES } from '../model/clock';
import { ORBIT_HEIGHT_KM } from '../model/scale';

export type ChapterView = Omit<ViewOptions, 'labels'>;

export interface ChapterSetup {
  route: RouteId;
  aim: number | null;
  antennas: AntennasId;
  height: number;
  sky: number;
  race: RaceId | null;
  net: NetId;
  latitude: number;
  trip: boolean;
}

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ChapterView;
  speed: number;
  setup: ChapterSetup;
  smallLabels: readonly PartId[];
}

export type LabelSet = Pick<Preset, 'labels' | 'smallLabels'>;

export const TRIP_START = PHASES.up.start;
export const TRIP_STILL = 26;

const ON_THE_WAY_UP = 17;
const BOAT_LATITUDE = 40;

const SETUP: ChapterSetup = {
  route: 'ocean',
  aim: null,
  antennas: 'many',
  height: ORBIT_HEIGHT_KM,
  sky: 0,
  race: null,
  net: 'all',
  latitude: BOAT_LATITUDE,
  trip: false,
};

const COMMON: Pick<Preset, 'highlight' | 'setup' | 'speed' | 'view'> = {
  highlight: [],
  setup: SETUP,
  speed: SPEED_RANGE.default,
  view: { beams: true, lasers: true, net: true },
};

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  dish: {
    ...COMMON,
    camera: 'deck',
    pauseAt: 0,
    labels: ['antennas', 'waves', 'dish'],
    smallLabels: ['antennas', 'waves'],
  },
  low: {
    ...COMMON,
    camera: 'ladder',
    pauseAt: 0,
    labels: ['ladderSatellite', 'area', 'lowOrbit', 'boat'],
    smallLabels: ['ladderSatellite', 'lowOrbit'],
  },
  choice: {
    ...COMMON,
    camera: 'sky',
    pauseAt: ON_THE_WAY_UP,
    labels: ['firstSatellite', 'boat', 'radio', 'net'],
    smallLabels: ['firstSatellite', 'boat'],
  },
  laser: {
    ...COMMON,
    camera: 'route',
    startAt: TRIP_START,
    labels: [
      'message',
      'boat',
      'firstSatellite',
      'laser',
      'lastSatellite',
      'station',
      'cable',
      'london',
    ],
    smallLabels: ['message', 'boat', 'station', 'london'],
  },
  net: {
    ...COMMON,
    camera: 'globe',
    pauseAt: 0,
    labels: ['reader', 'net'],
    smallLabels: ['reader', 'net'],
  },
  life: {
    ...COMMON,
    camera: 'stack',
    startAt: STAGES.launch.start,
    labels: ['stack'],
    smallLabels: ['stack'],
  },
};
