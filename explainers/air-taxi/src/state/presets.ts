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
  'pilotSeat',
  'seats',
  'wing',
  'vTail',
  'wingtipPod',
  'tiltHinge',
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
    labels: [
      'propeller',
      'wingtipPod',
      'inboardPod',
      'tailPod',
      'cabin',
      'pilotSeat',
      'seats',
      'gear',
      'downwash',
    ],
    highlight: [...ALL_AIRCRAFT_PARTS, 'downwash', 'vertiport'],
  },
  tilt: {
    camera: 'tiltSide',
    speed: REAL_TIME,
    view: viewWith('forces'),
    startAt: TILT_START_S,
    labels: ['wingtipPod', 'tiltHinge', 'inboardPod', 'linkage', 'tailPod', 'liftArrows'],
    highlight: [
      'wingtipPod',
      'tiltHinge',
      'inboardPod',
      'tailPod',
      'propeller',
      'linkage',
      'motor',
      'liftArrows',
    ],
  },
  linkageClose: {
    camera: 'linkageClose',
    speed: HALF_SPEED,
    view: viewWith(),
    labels: ['linkage', 'motor', 'inboardPod', 'wing'],
    highlight: ['linkage', 'motor', 'inboardPod', 'propeller', 'wing'],
  },
  podClose: {
    camera: 'podClose',
    view: viewWith('airflow'),
    labels: ['wingtipPod', 'tiltHinge', 'blades', 'wing'],
    highlight: ['wingtipPod', 'tiltHinge', 'blades', 'propeller', 'wing', 'airflow'],
  },
  handover: {
    camera: 'handoverSide',
    speed: HALF_SPEED,
    view: viewWith('forces', 'airflow'),
    startAt: HANDOVER_START_S,
    labels: ['wing', 'propeller', 'liftArrows', 'airflow', 'cabin'],
    highlight: ['wing', 'propeller', 'liftArrows', 'airflow', 'cabin'],
  },
  wing: {
    camera: 'wingChase',
    speed: REAL_TIME,
    view: viewWith('airflow'),
    startAt: WING_START_S,
    labels: ['propeller', 'wing', 'vTail', 'airflow'],
    highlight: ['propeller', 'wing', 'vTail', 'airflow'],
  },
  back: {
    camera: 'approachSide',
    speed: REAL_TIME,
    view: viewWith('forces', 'airflow'),
    startAt: BACK_START_S,
    labels: ['wingtipPod', 'tailPod', 'wing', 'liftArrows', 'vertiport'],
    highlight: ['wingtipPod', 'inboardPod', 'tailPod', 'wing', 'liftArrows', 'vertiport'],
  },
  failure: {
    camera: 'failureTop',
    speed: REAL_TIME,
    view: viewWith(),
    startAt: FAILURE_START_S,
    labels: ['stoppedInboard', 'stoppedTail', 'propeller', 'motor', 'tailPod', 'battery'],
    highlight: [
      'stoppedInboard',
      'stoppedTail',
      'propeller',
      'motor',
      'battery',
      'inboardPod',
      'tailPod',
    ],
  },
};

const CHIP_PRESETS: readonly PresetId[] = ['linkageClose', 'podClose'];

export function isChipPreset(preset: PresetId): boolean {
  return CHIP_PRESETS.includes(preset);
}
