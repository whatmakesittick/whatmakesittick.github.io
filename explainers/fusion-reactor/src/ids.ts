export const PART_IDS = [
  'magnets',
  'solenoid',
  'ringCoils',
  'vessel',
  'wall',
  'legs',
  'plasma',
  'ports',
  'cryostat',
  'fieldLine',
  'ion',
  'electron',
  'helium',
  'neutron',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const LABEL_PRIORITY: readonly PartId[] = [
  'ion',
  'electron',
  'neutron',
  'helium',
  'plasma',
  'solenoid',
  'fieldLine',
  'wall',
  'legs',
  'magnets',
  'vessel',
  'cryostat',
  'ports',
  'ringCoils',
];

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'solenoid',
  'wall',
  'electron',
  'helium',
  'vessel',
];

export const PHASE_IDS = ['field', 'breakdown', 'twist', 'heat', 'burn', 'end'] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const SHOT_MOMENT_IDS = [
  'firstLight',
  'currentStarts',
  'clearing',
  'linesWound',
  'fullPower',
] as const;

export const DISRUPTION_MOMENT_IDS = [
  'slipStarts',
  'wallTouch',
  'heatLost',
  'currentLost',
] as const;

export const MOMENT_IDS = [...SHOT_MOMENT_IDS, ...DISRUPTION_MOMENT_IDS] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const CHAPTER_PRESET_IDS = ['trap', 'leak', 'current', 'hot', 'meeting', 'slip'] as const;

export const PRESET_IDS = [
  ...CHAPTER_PRESET_IDS,
  'closedView',
  'partedView',
  'insideView',
  'sectionView',
  'meetingView',
] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const CHAPTER_ACTION_IDS = ['moment', 'framing', 'twist', 'ending'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const FRAMING_IDS = ['closed', 'parted', 'inside', 'section', 'meeting'] as const;

export type FramingId = (typeof FRAMING_IDS)[number];

export const TWIST_OPTION_IDS = ['off', 'on'] as const;

export type TwistOptionId = (typeof TWIST_OPTION_IDS)[number];

export const ENDING_IDS = ['clean', 'disruption'] as const;

export type EndingId = (typeof ENDING_IDS)[number];

export const MACHINE_IDS = ['closed', 'parted', 'half'] as const;

export type MachineId = (typeof MACHINE_IDS)[number];

export const OUTCOME_IDS = ['lost', 'held', 'kink'] as const;

export type TrapOutcome = (typeof OUTCOME_IDS)[number];

export const VIEW_IDS = ['magnets', 'plasma', 'fieldLines', 'particles', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = [
  'hall',
  'trapGlass',
  'column',
  'inside',
  'meetingClose',
  'section',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = ['hall', 'openRing', 'ring', 'column', 'meeting', 'section'] as const;

export type RegionId = (typeof REGION_IDS)[number];

export const ANCHOR_IDS = ['machine', 'ring', 'column', 'meeting', 'contact'] as const;

export type AnchorId = (typeof ANCHOR_IDS)[number];

export const CHARGE_IDS = ['ion', 'electron'] as const;

export type ChargeId = (typeof CHARGE_IDS)[number];

export const REACTION_STAGE_IDS = ['idle', 'approach', 'merge', 'flight'] as const;

export type ReactionStage = (typeof REACTION_STAGE_IDS)[number];

export type Point = readonly [x: number, y: number, z: number];

export interface ShotChoices {
  twist: number | null;
  ending: EndingId;
  temperature?: number | null;
}

export interface ShotReading {
  phase: number;
  phaseId: PhaseId;
  clock: number;
  current: number;
  twist: number;
  outcome: TrapOutcome;
  temperature: number;
  fusionPower: number;
  heatingPower: number;
  fill: number;
  clarity: number;
  haze: number;
  edge: number;
  legs: number;
  hue: number;
  bands: number;
  size: number;
  lift: number;
  lean: number;
  wallGlow: number;
}

export interface CentrePoint {
  outward: number;
  up: number;
}

export interface PairPath {
  outcome: TrapOutcome;
  laps: number;
  centres: readonly CentrePoint[];
}

export interface ChargeReading {
  position: Point;
  contact: Point | null;
}

export interface PairReading {
  path: PairPath;
  lap: number;
  strength: number;
  contactGlow: number;
  ion: ChargeReading;
  electron: ChargeReading;
}

export interface ReactionReading {
  stage: ReactionStage;
  share: number;
  strength: number;
  deuteron: Point;
  triton: Point;
  helium: Point;
  neutron: Point;
}

export interface HalfTravel {
  near: number;
  far: number;
}

export interface MachineState {
  travel: HalfTravel;
  nearShare: number;
  cryostatShare: number;
  ringMask: number;
}

export interface AssemblyState {
  phase: number;
  temperature: number | null;
  shot: ShotReading;
  pair: PairReading;
  reaction: ReactionReading;
  machine: MachineId;
  openingRun: number;
  view: ViewOptions;
}
