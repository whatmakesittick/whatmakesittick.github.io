import type { ScenePoint } from './model/frame';
import type { Side } from './model/layout';

export const PART_IDS = [
  'truss',
  'modules',
  'solarWings',
  'rollOutArrays',
  'smallRadiators',
  'radiatorsA',
  'radiatorsB',
  'joint',
  'loopA',
  'loopB',
  'rack',
  'coldPlate',
  'waterLoop',
  'exchangerA',
  'exchangerB',
  'pumpModule',
  'pump',
  'tank',
  'valve',
  'bypass',
  'fluidLines',
  'jumperBox',
  'sparePump',
  'arm',
  'walkers',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const LABEL_PRIORITY: readonly PartId[] = [
  'pump',
  'valve',
  'tank',
  'bypass',
  'exchangerB',
  'exchangerA',
  'coldPlate',
  'waterLoop',
  'loopB',
  'loopA',
  'solarWings',
  'sparePump',
  'pumpModule',
  'jumperBox',
  'fluidLines',
  'arm',
  'radiatorsB',
  'radiatorsA',
  'joint',
  'modules',
  'truss',
  'rack',
  'smallRadiators',
  'rollOutArrays',
  'walkers',
];

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'radiatorsB',
  'exchangerB',
  'coldPlate',
  'rack',
  'tank',
  'valve',
  'jumperBox',
  'solarWings',
];

export const PHASE_IDS = ['steady', 'trip', 'shift', 'remove', 'install', 'restart'] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const MOMENT_IDS = [
  'dayPass',
  'nightfall',
  'nightPass',
  'sunrise',
  'pumpStops',
  'equipmentOff',
  'heatMoved',
  'linesOff',
  'pumpOut',
  'spareIn',
  'flowReturns',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const CHAPTER_PRESET_IDS = ['flask', 'wall', 'box', 'shine', 'down', 'swap'] as const;

export const PRESET_IDS = [
  ...CHAPTER_PRESET_IDS,
  'stationView',
  'wallView',
  'boxView',
  'loopsView',
  'siteView',
] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const CHAPTER_ACTION_IDS = ['moment', 'framing', 'look'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const FRAMING_IDS = ['station', 'wall', 'box', 'loops', 'site'] as const;

export type FramingId = (typeof FRAMING_IDS)[number];

export const LOOP_OPTION_IDS = ['running', 'stopped'] as const;

export type LoopOptionId = (typeof LOOP_OPTION_IDS)[number];

export const LOOK_IDS = ['normal', 'infrared'] as const;

export type LookId = (typeof LOOK_IDS)[number];

export const TURNING_IDS = ['story', 'on'] as const;

export type TurningId = (typeof TURNING_IDS)[number];

export const VIEW_IDS = ['walls', 'coolant', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = ['station', 'wall', 'box', 'wings', 'loops', 'site'] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export type RegionId = Exclude<CameraView, 'wings' | 'loops'>;

export const CLOCK_KINDS = ['before', 'minutes', 'hours', 'day', 'walk'] as const;

export type ClockKind = (typeof CLOCK_KINDS)[number];

export interface ClockReading {
  kind: ClockKind;
  minutes: number;
  day: number;
  outside: number;
}

export interface OrbitReading {
  angle: number;
  sun: ScenePoint;
  sunlight: number;
  dawn: number;
  ground: number;
  isDay: boolean;
  minutesToChange: number;
  alpha: number;
  beta: number;
}

export interface WingReading {
  joint: number;
  temperature: number;
  sent: number;
  net: number;
  glow: number;
}

export interface FlowReading {
  flow: number;
  travel: number;
}

export interface LoopReading extends FlowReading {
  load: number;
}

export interface LoopsReading {
  port: LoopReading;
  starboard: LoopReading;
  rackWater: FlowReading;
  heatIn: number;
  heatOut: number;
  equipment: number;
}

export interface RepairReading {
  walkers: number;
  cablesOn: number;
  linesOn: number;
  jumperLines: number;
  jumperBox: number;
  boltsOn: number;
  oldSlide: number;
  oldCarry: number;
  spareCarry: number;
  spareSlide: number;
  flakes: number;
  pressure: number;
}

export interface RunChoices {
  radiatorTemperature: number | null;
  turning: TurningId;
}

export interface RunReading {
  phase: number;
  phaseId: PhaseId;
  clock: ClockReading;
  orbit: OrbitReading;
  loops: LoopsReading;
  wings: Record<Side, WingReading>;
  repair: RepairReading;
}

export interface AssemblyState {
  run: RunReading;
  look: LookId;
  view: ViewOptions;
}
