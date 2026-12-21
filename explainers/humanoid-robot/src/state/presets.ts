import type { ScenePreset } from '@core/scene/presetBinder';
import type { CameraView, FramingId, PartId, PresetId, ViewId, ViewOptions } from '../ids';
import { FIT_KEYS, HEEL_STRIKES } from '../model/phases';
import { SPEED_RANGE } from '../model/playback';

export type ChapterView = Omit<ViewOptions, 'labels'>;

type ChapterViewId = Exclude<ViewId, 'labels'>;

export interface Preset extends ScenePreset<PartId, CameraView> {
  view?: Partial<ChapterView>;
  reveal: boolean;
  keepsControls?: boolean;
  story?: boolean;
}

export const DEFAULT_VIEW: ViewOptions = {
  shell: true,
  forces: false,
  cables: false,
  labels: true,
};

const REAL_TIME = SPEED_RANGE.default;
const HALF_SPEED = 0.5;
const QUARTER_SPEED = 0.25;

const KNEE_START_STEP = 2;
const WALK_START_STEP = 3;

const BODY_START_S = 0;
const KNEE_START_S = HEEL_STRIKES[KNEE_START_STEP].lands;
const WALK_START_S = HEEL_STRIKES[WALK_START_STEP].lands;
const FOREARM_START_S = FIT_KEYS.reachStart;
const FIT_START_S = FIT_KEYS.prePin;
const REAL_START_S = FIT_KEYS.stood;

function viewWith(...on: readonly ChapterViewId[]): ChapterView {
  return {
    shell: on.includes('shell'),
    forces: on.includes('forces'),
    cables: on.includes('cables'),
  };
}

function viewTurningOn(...on: readonly ChapterViewId[]): Partial<ChapterView> {
  return Object.fromEntries(on.map((id) => [id, true]));
}

type Tags = Pick<Preset, 'labels' | 'highlight'>;

function tagged(labels: readonly PartId[], ...extra: readonly PartId[]): Tags {
  return { labels, highlight: [...labels, ...extra] };
}

const BODY_TAGS = tagged(
  ['battery', 'computer', 'shoulderActuator', 'kneeMotor'],
  'hipActuator',
  'elbowActuator',
  'ankleActuators',
);
const WALK_TAGS = tagged(['foot', 'toe', 'pressurePoint', 'centreOfMass'], 'groundForce');
const FIT_TAGS = tagged(['spareActuator', 'kneeBay', 'fingertips', 'head'], 'hand');

const CHIP = { reveal: false, keepsControls: true } as const;

const BODY: Preset = {
  camera: 'walkFollow',
  speed: REAL_TIME,
  view: viewWith(),
  reveal: true,
  story: true,
  startAt: BODY_START_S,
  ...BODY_TAGS,
};

const WALK: Preset = {
  camera: 'walkSide',
  speed: QUARTER_SPEED,
  view: viewWith('shell', 'forces'),
  reveal: false,
  startAt: WALK_START_S,
  ...WALK_TAGS,
};

const FIT: Preset = {
  camera: 'bayClose',
  speed: HALF_SPEED,
  view: viewWith('shell', 'forces'),
  reveal: false,
  startAt: FIT_START_S,
  ...FIT_TAGS,
};

export const PRESETS: Record<PresetId, Preset> = {
  body: BODY,
  knee: {
    camera: 'kneeSection',
    speed: QUARTER_SPEED,
    view: viewWith('forces'),
    reveal: false,
    startAt: KNEE_START_S,
    ...tagged(['kneeMotor', 'rollerScrew', 'actuatorRod', 'kneeLinkage'], 'spareActuator'),
  },
  walk: WALK,
  forearm: {
    camera: 'forearmClose',
    speed: HALF_SPEED,
    view: viewWith('cables'),
    reveal: false,
    startAt: FOREARM_START_S,
    ...tagged(
      ['forearmActuators', 'wristActuator', 'cables', 'fingertips'],
      'hand',
      'spareActuator',
    ),
  },
  fit: FIT,
  real: {
    camera: 'awakening',
    speed: REAL_TIME,
    view: viewWith('shell'),
    reveal: false,
    startAt: REAL_START_S,
    ...tagged(['battery', 'computer', 'lightStrip'], 'spareActuator'),
  },
  walkerView: { camera: 'walkFollow', ...CHIP, ...BODY_TAGS },
  openView: {
    camera: 'openBody',
    view: viewTurningOn('shell'),
    ...CHIP,
    ...tagged(
      ['battery', 'computer', 'hipActuator', 'kneeBay'],
      'shoulderActuator',
      'elbowActuator',
      'ankleActuators',
    ),
  },
  sideView: { camera: 'walkSide', view: WALK.view, ...CHIP, ...WALK_TAGS },
  soleView: {
    camera: 'soleLow',
    view: viewTurningOn('shell', 'forces'),
    ...CHIP,
    ...tagged(['foot', 'toe', 'pressurePoint'], 'groundForce'),
  },
  bayView: { camera: 'bayClose', view: FIT.view, ...CHIP, ...FIT_TAGS },
  eyeView: {
    camera: 'robotEye',
    view: viewTurningOn('shell'),
    ...CHIP,
    ...tagged(['spareActuator', 'kneeBay'], 'hand'),
  },
};

export const FRAMING_PRESETS: Readonly<Record<FramingId, PresetId>> = {
  walker: 'walkerView',
  open: 'openView',
  side: 'sideView',
  sole: 'soleView',
  bay: 'bayView',
  eye: 'eyeView',
};

export function isChipPreset(preset: PresetId): boolean {
  return PRESETS[preset].keepsControls === true;
}
