import type { ScenePreset } from '@core/scene/presetBinder';
import { MACHINE_IDS, PART_IDS } from '../ids';
import type { CameraView, MachineId, PartId, PathStepId, PresetId, ViewOptions } from '../ids';
import { BED_PARTS, CUP_PARTS } from '../model/layout';

export interface ChapterControls {
  boilerTempC: number;
  heaterW: number;
  pathStep: PathStepId | null;
  grindUm: number;
}

export interface Preset extends ScenePreset<PartId, CameraView> {
  view: ViewOptions;
  machine: MachineId;
  start: Partial<ChapterControls>;
}

export const BOILER_TEMP_RANGE = { min: 20, max: 120, step: 5, default: 70 } as const;
export const HEATER_POWER_RANGE = { min: 600, max: 1600, step: 50, default: 1000 } as const;
export const GRIND_RANGE = { min: 250, max: 700, step: 10, default: 400 } as const;

export const CHAPTER_CONTROL_DEFAULTS: ChapterControls = {
  boilerTempC: BOILER_TEMP_RANGE.default,
  heaterW: HEATER_POWER_RANGE.default,
  pathStep: null,
  grindUm: GRIND_RANGE.default,
};

type LabelSets = Readonly<Record<MachineId, readonly PartId[]>>;

const COUNTER_LABELS: LabelSets = {
  moka: ['mokaPot'],
  drip: ['dripMachine'],
  espresso: ['espressoMachine'],
};

const MACHINE_LABELS: LabelSets = {
  moka: [
    'mokaBoiler',
    'mokaAirSpace',
    'mokaValve',
    'mokaFunnel',
    'mokaColumn',
    'mokaTopChamber',
    'mokaBurner',
  ],
  drip: [
    'dripReservoir',
    'dripCheckValve',
    'dripHeater',
    'dripRiser',
    'dripShowerhead',
    'dripBasket',
    'dripCarafe',
  ],
  espresso: [
    'espressoTank',
    'espressoPump',
    'espressoOpv',
    'espressoBoiler',
    'espressoValve',
    'espressoGroup',
    'espressoCup',
  ],
};

export const VIEW_LABELS: Readonly<Record<CameraView, LabelSets>> = {
  counter: COUNTER_LABELS,
  machine: MACHINE_LABELS,
  bed: BED_PARTS,
  cups: CUP_PARTS,
};

const NORMAL_SPEED = 3;
const HALF_SPEED = 2;
const JOB_START_UNITS = 40;
const MOKA_START_UNITS = 200;
const DRIP_START_UNITS = 240;
const ESPRESSO_START_UNITS = 160;
const PUCK_START_UNITS = 470;
const CUP_PAUSE_UNITS = 990;
const NO_HIGHLIGHT: readonly PartId[] = [];
const ESPRESSO_PATH_PARTS: readonly PartId[] = [
  'espressoTank',
  'espressoPump',
  'espressoOpv',
  'espressoBoiler',
  'espressoValve',
  'espressoGroup',
];

function labelsOf(camera: CameraView): readonly PartId[] {
  return MACHINE_IDS.flatMap((machine) => VIEW_LABELS[camera][machine]);
}

export const DEFAULT_VIEW: ViewOptions = { cutaway: true, labels: true };

export const PRESETS: Record<PresetId, Preset> = {
  job: {
    camera: 'counter',
    machine: 'moka',
    speed: NORMAL_SPEED,
    view: { ...DEFAULT_VIEW },
    startAt: JOB_START_UNITS,
    start: {},
    labels: labelsOf('counter'),
    highlight: NO_HIGHLIGHT,
  },
  moka: {
    camera: 'machine',
    machine: 'moka',
    speed: NORMAL_SPEED,
    view: { ...DEFAULT_VIEW },
    startAt: MOKA_START_UNITS,
    start: {},
    labels: labelsOf('machine'),
    highlight: PART_IDS,
  },
  drip: {
    camera: 'machine',
    machine: 'drip',
    speed: NORMAL_SPEED,
    view: { ...DEFAULT_VIEW },
    startAt: DRIP_START_UNITS,
    start: {},
    labels: labelsOf('machine'),
    highlight: PART_IDS,
  },
  espresso: {
    camera: 'machine',
    machine: 'espresso',
    speed: HALF_SPEED,
    view: { ...DEFAULT_VIEW },
    startAt: ESPRESSO_START_UNITS,
    start: {},
    labels: labelsOf('machine'),
    highlight: ESPRESSO_PATH_PARTS,
  },
  puck: {
    camera: 'bed',
    machine: 'espresso',
    speed: HALF_SPEED,
    view: { ...DEFAULT_VIEW },
    startAt: PUCK_START_UNITS,
    start: {},
    labels: labelsOf('bed'),
    highlight: labelsOf('bed'),
  },
  cup: {
    camera: 'cups',
    machine: 'espresso',
    speed: NORMAL_SPEED,
    view: { ...DEFAULT_VIEW },
    pauseAt: CUP_PAUSE_UNITS,
    start: {},
    labels: labelsOf('cups'),
    highlight: PART_IDS,
  },
};
