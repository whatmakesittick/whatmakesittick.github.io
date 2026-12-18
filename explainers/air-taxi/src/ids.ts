import type { Scheme } from '@core/theme';

export const PART_IDS = [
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
  'blades',
  'stoppedInboard',
  'stoppedTail',
  'motor',
  'battery',
  'gear',
  'liftArrows',
  'airflow',
  'downwash',
  'vertiport',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const LABEL_PRIORITY: readonly PartId[] = [
  'liftArrows',
  'stoppedInboard',
  'stoppedTail',
  'linkage',
  'wingtipPod',
  'inboardPod',
  'tailPod',
  'tiltHinge',
  'propeller',
  'blades',
  'motor',
  'battery',
  'wing',
  'vTail',
  'cabin',
  'pilotSeat',
  'seats',
  'downwash',
  'airflow',
  'gear',
  'vertiport',
];

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'cabin',
  'pilotSeat',
  'wing',
  'gear',
  'vertiport',
  'battery',
  'liftArrows',
  'tailPod',
  'stoppedInboard',
];

export const PHASE_IDS = [
  'spinUp',
  'hover',
  'tilt',
  'handover',
  'wing',
  'cruise',
  'slowDown',
  'approach',
  'landing',
] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const MOMENT_IDS = [
  'liftOff',
  'halfOnWing',
  'propsForward',
  'propsSlow',
  'timeLapse',
  'tiltBack',
  'hoverAgain',
  'touchdown',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const CHAPTER_PRESET_IDS = ['hover', 'tilt', 'handover', 'wing', 'back', 'failure'] as const;

export const PRESET_IDS = [...CHAPTER_PRESET_IDS, 'linkageClose', 'podClose'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const CHAPTER_ACTION_IDS = ['framing', 'moment', 'propellers'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const FRAMING_IDS = ['side', 'linkage', 'pod', 'chase'] as const;

export type FramingId = (typeof FRAMING_IDS)[number];

export const PROPELLER_SET_IDS = ['allSix', 'twoStopped'] as const;

export type PropellerSetId = (typeof PROPELLER_SET_IDS)[number];

export const VIEW_IDS = ['forces', 'airflow', 'cutaway', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = [
  'padLow',
  'tiltSide',
  'linkageClose',
  'podClose',
  'handoverSide',
  'wingChase',
  'approachSide',
  'failureTop',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = [
  'aircraft',
  'padView',
  'forceColumn',
  'linkage',
  'tipPod',
  'vdx',
  'vmr',
] as const;

export type RegionId = (typeof REGION_IDS)[number];

export const ANCHOR_IDS = [
  'aircraft',
  'rightLinkage',
  'rightTipPod',
  'vdxDeck',
  'vmrDeck',
] as const;

export type AnchorId = (typeof ANCHOR_IDS)[number];

export const STATION_IDS = [1, 2, 3, 4, 5, 6] as const;

export type StationId = (typeof STATION_IDS)[number];

export type PodKind = 'tip' | 'inboard' | 'tail';

export type Side = -1 | 1;

export type Point = readonly [x: number, y: number, z: number];

export interface ForceReading {
  weight: number;
  wing: number;
  ground: number;
  propUp: number;
  propForward: number;
  propTotal: number;
  heldUp: number;
  shortfall: number;
}

export interface FlightReading {
  phase: PhaseId;
  clock: number;
  timeLapse: number;
  knots: number;
  kmh: number;
  tilt: number;
  tiltEffective: number;
  podTilt: readonly number[];
  rpm: readonly number[];
  bladePitch: readonly number[];
  stopped: readonly boolean[];
  shares: readonly number[];
  height: number;
  sink: number;
  distance: number;
  worldX: number;
  worldY: number;
  wingShare: number;
  forces: ForceReading;
}

export interface ChaseTarget {
  position: Point;
  heading: number;
}

export interface AssemblyState {
  phase: number;
  playing: boolean;
  flight: FlightReading;
  view: ViewOptions;
  scheme: Scheme;
}
