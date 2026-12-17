import type { ScenePreset } from '@core/scene/presetBinder';
import type { CameraView, PartId, PresetId, ViewId, ViewOptions } from '../ids';
import { SPEED_RANGE } from '../model';

export type ChapterView = Omit<ViewOptions, 'labels'>;

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ChapterView;
}

export const DEFAULT_VIEW: ViewOptions = {
  forces: false,
  airflow: true,
  cutaway: false,
  labels: true,
};

const REAL_TIME = SPEED_RANGE.default;
const HALF_SPEED = 0.5;

const PAD_S = 0;
const TILT_START_S = 16;
const HANDOVER_START_S = 32;
const WING_START_S = 56;
const BACK_START_S = 88;
const FAILURE_START_S = 136;

function viewWith(...on: readonly Exclude<ViewId, 'labels'>[]): ChapterView {
  return {
    forces: on.includes('forces'),
    airflow: on.includes('airflow'),
    cutaway: on.includes('cutaway'),
  };
}

const ALL_AIRCRAFT_PARTS: readonly PartId[] = [
  'cabin',
  'wing',
  'vTail',
  'wingtipPod',
  'inboardPod',
  'tailPod',
  'linkage',
  'propeller',
  'motor',
  'battery',
  'gear',
];

export const PRESETS: Record<PresetId, Preset> = {
  hover: {
    camera: 'padLow',
    speed: REAL_TIME,
    view: viewWith('airflow'),
    startAt: PAD_S,
    labels: ['propeller', 'wingtipPod', 'inboardPod', 'tailPod'],
    highlight: [...ALL_AIRCRAFT_PARTS, 'vertiport'],
  },
  tilt: {
    camera: 'tiltSide',
    speed: REAL_TIME,
    view: viewWith('forces'),
    startAt: TILT_START_S,
    labels: ['wingtipPod', 'inboardPod', 'tailPod', 'liftArrows'],
    highlight: ['wingtipPod', 'inboardPod', 'tailPod', 'propeller', 'linkage', 'liftArrows'],
  },
  linkageClose: {
    camera: 'linkageClose',
    speed: HALF_SPEED,
    view: viewWith('cutaway'),
    labels: ['linkage', 'motor', 'inboardPod'],
    highlight: ['linkage', 'motor', 'inboardPod', 'propeller'],
  },
  podClose: {
    camera: 'podClose',
    view: viewWith('airflow'),
    labels: ['wingtipPod', 'propeller'],
    highlight: ['wingtipPod', 'propeller', 'airflow'],
  },
  handover: {
    camera: 'handoverSide',
    speed: HALF_SPEED,
    view: viewWith('forces', 'airflow'),
    startAt: HANDOVER_START_S,
    labels: ['wing', 'propeller', 'liftArrows'],
    highlight: ['wing', 'propeller', 'liftArrows', 'airflow'],
  },
  wing: {
    camera: 'wingChase',
    speed: REAL_TIME,
    view: viewWith('airflow'),
    startAt: WING_START_S,
    labels: ['propeller', 'wing', 'vTail'],
    highlight: ['propeller', 'wing', 'vTail', 'airflow'],
  },
  back: {
    camera: 'approachSide',
    speed: REAL_TIME,
    view: viewWith('forces', 'airflow'),
    startAt: BACK_START_S,
    labels: ['wingtipPod', 'wing', 'liftArrows', 'vertiport'],
    highlight: ['wingtipPod', 'inboardPod', 'tailPod', 'wing', 'liftArrows', 'vertiport'],
  },
  failure: {
    camera: 'failureTop',
    speed: REAL_TIME,
    view: viewWith('airflow', 'cutaway'),
    startAt: FAILURE_START_S,
    labels: ['propeller', 'motor', 'battery'],
    highlight: ['propeller', 'motor', 'battery', 'inboardPod', 'tailPod'],
  },
};

const CHIP_PRESETS: readonly PresetId[] = ['linkageClose', 'podClose'];

export function isChipPreset(preset: PresetId): boolean {
  return CHIP_PRESETS.includes(preset);
}
