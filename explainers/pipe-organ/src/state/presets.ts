import type { ScenePreset } from '@core/scene/presetBinder';
import { BENCH_PART_IDS, MOUTH_PART_IDS, STOP_IDS } from '../ids';
import type { CameraView, PartId, PresetId, StopId, ViewOptions } from '../ids';
import { MOMENTS } from '../model/note';
import { DEFAULT_WIND_MM } from '../model/wind';

export interface ChapterControls {
  stops: readonly StopId[];
  blower: boolean;
  windMm: number;
}

export type ChapterView = Omit<ViewOptions, 'sound'>;

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ChapterView;
  start: Partial<ChapterControls>;
}

export const CHAPTER_CONTROL_DEFAULTS: ChapterControls = {
  stops: ['principal8'],
  blower: true,
  windMm: DEFAULT_WIND_MM,
};

export const DEFAULT_VIEW: ViewOptions = {
  sound: false,
  wind: true,
  cutaway: true,
  labels: true,
};

const CHAPTER_VIEW: ChapterView = { wind: true, cutaway: true, labels: true };

const NORMAL_SPEED = 3;
const SLOW_SPEED = 1;
const PIPE_START_UNITS = 260;

const WIND_HIGHLIGHT: readonly PartId[] = [
  'blower',
  'reservoir',
  'weights',
  'regulator',
  'trunk',
  'windChest',
  'pallet',
  'channel',
];

const STOP_HIGHLIGHT: readonly PartId[] = [
  ...STOP_IDS,
  'slider',
  'channel',
  'pallet',
  'windChest',
  'drawknobs',
];

function chapter(settings: Omit<Preset, 'view' | 'start'>): Preset {
  return { ...settings, view: { ...CHAPTER_VIEW }, start: {} };
}

export const PRESETS: Record<PresetId, Preset> = {
  instrument: chapter({
    camera: 'organ',
    speed: NORMAL_SPEED,
    startAt: 0,
    labels: ['case', 'keyboard', 'principal8', 'windChest', 'rollerboard', 'reservoir', 'blower'],
    highlight: [],
  }),
  wind: chapter({
    camera: 'wind',
    speed: NORMAL_SPEED,
    pauseAt: MOMENTS.held,
    labels: ['blower', 'reservoir', 'weights', 'regulator', 'trunk', 'windChest'],
    highlight: WIND_HIGHLIGHT,
  }),
  action: chapter({
    camera: 'action',
    speed: SLOW_SPEED,
    startAt: 0,
    labels: ['keyboard', 'trackers', 'rollerboard', 'pallet', 'spring'],
    highlight: ['keyboard', 'trackers', 'rollerboard', 'pallet', 'spring', 'channel'],
  }),
  pipe: chapter({
    camera: 'mouth',
    speed: SLOW_SPEED,
    startAt: PIPE_START_UNITS,
    labels: MOUTH_PART_IDS,
    highlight: MOUTH_PART_IDS,
  }),
  length: chapter({
    camera: 'bench',
    speed: NORMAL_SPEED,
    pauseAt: MOMENTS.held,
    labels: ['openPipe', 'stoppedPipe', 'stopper', 'reedPipe', 'tongue', 'tuningWire'],
    highlight: BENCH_PART_IDS,
  }),
  stops: chapter({
    camera: 'chest',
    speed: NORMAL_SPEED,
    pauseAt: MOMENTS.held,
    labels: [...STOP_IDS, 'slider'],
    highlight: STOP_HIGHLIGHT,
  }),
};
